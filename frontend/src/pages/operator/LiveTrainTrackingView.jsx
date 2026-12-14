import React, { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Train,
  MapPin,
  Activity,
  Gauge,
  Radio,
  AlertTriangle,
  CheckCircle2,
  Search,
  RefreshCw,
  Clock,
  ArrowRight,
  ShieldAlert,
  Hospital,
  Flame,
  Zap,
  Compass,
  X,
  KeyRound,
  ExternalLink,
  LayoutGrid,
  Navigation,
  Route as RouteIcon,
  Building2,
  Database,
  Sparkles
} from 'lucide-react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import api from '../../services/api'

// Custom Train Marker Icon with color differentiation and emergency radar
const createTrainMarkerIcon = (trainNum, isSelected, hasEmergency) => {
  const bgColor = hasEmergency ? '#dc2626' : (isSelected ? '#2563eb' : '#059669')
  const ringColor = hasEmergency ? 'rgba(239, 68, 68, 0.5)' : (isSelected ? 'rgba(37, 99, 235, 0.45)' : 'rgba(5, 150, 105, 0.3)')

  return L.divIcon({
    className: 'custom-fleet-marker',
    html: `
      <div style="position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; width: 54px; height: 54px;">
        ${(hasEmergency || isSelected) ? `<div style="position: absolute; width: 52px; height: 52px; border-radius: 9999px; background-color: ${ringColor}; animation: ping 1.4s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>` : ''}
        <div style="position: relative; width: 34px; height: 34px; border-radius: 9999px; background-color: ${bgColor}; border: 2.5px solid #ffffff; display: flex; align-items: center; justify-content: center; color: white; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.6);">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect width="16" height="16" x="4" y="3" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/><circle cx="8" cy="15" r="1"/><circle cx="16" cy="15" r="1"/>
          </svg>
        </div>
        <div style="background-color: #0f172a; color: #ffffff; border: 1px solid ${isSelected ? '#60a5fa' : '#475569'}; padding: 1px 6px; border-radius: 4px; font-size: 9px; font-weight: 800; font-family: monospace; margin-top: 2px; white-space: nowrap; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.4);">
          ${trainNum}
        </div>
      </div>
    `,
    iconSize: [54, 54],
    iconAnchor: [27, 27],
  })
}

// Custom Station Marker Icon
const createStationIcon = (code, isNext, isCurrent) => {
  const bg = isCurrent ? '#f59e0b' : isNext ? '#059669' : '#1e293b'
  const textCol = isCurrent ? '#0f172a' : isNext ? '#a7f3d0' : '#ffffff'
  const borderCol = isCurrent ? '#fbbf24' : isNext ? '#10b981' : '#64748b'

  return L.divIcon({
    className: 'custom-station-marker',
    html: `
      <div style="display: flex; flex-direction: column; align-items: center;">
        <div style="background-color: ${bg}; color: ${textCol}; border: 2px solid ${borderCol}; padding: 2px 6px; border-radius: 6px; font-size: 10px; font-weight: 800; font-family: monospace; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.35);">
          ${code}
        </div>
        <div style="width: 2px; height: 8px; background-color: ${borderCol};"></div>
      </div>
    `,
    iconSize: [44, 34],
    iconAnchor: [22, 34],
  })
}

function MapRecenter({ center }) {
  const map = useMap()
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.panTo(center, { animate: true })
    }
  }, [center[0], center[1], map])
  return null
}

const getTrainPhoto = (t) => {
  const name = (t?.train_name || t?.name || '').toLowerCase()
  const type = (t?.train_type || t?.type || '').toLowerCase()
  if (name.includes('vande') || type.includes('vande')) return '/trains/vande-bharat-express.jpg'
  if (name.includes('tejas') || type.includes('tejas')) return '/trains/tejas-express.jpg'
  if (name.includes('rajdhani') || type.includes('rajdhani')) return '/trains/rajdhani-express.jpg'
  return '/trains/wap7-loco.jpg'
}

const POPULAR_LIVE_TRAINS = [
  { num: '22436', label: '22436 Vande Bharat' },
  { num: '12393', label: '12393 Sampoorna Kranti' },
  { num: '12952', label: '12952 Mumbai Tejas' },
  { num: '12301', label: '12301 Howrah Rajdhani' },
  { num: '12004', label: '12004 Lucknow Shatabdi' },
  { num: '12622', label: '12622 Tamil Nadu Exp' },
]

export default function LiveTrainTrackingView() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTrain = searchParams.get('train') || '22436'

  const [selectedTrain, setSelectedTrain] = useState(initialTrain)
  const [searchInput, setSearchInput] = useState('')
  const [mode, setMode] = useState('LIVE') // 'LIVE' (RailRadar v1) | 'SIMULATED'
  const [fleet, setFleet] = useState([])
  const [activeTrainStatus, setActiveTrainStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncingLive, setSyncingLive] = useState(false)
  const [lastSyncSeconds, setLastSyncSeconds] = useState(0)
  const [typeFilter, setTypeFilter] = useState('ALL')

  // Right Inspector Tabs: 'status' | 'schedule' | 'station'
  const [inspectorTab, setInspectorTab] = useState('status')
  const [showAllPassingStations, setShowAllPassingStations] = useState(false)

  // RailRadar Developer API Modal & Quota State
  const [showApiModal, setShowApiModal] = useState(false)
  const [railradarStatus, setRailradarStatus] = useState(null)
  const [inputKey, setInputKey] = useState('')
  const [testingKey, setTestingKey] = useState(false)
  const [apiTestResult, setApiTestResult] = useState(null)

  const fetchRailRadarStatus = useCallback(async () => {
    try {
      const res = await api.get('/railway/railradar/status')
      setRailradarStatus(res.data)
    } catch (e) {
      console.error('Failed to load RailRadar status:', e)
    }
  }, [])

  const fetchFleetTelemetry = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setSyncingLive(true)
    try {
      const [fleetRes, activeRes, rrRes] = await Promise.all([
        api.get(`/railway/trains/live-fleet?mode=${mode}&active_train=${selectedTrain}`),
        api.get(`/railway/trains/${selectedTrain}/status?mode=${mode}&force_refresh=${forceRefresh}`),
        api.get('/railway/railradar/status')
      ])
      setFleet(fleetRes.data)
      setActiveTrainStatus(activeRes.data)
      setRailradarStatus(rrRes.data)
      setLastSyncSeconds(0)
    } catch (err) {
      console.error('Error fetching fleet telemetry:', err)
    } finally {
      setLoading(false)
      setSyncingLive(false)
    }
  }, [selectedTrain, mode])

  useEffect(() => {
    const paramTrain = searchParams.get('train')
    if (paramTrain && paramTrain !== selectedTrain) {
      setSelectedTrain(paramTrain)
    }
  }, [searchParams])

  useEffect(() => {
    fetchRailRadarStatus()
  }, [fetchRailRadarStatus])

  // Poll backend every 15s (hits smart 60s backend TTL cache so sandbox quota stays safe)
  useEffect(() => {
    fetchFleetTelemetry(false)
    const pollInterval = setInterval(() => fetchFleetTelemetry(false), 15000)
    const clockInterval = setInterval(() => setLastSyncSeconds((s) => s + 1), 1000)

    return () => {
      clearInterval(pollInterval)
      clearInterval(clockInterval)
    }
  }, [fetchFleetTelemetry])

  const handleSelectTrain = (trainNum) => {
    const clean = String(trainNum).trim()
    if (!clean) return
    setSelectedTrain(clean)
    setSearchParams({ train: clean })
    setLoading(true)
  }

  const handleSearch = (e) => {
    e.preventDefault()
    if (!searchInput.trim()) return
    handleSelectTrain(searchInput.trim())
  }

  const toggleMode = () => {
    setMode((m) => (m === 'LIVE' ? 'SIMULATED' : 'LIVE'))
    setLoading(true)
  }

  const handleSaveRailRadarKey = async (e) => {
    e.preventDefault()
    if (!inputKey.trim()) return
    try {
      const res = await api.post('/railway/railradar/configure', { api_key: inputKey.trim() })
      setRailradarStatus(res.data.status)
      setApiTestResult({
        success: true,
        message: 'RailRadar API v1 Key saved & activated!'
      })
      fetchFleetTelemetry(true)
    } catch (err) {
      setApiTestResult({
        success: false,
        message: 'Error saving RailRadar API key.'
      })
    }
  }

  const handleTestRailRadar = async (testTrainNo = selectedTrain || '22436') => {
    setTestingKey(true)
    setApiTestResult(null)
    try {
      const url = `/railway/railradar/test?train_number=${testTrainNo}${inputKey.trim() ? `&api_key=${encodeURIComponent(inputKey.trim())}` : ''}`
      const res = await api.post(url)
      setApiTestResult(res.data)
      if (res.data.status) setRailradarStatus(res.data.status)
      if (res.data.success) {
        handleSelectTrain(testTrainNo)
      }
    } catch (err) {
      setApiTestResult({
        success: false,
        message: 'Network request to RailRadar API failed or timed out.'
      })
    } finally {
      setTestingKey(false)
    }
  }

  // Filter fleet based on category and search
  const filteredFleet = fleet.filter((t) => {
    if (searchInput.trim()) {
      const q = searchInput.toLowerCase()
      const matchNum = t.train_number.toLowerCase().includes(q)
      const matchName = (t.train_name || '').toLowerCase().includes(q)
      const matchNext = (t.next_station_name || '').toLowerCase().includes(q)
      if (!matchNum && !matchName && !matchNext) return false
    }

    if (typeFilter === 'EMERGENCY') return t.has_active_emergency
    if (typeFilter === 'DELAYED') return t.delay_minutes > 0
    if (typeFilter === 'VANDE_BHARAT') return t.train_type?.toLowerCase().includes('vande')
    if (typeFilter === 'RAJDHANI') return t.train_type?.toLowerCase().includes('rajdhani')
    return true
  })

  const trainLat = activeTrainStatus?.current_gps?.latitude || 26.4547
  const trainLng = activeTrainStatus?.current_gps?.longitude || 80.3507

  // Build route polylines separating traveled vs remaining sections cleanly
  const haltsSchedule = activeTrainStatus?.schedule || []
  const polylineCoords = haltsSchedule.map((s) => [s.latitude, s.longitude]).filter((p) => p[0] && p[1])

  // Choose schedule list (Halts Only vs All Passing Stations)
  const displayedRouteStations = showAllPassingStations && activeTrainStatus?.full_route?.length > 0
    ? activeTrainStatus.full_route
    : haltsSchedule

  const quota = railradarStatus?.quota || activeTrainStatus?.railradar_quota || {}
  const quotaRemMonth = quota.remaining_month
  const quotaLimitMonth = quota.limit_month || 1000
  const quotaRemMin = quota.remaining_min
  const quotaLimitMin = quota.limit_min || 10

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">

      {/* Top Executive Telemetry Header & Search Deck */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-slate-900 to-blue-950/60 border border-slate-800 p-5 md:p-6 rounded-2xl shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start space-x-3.5">
            <div className="bg-gradient-to-br from-emerald-500/20 to-blue-500/20 p-3 rounded-2xl border border-emerald-500/30 shadow-inner">
              <Train className="w-7 h-7 text-emerald-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
                  RailRadar Live Train Tracking & GPS Console
                </h1>
                <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold border flex items-center space-x-1 ${
                  activeTrainStatus && !activeTrainStatus.is_simulated
                    ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50'
                    : 'bg-amber-950/90 text-amber-300 border-amber-500/50'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${activeTrainStatus && !activeTrainStatus.is_simulated ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`}></span>
                  <span>{activeTrainStatus && !activeTrainStatus.is_simulated ? 'RAILRADAR v1 LIVE' : 'TELEMETRY FALLBACK'}</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Real-Time Running Status &bull; Route &amp; Halts Schedules &bull; Station Live Boards &bull; GPS-Based Tracking Estimates
              </p>
            </div>
          </div>

          {/* Search & Global Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleSearch} className="flex items-center space-x-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter Train # (22436, 12393)..."
                  className="pl-8 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white w-52 font-mono focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-blue-600/20"
              >
                Track
              </button>
            </form>

            <button
              onClick={() => fetchFleetTelemetry(true)}
              disabled={syncingLive}
              className="flex items-center space-x-1.5 px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold transition"
              title="Force live sync with RailRadar API (bypasses 60s cache)"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingLive || loading ? 'animate-spin' : ''}`} />
              <span>{syncingLive ? 'Syncing...' : 'Sync Live'}</span>
            </button>

            <button
              onClick={() => setShowApiModal(true)}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-950/70 hover:bg-amber-900/80 border border-amber-500/40 text-amber-300 transition shadow"
              title="Configure RailRadar Key & View Quota"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>{railradarStatus?.configured ? railradarStatus.masked_key : 'API Key'}</span>
            </button>

            <button
              onClick={toggleMode}
              className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold transition border ${
                mode === 'LIVE'
                  ? 'bg-rose-950/70 border-rose-500/50 text-rose-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
              title="Switch between Live RailRadar API and Simulated Corridor Baseline"
            >
              <Radio className={`w-3.5 h-3.5 ${mode === 'LIVE' ? 'text-rose-400 animate-pulse' : 'text-slate-400'}`} />
              <span>{mode}</span>
            </button>
          </div>
        </div>

        {/* 4 RailRadar Capabilities + Sandbox Quota Status + Quick Picks */}
        <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-500 uppercase mr-1">Quick Track:</span>
            {POPULAR_LIVE_TRAINS.map((pt) => (
              <button
                key={pt.num}
                onClick={() => handleSelectTrain(pt.num)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition ${
                  selectedTrain === pt.num
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-slate-950/80 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                {pt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {quotaRemMonth !== null && quotaRemMonth !== undefined && (
              <div className="flex items-center space-x-1.5 bg-slate-950/90 border border-slate-800 px-2.5 py-1 rounded-lg font-mono">
                <Database className="w-3 h-3 text-cyan-400" />
                <span className="text-slate-400">Quota:</span>
                <span className="text-emerald-400 font-bold">{quotaRemMonth}/{quotaLimitMonth}</span>
                <span className="text-slate-600">|</span>
                <span className="text-amber-300 font-bold">{quotaRemMin ?? '-'}/{quotaLimitMin}/min</span>
              </div>
            )}
            <Link
              to={`/coaches?train=${selectedTrain}`}
              className="flex items-center space-x-1 px-2.5 py-1 rounded-lg font-bold bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/60 transition"
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Coach Layout</span>
            </Link>
            <Link
              to={`/station-board?station=${activeTrainStatus?.next_station || 'CNB'}`}
              className="flex items-center space-x-1 px-2.5 py-1 rounded-lg font-bold bg-amber-950/80 hover:bg-amber-900 text-amber-300 border border-amber-700/60 transition"
            >
              <Clock className="w-3 h-3" />
              <span>Station Board ({activeTrainStatus?.next_station || 'CNB'})</span>
            </Link>
          </div>
        </div>
      </div>

      {/* RailRadar API & Sandbox Quota Modal */}
      {showApiModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-xl w-full shadow-2xl space-y-4">
            <div className="flex justify-between items-start border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="bg-emerald-500/20 p-2 rounded-xl border border-emerald-500/30">
                  <Zap className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">RailRadar Indian Railways API v1</h3>
                  <p className="text-xs text-slate-400">Free Sandbox Capabilities, Rate Limits & Live Verification</p>
                </div>
              </div>
              <button onClick={() => setShowApiModal(false)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 4 Capabilities Matrix + Quota Bars */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { label: 'Live train running status', ok: true },
                { label: 'Train route and schedules', ok: true },
                { label: 'Station information', ok: true },
                { label: 'GPS-based tracking estimates', ok: true }
              ].map((cap) => (
                <div key={cap.label} className="bg-slate-950 border border-slate-800 p-2.5 rounded-xl flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-slate-200 font-medium">{cap.label}</span>
                </div>
              ))}
            </div>

            {/* Live Sandbox Quota Breakdown */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider">
                  Live API Sandbox Quota Telemetry
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  Cache Hits Saved: <strong className="text-emerald-400">{quota.cache_hits || 0}</strong> | Live Calls: <strong className="text-amber-300">{quota.live_api_calls || 0}</strong>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[10px] text-slate-400">Monthly Quota Remaining</div>
                  <div className="text-sm font-mono font-black text-emerald-400">
                    {quotaRemMonth ?? 'Sync to read'} / {quotaLimitMonth}
                  </div>
                </div>
                <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[10px] text-slate-400">Rate Limit / Minute</div>
                  <div className="text-sm font-mono font-black text-amber-300">
                    {quotaRemMin ?? 'Sync to read'} / {quotaLimitMin} req/min
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                Smart TTL Cache Active: Live Status (60s), Route Schedules (15m), Station Boards (90s) to preserve your sandbox quota during auto-polling.
              </div>
            </div>

            {/* Key Update Form */}
            <form onSubmit={handleSaveRailRadarKey} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  RailRadar API Key (Active: <code className="text-emerald-400">{railradarStatus?.masked_key || 'None'}</code>)
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={inputKey}
                    onChange={(e) => setInputKey(e.target.value)}
                    placeholder="Paste RailRadar key (rg_...) to update..."
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {apiTestResult && (
                <div className={`p-3 rounded-xl border text-xs ${
                  apiTestResult.success
                    ? 'bg-emerald-950/80 border-emerald-700 text-emerald-200'
                    : 'bg-amber-950/80 border-amber-700 text-amber-200'
                }`}>
                  <div className="font-bold">{apiTestResult.message}</div>
                </div>
              )}

              <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => handleTestRailRadar('22436')}
                  disabled={testingKey}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition border border-slate-700 flex items-center space-x-1.5"
                >
                  <Train className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{testingKey ? 'Testing...' : 'Test Live (#22436 Vande Bharat)'}</span>
                </button>

                <div className="flex items-center space-x-2">
                  <button type="button" onClick={() => setShowApiModal(false)} className="px-3 py-2 text-xs text-slate-400 hover:text-white">
                    Close
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-bold transition shadow-lg"
                  >
                    Save &amp; Activate Key
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Focused Live KPI Strip */}
      {activeTrainStatus && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-lg">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Running Status</span>
              <span className={`px-1.5 py-0.5 rounded font-mono text-[9px] ${
                activeTrainStatus.delay_minutes <= 0 ? 'bg-emerald-950 text-emerald-400' : 'bg-amber-950 text-amber-300'
              }`}>
                {activeTrainStatus.rail_status || 'RUNNING'}
              </span>
            </span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className={`text-xl font-black ${activeTrainStatus.delay_minutes <= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {activeTrainStatus.delay_minutes <= 0 ? 'Right Time' : `+${activeTrainStatus.delay_minutes}m Delay`}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {activeTrainStatus.progress_percent}% done
              </span>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-lg">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Current / Est. Speed</span>
              {activeTrainStatus.speed_estimated && (
                <span className="text-[9px] bg-blue-950 text-blue-300 px-1.5 py-0.5 rounded font-mono">EST</span>
              )}
            </span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-black text-white font-mono">{activeTrainStatus.speed_kmph} <span className="text-xs font-normal text-slate-400">km/h</span></span>
              <span className="text-[11px] font-mono text-slate-400">Avg {activeTrainStatus.avg_speed_kmph || 85}</span>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-lg">
            <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 block">
              Next Major Halt &amp; ETA
            </span>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-base font-black text-white truncate">
                {activeTrainStatus.next_station_name} ({activeTrainStatus.next_station})
              </span>
              <span className="text-xs font-mono font-bold text-amber-300 shrink-0">
                {activeTrainStatus.eta_next_station_minutes}m
              </span>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-lg">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center justify-between">
              <span>GPS Tracking Estimate</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            </span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-xs font-mono font-bold text-slate-200">
                {trainLat.toFixed(3)}°N, {trainLng.toFixed(3)}°E
              </span>
              <span className="text-[10px] font-mono text-slate-400">{lastSyncSeconds}s ago</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Two-Column Console: GIS Map (Left) + Tabbed RailRadar Inspector (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

        {/* Left 7 Cols: Interactive Leaflet Map with GPS Overlay */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-2xl flex flex-col h-[620px]">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-3 px-1">
            <div className="flex items-center space-x-2">
              <Compass className="w-4 h-4 text-emerald-400 animate-spin" style={{ animationDuration: '8s' }} />
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Live GIS Corridor Map &bull; GPS Position Estimation
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Locked: <strong className="text-blue-400">#{selectedTrain}</strong> ({activeTrainStatus?.current_station || '...'} &rarr; {activeTrainStatus?.next_station || '...'})
            </div>
          </div>

          <div className="flex-1 w-full rounded-xl overflow-hidden border border-slate-800 relative">
            <MapContainer
              center={[trainLat, trainLng]}
              zoom={6}
              scrollWheelZoom={true}
              style={{ width: '100%', height: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              <MapRecenter center={[trainLat, trainLng]} />

              {/* Active Train Polyline */}
              {polylineCoords.length > 1 && (
                <Polyline
                  positions={polylineCoords}
                  pathOptions={{
                    color: activeTrainStatus?.has_active_emergency ? '#dc2626' : '#3b82f6',
                    weight: 4,
                    opacity: 0.85,
                    dashArray: '8, 6',
                  }}
                />
              )}

              {/* Station Halt Markers */}
              {haltsSchedule.map((st) => (
                <Marker
                  key={st.station_code}
                  position={[st.latitude, st.longitude]}
                  icon={createStationIcon(
                    st.station_code,
                    st.station_code === activeTrainStatus?.next_station,
                    st.station_code === activeTrainStatus?.current_station
                  )}
                >
                  <Popup>
                    <div className="text-xs p-1 space-y-1.5 min-w-[180px]">
                      <div className="font-bold text-slate-900 text-sm">{st.station_name} ({st.station_code})</div>
                      <div className="text-slate-700">
                        Sch Arrival: <strong>{st.sch_arr}</strong> &bull; PF: <strong>{st.platform}</strong>
                      </div>
                      <div className="text-slate-600">Distance from Origin: <strong>{st.distance_km} km</strong></div>
                      <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200">
                        {st.has_medical && <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-semibold">Medical Unit</span>}
                        {st.has_fire && <span className="text-[10px] bg-rose-100 text-rose-800 px-1.5 py-0.5 rounded font-semibold">Fire Support</span>}
                      </div>
                      <Link
                        to={`/station-board?station=${st.station_code}`}
                        className="block text-center mt-1 px-2 py-1 bg-blue-600 text-white rounded text-[10px] font-bold"
                      >
                        Open {st.station_code} Live Board &rarr;
                      </Link>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* Active Fleet Train Markers */}
              {fleet.map((t) => {
                const isSelected = t.train_number === selectedTrain
                const lat = t.current_gps?.latitude || 26.4547
                const lng = t.current_gps?.longitude || 80.3507

                return (
                  <Marker
                    key={t.train_number}
                    position={[lat, lng]}
                    icon={createTrainMarkerIcon(t.train_number, isSelected, t.has_active_emergency)}
                    eventHandlers={{
                      click: () => handleSelectTrain(t.train_number)
                    }}
                  >
                    <Popup>
                      <div className="text-xs p-1 space-y-1">
                        <div className="font-bold text-slate-900 text-sm">{t.train_name} (#{t.train_number})</div>
                        <div className="text-slate-700">Speed: <strong>{t.speed_kmph} km/h</strong></div>
                        <div className="text-slate-700">Next Halt: <strong>{t.next_station_name}</strong> (~{t.eta_next_station_minutes}m)</div>
                        <button
                          onClick={() => handleSelectTrain(t.train_number)}
                          className="w-full mt-1 px-2 py-1 bg-blue-600 text-white rounded text-[10px] font-bold"
                        >
                          Inspect Live Telemetry
                        </button>
                      </div>
                    </Popup>
                  </Marker>
                )
              })}
            </MapContainer>

            {/* Floating GPS Estimation Overlay Badge on Map */}
            {activeTrainStatus?.current_gps && (
              <div className="absolute bottom-3 left-3 z-[400] bg-slate-950/90 backdrop-blur-md border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-[11px] shadow-xl max-w-xs space-y-1">
                <div className="flex items-center justify-between space-x-3">
                  <span className="font-bold text-emerald-400 flex items-center space-x-1">
                    <Navigation className="w-3 h-3" />
                    <span>GPS Tracking Estimate</span>
                  </span>
                  <span className="font-mono text-amber-300 font-bold">
                    {activeTrainStatus.current_gps.bearing_degrees || 0}° BRG
                  </span>
                </div>
                <div className="text-slate-300 font-mono text-[10px]">
                  {trainLat.toFixed(5)}, {trainLng.toFixed(5)} &bull; {activeTrainStatus.distance_covered_km} km mark
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {activeTrainStatus.current_gps.estimation_method || 'RailRadar Live Telemetry'}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: Rich Tabbed Live Inspector */}
        {activeTrainStatus && (
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col h-[620px] overflow-hidden">

            {/* Train Hero Header */}
            <div className="h-28 relative overflow-hidden bg-slate-950 border-b border-slate-800 shrink-0">
              <img
                src={getTrainPhoto(activeTrainStatus)}
                alt={activeTrainStatus.train_name}
                className="w-full h-full object-cover opacity-80"
                onError={(e) => {
                  e.target.onerror = null
                  e.target.src = '/trains/vande-bharat-express.jpg'
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/60 to-black/40 p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-black/80 text-emerald-300 border border-emerald-500/40">
                    #{activeTrainStatus.train_number} &bull; {activeTrainStatus.train_type || 'EXPRESS'}
                  </span>
                  {activeTrainStatus.has_active_emergency ? (
                    <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-700 px-2 py-0.5 rounded font-bold animate-pulse">
                      ACTIVE EMERGENCY
                    </span>
                  ) : (
                    <span className="text-[10px] bg-slate-950/80 text-slate-300 border border-slate-700 px-2 py-0.5 rounded font-mono">
                      {activeTrainStatus.start_date || 'LIVE TODAY'}
                    </span>
                  )}
                </div>
                <div>
                  <h2 className="text-base font-black text-white leading-tight line-clamp-1">
                    {activeTrainStatus.train_name}
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">{activeTrainStatus.route_name}</p>
                </div>
              </div>
            </div>

            {/* 3 Navigation Tabs */}
            <div className="grid grid-cols-3 bg-slate-950 border-b border-slate-800 p-1.5 gap-1 shrink-0">
              {[
                { id: 'status', label: 'Live & GPS', icon: Activity },
                { id: 'schedule', label: `Route (${displayedRouteStations.length})`, icon: RouteIcon },
                { id: 'station', label: 'Station Info', icon: Building2 },
              ].map((tab) => {
                const Icon = tab.icon
                const active = inspectorTab === tab.id
                return (
                  <button
                    key={tab.id}
                    onClick={() => setInspectorTab(tab.id)}
                    className={`flex items-center justify-center space-x-1.5 py-2 px-2 rounded-lg text-xs font-bold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Tab Content Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">

              {/* TAB 1: LIVE RUNNING STATUS & GPS ESTIMATES */}
              {inspectorTab === 'status' && (
                <div className="space-y-4">
                  {/* Live Location Banner */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        Current Telemetry Position
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        Updated: {activeTrainStatus.last_updated?.includes('T') ? activeTrainStatus.last_updated.split('T')[1].slice(0, 8) : 'Just now'}
                      </span>
                    </div>
                    <div className="text-sm font-black text-white">
                      {activeTrainStatus.current_status || `${activeTrainStatus.current_station_name} (${activeTrainStatus.current_station})`}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300 pt-1">
                      <span>Prev Halt: <strong className="text-slate-200">{activeTrainStatus.previous_halt_code || activeTrainStatus.current_station}</strong></span>
                      <ArrowRight className="w-3.5 h-3.5 text-blue-400" />
                      <span>Next Halt: <strong className="text-emerald-400">{activeTrainStatus.next_station}</strong> ({activeTrainStatus.expected_arrival_time})</span>
                    </div>
                  </div>

                  {/* Journey Progress Bar */}
                  <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-slate-400">Covered: <strong className="text-white">{activeTrainStatus.distance_covered_km} km</strong></span>
                      <span className="text-emerald-400 font-bold">{activeTrainStatus.progress_percent}%</span>
                      <span className="text-slate-400">Total: <strong className="text-white">{activeTrainStatus.total_route_km} km</strong></span>
                    </div>
                    <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-blue-500 to-emerald-400 h-2.5 rounded-full transition-all duration-500"
                        style={{ width: `${activeTrainStatus.progress_percent}%` }}
                      ></div>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Remaining to {activeTrainStatus.next_station}: <strong className="text-amber-300">{activeTrainStatus.distance_to_next_km} km</strong></span>
                      <span>Max Speed: {activeTrainStatus.max_speed_kmph} km/h</span>
                    </div>
                  </div>

                  {/* GPS-Based Tracking Estimate Telemetry Card */}
                  <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 flex items-center space-x-1">
                      <Navigation className="w-3 h-3" />
                      <span>GPS-Based Tracking Estimation Engine</span>
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                      <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                        <span className="text-[10px] text-slate-500 block">Estimated Coords</span>
                        <span className="text-white font-bold">{trainLat.toFixed(4)}, {trainLng.toFixed(4)}</span>
                      </div>
                      <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                        <span className="text-[10px] text-slate-500 block">Heading Bearing</span>
                        <span className="text-amber-300 font-bold">{activeTrainStatus.current_gps?.bearing_degrees ?? 0}°</span>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Method: <strong className="text-slate-200">{activeTrainStatus.current_gps?.estimation_method || 'RailRadar Segment Interpolation'}</strong>
                    </div>
                  </div>

                  {/* Coach Position Sequence (If available from RailRadar) */}
                  {activeTrainStatus.coach_tokens?.length > 0 && (
                    <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                          Rake Coach Sequence ({activeTrainStatus.coach_tokens.length} Cars)
                        </span>
                        <Link to={`/coaches?train=${activeTrainStatus.train_number}`} className="text-[10px] text-cyan-400 hover:underline font-bold">
                          Inspect Berths &rarr;
                        </Link>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {activeTrainStatus.coach_tokens.map((tok, i) => (
                          <span key={i} className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                            tok.startsWith('E') ? 'bg-amber-950 text-amber-300 border-amber-700' :
                            tok.startsWith('H') || tok.startsWith('A') ? 'bg-purple-950 text-purple-300 border-purple-700' :
                            tok.startsWith('B') || tok.startsWith('C') ? 'bg-blue-950 text-blue-300 border-blue-700' :
                            'bg-slate-900 text-slate-300 border-slate-700'
                          }`}>
                            {tok}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Jump Actions */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      to={`/coaches?train=${activeTrainStatus.train_number}`}
                      className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-cyan-800/50 rounded-xl text-center transition"
                    >
                      <div className="text-xs font-bold text-cyan-400 flex items-center justify-center space-x-1">
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Coach Blueprint</span>
                      </div>
                      <span className="text-[10px] text-slate-400">Safety &amp; Berths</span>
                    </Link>
                    <Link
                      to={`/station-board?station=${activeTrainStatus.next_station || 'CNB'}`}
                      className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-amber-800/50 rounded-xl text-center transition"
                    >
                      <div className="text-xs font-bold text-amber-400 flex items-center justify-center space-x-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{activeTrainStatus.next_station} Live Board</span>
                      </div>
                      <span className="text-[10px] text-slate-400">Platform &amp; Delays</span>
                    </Link>
                  </div>
                </div>
              )}

              {/* TAB 2: TRAIN ROUTE & SCHEDULES */}
              {inspectorTab === 'schedule' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                    <span className="text-[11px] font-bold text-slate-300">
                      {showAllPassingStations ? 'Full Corridor Passing Stations' : 'Scheduled Commercial Halts'}
                    </span>
                    {activeTrainStatus.full_route?.length > 0 && (
                      <button
                        onClick={() => setShowAllPassingStations((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition border ${
                          showAllPassingStations
                            ? 'bg-blue-600 text-white border-blue-500'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        {showAllPassingStations ? `Showing All (${activeTrainStatus.full_route.length})` : `Show All Stations (${activeTrainStatus.full_route.length})`}
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {displayedRouteStations.map((st, idx) => {
                      const isNext = st.station_code === activeTrainStatus.next_station
                      const isCurrent = st.is_current_position || st.station_code === activeTrainStatus.current_station
                      const isPassed = st.status === 'PASSED'

                      return (
                        <div
                          key={`${st.station_code}-${st.sequence || idx}`}
                          className={`p-2.5 rounded-xl border text-xs flex justify-between items-center transition ${
                            isCurrent
                              ? 'bg-amber-950/40 border-amber-500/70 ring-1 ring-amber-500/30'
                              : isNext
                              ? 'bg-emerald-950/50 border-emerald-600 ring-1 ring-emerald-500/30'
                              : isPassed
                              ? 'bg-slate-950/50 border-slate-800/80 opacity-75'
                              : 'bg-slate-950 border-slate-800'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center space-x-1.5">
                              <span className="text-[10px] font-mono text-slate-500">#{st.sequence || idx + 1}</span>
                              <span className="font-bold text-white truncate">{st.station_name}</span>
                              <span className="font-mono text-[10px] text-cyan-400">({st.station_code})</span>
                              {!st.is_halt && (
                                <span className="text-[9px] bg-slate-800 text-slate-400 px-1 rounded">PASS</span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-x-2 mt-0.5">
                              {st.platform && st.platform !== '-' && <span>PF {st.platform}</span>}
                              <span>{st.distance_km} km</span>
                              {st.speed_to_next_kmph && <span className="font-mono">{st.speed_to_next_kmph} km/h</span>}
                              {st.has_medical && <span className="text-rose-400 font-semibold">Trauma Unit</span>}
                            </div>
                          </div>

                          <div className="text-right shrink-0 space-y-0.5">
                            <div className="font-mono font-bold text-slate-200">
                              {st.act_arr || st.sch_arr}
                              {st.sch_arr && st.act_arr && st.act_arr !== st.sch_arr && (
                                <span className="text-[9px] text-slate-500 line-through ml-1">{st.sch_arr}</span>
                              )}
                            </div>
                            <div className="flex items-center justify-end space-x-1">
                              {isCurrent && (
                                <span className="text-[9px] bg-amber-500 text-slate-950 font-black px-1.5 rounded uppercase">
                                  HERE NOW
                                </span>
                              )}
                              {isNext && !isCurrent && (
                                <span className="text-[9px] bg-emerald-900 text-emerald-200 font-bold px-1.5 rounded uppercase animate-pulse">
                                  NEXT HALT
                                </span>
                              )}
                              {!isNext && !isCurrent && (
                                <span className="text-[9px] text-slate-500 font-mono uppercase">
                                  {isPassed ? 'DEPARTED' : 'UPCOMING'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: STATION INFORMATION & HANDOVER */}
              {inspectorTab === 'station' && (
                <div className="space-y-3.5">
                  <div className="bg-slate-950 border border-emerald-800/60 p-4 rounded-xl space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                      Upcoming Emergency Handover Station
                    </span>
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-base font-black text-white">{activeTrainStatus.next_station_name}</h3>
                        <span className="text-xs font-mono text-emerald-400">Code: {activeTrainStatus.next_station}</span>
                      </div>
                      <span className="text-xs font-mono font-bold bg-amber-950 text-amber-300 border border-amber-700 px-2 py-1 rounded-lg">
                        ETA ~{activeTrainStatus.eta_next_station_minutes}m
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                      <Link
                        to={`/station-board?station=${activeTrainStatus.next_station}`}
                        className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-center transition"
                      >
                        Live Arrivals Board &rarr;
                      </Link>
                      <Link
                        to="/operator/handover"
                        className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-600/50 rounded-lg font-bold text-center transition"
                      >
                        Handover Readiness &rarr;
                      </Link>
                    </div>
                  </div>

                  {/* Origin & Destination Summary */}
                  <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl space-y-2.5 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Origin &amp; Destination Terminals
                    </span>
                    <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                      <div>
                        <span className="text-[10px] text-slate-500 block">ORIGIN</span>
                        <strong className="text-white">{activeTrainStatus.source_station_name || activeTrainStatus.source_station}</strong>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-500" />
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">DESTINATION</span>
                        <strong className="text-white">{activeTrainStatus.destination_station_name || activeTrainStatus.destination_station}</strong>
                      </div>
                    </div>
                    {activeTrainStatus.run_days?.length > 0 && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-slate-400">Operating Days:</span>
                        <div className="flex space-x-1">
                          {activeTrainStatus.run_days.map((d) => (
                            <span key={d} className="text-[9px] uppercase font-mono bg-slate-900 text-cyan-300 px-1.5 py-0.5 rounded border border-slate-800">
                              {d}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {activeTrainStatus.classes?.length > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Travel Classes:</span>
                        <span className="font-mono text-amber-300 font-bold">{activeTrainStatus.classes.join(', ')}</span>
                      </div>
                    )}
                  </div>

                  {/* Link to Station Amenities / Rail Guide */}
                  <Link
                    to="/rail-guide"
                    className="block p-3.5 bg-slate-950 hover:bg-slate-900 border border-slate-800 rounded-xl text-xs transition"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Building2 className="w-4 h-4 text-blue-400" />
                        <span className="font-bold text-white">Station Amenities, Lounges &amp; Cloakrooms</span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Inspect wheelchair assistance, food plazas, and metro transfer info across major railway junctions.
                    </p>
                  </Link>
                </div>
              )}
            </div>

            {/* Panel Footer */}
            <div className="px-4 py-2.5 bg-slate-950 border-t border-slate-800 flex justify-between items-center text-[10px] text-slate-400 shrink-0">
              <span className="text-amber-300 font-semibold truncate max-w-[65%]">{activeTrainStatus.source}</span>
              <span className="text-emerald-400 font-mono font-bold">
                CONFIDENCE {Math.round((activeTrainStatus.confidence || 0.95) * 100)}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* National Fleet Live Running Status Wall */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 md:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center space-x-2">
              <Train className="w-5 h-5 text-blue-400" />
              <span>Monitored Indian Railways Express Fleet</span>
            </h2>
            <p className="text-xs text-slate-400">
              Click any train card to lock on RailRadar Live Status &amp; GPS Telemetry, or search any 5-digit train above.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL', label: `All (${fleet.length})` },
              { id: 'VANDE_BHARAT', label: 'Vande Bharat' },
              { id: 'RAJDHANI', label: 'Rajdhani' },
              { id: 'EMERGENCY', label: `Alerts (${fleet.filter(f => f.has_active_emergency).length})` },
              { id: 'DELAYED', label: 'Delayed' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setTypeFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  typeFilter === f.id
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredFleet.map((t) => {
            const isSelected = t.train_number === selectedTrain

            return (
              <div
                key={t.train_number}
                onClick={() => handleSelectTrain(t.train_number)}
                className={`rounded-2xl border cursor-pointer transition shadow-lg flex flex-col justify-between overflow-hidden group ${
                  isSelected
                    ? 'bg-blue-950/50 border-blue-500 ring-2 ring-blue-500/40'
                    : t.has_active_emergency
                    ? 'bg-rose-950/20 border-rose-800 hover:bg-rose-950/30'
                    : 'bg-slate-950 border-slate-800 hover:bg-slate-900 hover:border-slate-700'
                }`}
              >
                <div className="h-24 relative overflow-hidden bg-slate-900 border-b border-slate-800/80">
                  <img
                    src={getTrainPhoto(t)}
                    alt={t.train_name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    onError={(e) => {
                      e.target.onerror = null
                      e.target.src = '/trains/vande-bharat-express.jpg'
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent p-2.5 flex items-end justify-between">
                    <span className="text-[10px] font-mono font-bold bg-black/80 text-amber-300 px-2 py-0.5 rounded border border-amber-600/40">
                      #{t.train_number}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded font-mono border ${
                      !t.is_simulated
                        ? 'bg-emerald-950/90 text-emerald-300 border-emerald-600/50'
                        : 'bg-black/80 text-cyan-300 border-cyan-800/60'
                    }`}>
                      {!t.is_simulated ? 'RAILRADAR LIVE' : (t.train_type || 'EXPRESS')}
                    </span>
                  </div>
                </div>

                <div className="p-4 flex flex-col justify-between flex-1">
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <div className="min-w-0">
                        <span className="font-bold text-white text-sm block truncate">{t.train_name}</span>
                        <span className="font-mono text-[11px] font-bold text-blue-400">
                          {t.source_station || t.current_station} &rarr; {t.destination_station || t.next_station}
                        </span>
                      </div>
                      {t.has_active_emergency ? (
                        <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-800 font-bold px-1.5 py-0.5 rounded animate-pulse shrink-0">
                          ALERT
                        </span>
                      ) : (
                        <span className={`text-[10px] border font-bold px-1.5 py-0.5 rounded font-mono shrink-0 ${
                          t.delay_minutes <= 0
                            ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                            : 'bg-amber-950 text-amber-300 border-amber-800'
                        }`}>
                          {t.delay_minutes <= 0 ? 'ON TIME' : `+${t.delay_minutes}m`}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-400 space-y-1 mb-3">
                      <div className="truncate">Next Halt: <strong className="text-slate-200">{t.next_station_name}</strong></div>
                      <div>ETA: <strong className="text-amber-400">~{t.eta_next_station_minutes} mins</strong> ({t.distance_to_next_km} km)</div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-[11px]">
                    <span className="font-mono text-emerald-400 font-semibold">{t.speed_kmph} km/h</span>
                    <span className="text-blue-400 font-semibold flex items-center space-x-1">
                      <span>{isSelected ? 'Tracking' : 'Track Route'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
