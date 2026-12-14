import React, { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Building2,
  Search,
  Clock,
  RefreshCw,
  ArrowRight,
  Hospital,
  Zap,
  MapPin,
  Database
} from 'lucide-react'
import api from '../../services/api'

const POPULAR_STATIONS = [
  { code: 'NDLS', name: 'New Delhi' },
  { code: 'CNB', name: 'Kanpur Central' },
  { code: 'PRYJ', name: 'Prayagraj Jn' },
  { code: 'DDU', name: 'Pt. DD Upadhyaya' },
  { code: 'HWH', name: 'Howrah Jn' },
  { code: 'BPL', name: 'Bhopal Jn' },
  { code: 'MMCT', name: 'Mumbai Central' },
  { code: 'SBC', name: 'KSR Bengaluru' },
  { code: 'MAS', name: 'Chennai Central' }
]

export default function StationBoardView() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialStation = (searchParams.get('station') || 'NDLS').toUpperCase()

  const [stationCode, setStationCode] = useState(initialStation)
  const [searchInput, setSearchInput] = useState(initialStation)
  const [trainFilterQuery, setTrainFilterQuery] = useState('')
  const [boardData, setBoardData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filterType, setFilterType] = useState('ALL') // 'ALL' | 'AT_PLATFORM' | 'DELAYED'
  const [hoursAhead, setHoursAhead] = useState(4)

  const fetchBoard = async (stCode, forceRefresh = false) => {
    setLoading(true)
    try {
      const res = await api.get(`/railway/stations/${stCode}/live-board?hours_ahead=${hoursAhead}&force_refresh=${forceRefresh}`)
      setBoardData(res.data)
    } catch (e) {
      console.error('Error fetching station board:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const paramSt = searchParams.get('station')
    if (paramSt && paramSt.toUpperCase() !== stationCode) {
      const up = paramSt.toUpperCase()
      setStationCode(up)
      setSearchInput(up)
    }
  }, [searchParams])

  useEffect(() => {
    fetchBoard(stationCode, false)
  }, [stationCode, hoursAhead])

  const selectStation = (code) => {
    const up = code.trim().toUpperCase()
    if (!up) return
    setStationCode(up)
    setSearchInput(up)
    setSearchParams({ station: up })
  }

  const handleSearch = (e) => {
    e.preventDefault()
    selectStation(searchInput)
  }

  const filteredTrains = (boardData?.trains || []).filter((t) => {
    if (filterType === 'DELAYED' && !(t.delay_minutes > 0)) return false
    if (filterType === 'AT_PLATFORM' && t.status !== 'AT_PLATFORM') return false
    if (trainFilterQuery.trim()) {
      const q = trainFilterQuery.toLowerCase()
      const matchNum = String(t.train_number || '').toLowerCase().includes(q)
      const matchName = String(t.train_name || '').toLowerCase().includes(q)
      const matchRoute = `${t.origin} ${t.destination}`.toLowerCase().includes(q)
      if (!matchNum && !matchName && !matchRoute) return false
    }
    return true
  })

  const stInfo = boardData?.station_info || {}

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header Deck */}
      <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div className="flex items-center space-x-3">
          <div className="bg-emerald-600/20 p-2.5 rounded-xl border border-emerald-500/30">
            <Building2 className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl md:text-2xl font-black text-white">Station Information &amp; Live Arrivals Board</h1>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold border ${
                boardData?.is_live
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-600/50'
                  : 'bg-amber-950 text-amber-300 border-amber-700'
              }`}>
                {boardData?.is_live ? 'RAILRADAR v1 LIVE' : 'RAILRADAR FEED'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Station metadata, elevation &amp; GIS coordinates &bull; Live NTES arrivals &amp; departures &bull; Emergency unit readiness
            </p>
          </div>
        </div>

        {/* Station Search Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleSearch} className="flex items-center space-x-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Station Code (NDLS, CNB, HWH)..."
                className="pl-8 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white w-52 font-mono uppercase focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow"
            >
              Load Station
            </button>
          </form>

          <select
            value={hoursAhead}
            onChange={(e) => setHoursAhead(Number(e.target.value))}
            className="px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-200 font-mono"
            title="Forecast Window"
          >
            <option value={2}>Next 2 Hrs</option>
            <option value={4}>Next 4 Hrs</option>
            <option value={6}>Next 6 Hrs</option>
            <option value={8}>Next 8 Hrs</option>
          </select>

          <button
            onClick={() => fetchBoard(stationCode, true)}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-200 text-xs font-bold transition flex items-center space-x-1.5"
            title="Sync Live from RailRadar"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Popular Station Quick Buttons */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs">
        <span className="text-slate-400 text-[11px] font-bold uppercase shrink-0">Quick Junctions:</span>
        {POPULAR_STATIONS.map((st) => (
          <button
            key={st.code}
            onClick={() => selectStation(st.code)}
            className={`px-3 py-1.5 rounded-lg font-mono font-bold transition shrink-0 ${
              stationCode === st.code
                ? 'bg-blue-600 text-white shadow'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            {st.code} - {st.name}
          </button>
        ))}
      </div>

      {/* Rich Station Information & Emergency Readiness Banner */}
      {boardData && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Station Information</span>
            <div className="text-lg font-black text-white">{boardData.station_name}</div>
            <div className="text-xs font-mono text-emerald-400 font-bold flex items-center space-x-2 mt-0.5">
              <span>{boardData.station_code}</span>
              {stInfo.city && <span className="text-slate-400 font-sans">&bull; {stInfo.city}</span>}
            </div>
            {(stInfo.elevation_m || stInfo.latitude) && (
              <div className="text-[10px] text-slate-400 font-mono mt-1 flex items-center space-x-1">
                <MapPin className="w-3 h-3 text-blue-400" />
                <span>
                  {stInfo.latitude ? `${Number(stInfo.latitude).toFixed(3)}, ${Number(stInfo.longitude).toFixed(3)}` : ''}
                  {stInfo.elevation_m ? ` • Elev ${stInfo.elevation_m}m` : ''}
                </span>
              </div>
            )}
          </div>

          <div className="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Traffic Window ({boardData.hours_ahead}h Ahead)</span>
            <div className="text-xl font-black text-white">{boardData.trains?.length || 0} Trains</div>
            <span className="text-xs text-cyan-400 font-mono block mt-0.5">
              {stInfo.window?.from && stInfo.window?.to
                ? `Window: ${stInfo.window.from} - ${stInfo.window.to}`
                : `Next ${boardData.hours_ahead} hours`}
            </span>
          </div>

          <div className="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Medical Trauma Readiness</span>
            <div className="text-sm font-bold text-emerald-400 flex items-center space-x-1.5 mt-0.5">
              <Hospital className="w-4 h-4" />
              <span>Level-2 Emergency Care</span>
            </div>
            <span className="text-[11px] text-slate-400 block mt-1">108 Ambulance Staging Ready</span>
          </div>

          <div className="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Data Provider &amp; Quota</span>
            <div className="text-sm font-bold text-amber-400 flex items-center space-x-1">
              <Zap className="w-3.5 h-3.5" />
              <span className="truncate">{boardData.source}</span>
            </div>
            <div className="text-[10px] text-slate-400 font-mono mt-1 flex items-center justify-between">
              <span>Sync: {boardData.last_updated}</span>
              {boardData.quota?.remaining_month !== null && boardData.quota?.remaining_month !== undefined && (
                <span className="text-emerald-400 flex items-center space-x-1">
                  <Database className="w-2.5 h-2.5" />
                  <span>{boardData.quota.remaining_month}/{boardData.quota.limit_month}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Station Timetable Board */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 md:p-6 shadow-2xl space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-3.5">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center space-x-2">
              <Clock className="w-5 h-5 text-blue-400" />
              <span>Live Electronic Display Board ({boardData?.station_code})</span>
            </h2>
            <p className="text-xs text-slate-400">
              Showing {filteredTrains.length} of {boardData?.trains?.length || 0} trains &bull; Click &quot;Live GPS&quot; on any train to inspect route &amp; coordinates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                type="text"
                value={trainFilterQuery}
                onChange={(e) => setTrainFilterQuery(e.target.value)}
                placeholder="Filter train # or name..."
                className="pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white w-44 focus:border-blue-500 focus:outline-none"
              />
            </div>

            {[
              { id: 'ALL', label: 'All Trains' },
              { id: 'AT_PLATFORM', label: 'At Platform' },
              { id: 'DELAYED', label: 'Delayed' }
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterType(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  filterType === f.id
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Timetable Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase font-mono text-[10px] border-b border-slate-800">
              <tr>
                <th className="p-3">Train # &amp; Name</th>
                <th className="p-3">Route</th>
                <th className="p-3">Platform</th>
                <th className="p-3">Sch Arr / Dep</th>
                <th className="p-3">Expected Arr / Dep</th>
                <th className="p-3">Delay</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredTrains.map((t, idx) => {
                const isDelayed = (t.delay_minutes || 0) > 0

                return (
                  <tr key={`${t.train_number}-${idx}`} className="hover:bg-slate-800/40 transition">
                    <td className="p-3">
                      <div className="font-bold text-white text-sm">{t.train_name}</div>
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-xs font-bold text-blue-400">#{t.train_number}</span>
                        {t.train_type && (
                          <span className="text-[10px] text-slate-400">{t.train_type}</span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-slate-300 font-mono font-semibold">
                      <span>{t.origin} &rarr; {t.destination}</span>
                    </td>
                    <td className="p-3">
                      <span className="px-2.5 py-1 bg-slate-950 text-white font-mono font-bold text-xs rounded border border-slate-700">
                        PF {t.platform || '-'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-300">
                      <span>{t.scheduled_arrival} / {t.scheduled_departure}</span>
                    </td>
                    <td className="p-3 font-mono font-bold text-emerald-400">
                      <span>{t.expected_arrival}{t.expected_departure && t.expected_departure !== '--:--' ? ` / ${t.expected_departure}` : ''}</span>
                    </td>
                    <td className="p-3">
                      {isDelayed ? (
                        <span className="text-amber-400 font-bold font-mono">+{t.delay_minutes}m</span>
                      ) : (
                        <span className="text-emerald-400 font-bold font-mono">Right Time</span>
                      )}
                    </td>
                    <td className="p-3">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded font-mono ${
                        t.status === 'AT_PLATFORM' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800 animate-pulse' :
                        t.status === 'APPROACHING' ? 'bg-blue-950 text-blue-300 border border-blue-800' :
                        t.status === 'DELAYED' ? 'bg-rose-950 text-rose-300 border border-rose-800' :
                        'bg-slate-800 text-slate-300'
                      }`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        to={`/train-tracking?train=${t.train_number}`}
                        className="text-blue-400 hover:text-blue-300 font-semibold inline-flex items-center space-x-1"
                      >
                        <span>Live GPS</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {filteredTrains.length === 0 && !loading && (
            <div className="text-center py-10 text-xs text-slate-400">
              No trains match the selected filter at {boardData?.station_code}.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
