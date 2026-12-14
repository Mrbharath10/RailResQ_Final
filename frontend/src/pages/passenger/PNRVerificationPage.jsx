import React, { useState, useEffect } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { 
  ShieldCheck, 
  Search, 
  Train, 
  Calendar, 
  Clock, 
  MapPin, 
  Users, 
  AlertTriangle, 
  CheckCircle2, 
  ShieldAlert, 
  Copy, 
  Check, 
  FileText,
  ArrowRight,
  Info,
  Radio,
  Zap,
  Navigation
} from 'lucide-react'
import api from '../../services/api'

// Pre-seeded Demo PNR shortcuts for instant academic demonstration
const SAMPLE_DEMO_PNRS = [
  { pnr: '4829103847', label: '🚆 #12637 Chennai Egmore → Madurai (Pandian Superfast)' },
  { pnr: '6194820371', label: '🚆 #20607 Chennai Central → Bengaluru (Vande Bharat)' },
  { pnr: '4456758829', label: '🚆 #12675 Chennai Central → Coimbatore (Kovai SF)' }
]

export default function PNRVerificationPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const [inputPnr, setInputPnr] = useState(searchParams.get('pnr') || '')
  const [verifying, setVerifying] = useState(false)
  const [pnrResult, setPnrResult] = useState(null)
  const [errorMsg, setErrorMsg] = useState(null)
  const [copied, setCopied] = useState(false)
  const [qrailInfo, setQrailInfo] = useState(null)

  useEffect(() => {
    api.get('/railway/qrail/status').then(r => setQrailInfo(r.data)).catch(() => {})
  }, [])

  const handleVerify = async (pnrToQuery) => {
    const target = (pnrToQuery || inputPnr).trim()
    if (!target) {
      setErrorMsg('Please enter a 10-digit Demo PNR number.')
      return
    }

    setVerifying(true)
    setErrorMsg(null)
    setPnrResult(null)

    try {
      const res = await api.get(`/booking/pnr/verify/${target}`)
      if (res.data.verified) {
        setPnrResult(res.data)
      } else {
        setErrorMsg(res.data.message || 'Invalid or unregistered Demo PNR.')
      }
    } catch (err) {
      console.error('PNR verification error:', err)
      const detail = err.response?.data?.detail || `Demo PNR '${target}' was not found in the booking database.`
      setErrorMsg(detail)
    } finally {
      setVerifying(false)
    }
  }

  useEffect(() => {
    if (inputPnr.trim()) {
      handleVerify(inputPnr.trim())
    }
  }, [])

  const handleCopy = () => {
    if (!pnrResult) return
    navigator.clipboard.writeText(pnrResult.demo_pnr)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Pre-fill parameters for Emergency Reporting Workflow
  const firstPass = pnrResult?.passengers?.[0]
  const emergencySosUrl = pnrResult
    ? `/passenger/report?train=${pnrResult.train_number}&trainName=${encodeURIComponent(pnrResult.train_name)}&coach=${firstPass?.coach || 'B1'}&seat=${firstPass?.berth || '34'}&passengerName=${encodeURIComponent(firstPass?.name || 'Passenger')}&pnr=${pnrResult.demo_pnr}`
    : '/passenger/report'

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-16">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center space-x-3">
            <div className="bg-emerald-600/20 p-2.5 rounded-xl border border-emerald-500/30">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black text-white">Real-Time PNR Status &amp; Journey Verification</h1>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded font-mono font-bold">
                  10-DIGIT LIVE PNR
                </span>
                {qrailInfo?.configured && (
                  <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-700 px-2 py-0.5 rounded font-mono font-bold flex items-center space-x-1">
                    <Zap className="w-3 h-3 text-amber-400" />
                    <span>QRAIL v3: {qrailInfo.masked_key}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Live QRail.in PNR &amp; confirmed RailResQ tickets &bull; Coach &amp; berth chart &bull; Real-time train running context
              </p>
            </div>
          </div>

          {/* Independent Emergency SOS Button */}
          <Link
            to="/passenger/report"
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-rose-950 hover:bg-rose-900 border border-rose-800 text-rose-300 rounded-xl text-xs font-bold transition shadow"
            title="File an emergency complaint independently without needing a PNR"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span>Independent Emergency SOS &rarr;</span>
          </Link>
        </div>

        {/* Disclaimer Notice */}
        <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 flex items-start space-x-2">
          <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
          <span>
            Verifies 10-digit demo PNRs generated by the RailResQ mock railway booking engine. Validated journey details can be directly referenced when reporting onboard medical, fire, or cleanliness emergencies.
          </span>
        </div>
      </div>

      {/* PNR Search Box Deck */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleVerify()
          }}
          className="space-y-3"
        >
          <label className="text-xs font-bold text-slate-200 block">
            Enter 10-Digit Passenger Name Record (Demo PNR):
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="text"
                maxLength={10}
                value={inputPnr}
                onChange={(e) => setInputPnr(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 4829103847"
                className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={verifying}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-900/40 flex items-center justify-center space-x-1.5"
            >
              <ShieldCheck className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
              <span>{verifying ? 'Verifying PNR...' : 'Verify PNR Status'}</span>
            </button>
          </div>
        </form>

        {/* Rapid Test Scenario PNR Buttons */}
        <div className="space-y-1.5 pt-2 border-t border-slate-800">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Rapid Demonstration Demo PNRs (Click to verify instantly):
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_DEMO_PNRS.map((item) => (
              <button
                key={item.pnr}
                type="button"
                onClick={() => {
                  setInputPnr(item.pnr)
                  handleVerify(item.pnr)
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 transition flex items-center space-x-2"
              >
                <span>{item.label}</span>
                <span className="text-emerald-400 font-mono font-bold">({item.pnr})</span>
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300 flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Verified PNR Journey Results Card */}
      {pnrResult && (
        <div className="bg-slate-900 border-2 border-emerald-600/80 rounded-2xl p-6 shadow-2xl space-y-5 animate-fade-in">
          {/* Header & Status Pill */}
          <div className="flex flex-wrap justify-between items-start gap-3 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span className="text-xs text-emerald-400 font-bold uppercase tracking-wider">
                  {pnrResult.pnr_source || 'Verified Live PNR Record'}
                </span>
              </div>
              <div className="flex items-center space-x-3 pt-1">
                <span className="font-mono text-2xl font-black text-white tracking-wider">
                  {pnrResult.pnr || pnrResult.demo_pnr}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-md text-xs transition"
                  title="Copy PNR"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="text-right space-y-1">
              <span className={`px-3 py-1 rounded-lg text-xs font-black uppercase font-mono ${
                pnrResult.is_cancelled
                  ? 'bg-rose-950 text-rose-300 border border-rose-800'
                  : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
              }`}>
                {pnrResult.booking_status}
              </span>
              <span className="text-[10px] text-slate-400 block font-mono">
                Ref: {pnrResult.booking_reference}
              </span>
            </div>
          </div>

          {/* Real-Time Train Running Context Strip */}
          {pnrResult.live_train_status && (
            <div className="bg-slate-950 border border-cyan-800/50 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center space-x-2.5">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse shrink-0" />
                <div>
                  <span className="text-[10px] text-cyan-400 font-bold uppercase block">
                    Live Train Running Status ({pnrResult.live_train_status.data_mode})
                  </span>
                  <span className="text-slate-200">
                    Currently @ <strong className="text-white">{pnrResult.live_train_status.current_station_name || pnrResult.live_train_status.current_station}</strong> &bull;
                    Next Halt: <strong className="text-emerald-300">{pnrResult.live_train_status.next_station_name}</strong> (~{pnrResult.live_train_status.eta_next_station_minutes}m) &bull;
                    Speed: <strong className="font-mono text-amber-300">{pnrResult.live_train_status.speed_kmph} km/h</strong>
                  </span>
                </div>
              </div>
              <Link
                to={`/train-tracking?train=${pnrResult.train_number}`}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-bold flex items-center space-x-1 transition shrink-0"
              >
                <Navigation className="w-3 h-3" />
                <span>Track Live GPS</span>
              </Link>
            </div>
          )}

          {/* Train & Journey Route Timeline */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center space-x-2">
                <span className="font-mono text-xs font-black bg-blue-900 text-blue-300 px-2 py-0.5 rounded">
                  #{pnrResult.train_number}
                </span>
                <h3 className="text-sm font-bold text-white">{pnrResult.train_name}</h3>
              </div>
              <span className="text-xs text-blue-400 font-mono font-bold">
                Class: {pnrResult.travel_class} &bull; Quota: {pnrResult.quota}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Boarding Station:</span>
                <span className="font-bold text-xs text-white">{pnrResult.source_station}</span>
                <span className="font-mono text-emerald-400 font-bold text-xs block mt-0.5">{pnrResult.departure_time}</span>
              </div>

              <div className="text-right">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Destination Station:</span>
                <span className="font-bold text-xs text-white">{pnrResult.destination_station}</span>
                <span className="font-mono text-blue-400 font-bold text-xs block mt-0.5">{pnrResult.arrival_time}</span>
              </div>
            </div>
          </div>

          {/* Passenger Chart Status Table */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block">
              Passenger Chart & Allocated Berths:
            </span>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-slate-800 rounded-xl overflow-hidden">
                <thead className="bg-slate-950 text-slate-400 uppercase font-bold text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Passenger Name</th>
                    <th className="py-2 px-3">Age / Gender</th>
                    <th className="py-2 px-3">Coach</th>
                    <th className="py-2 px-3">Berth / Seat</th>
                    <th className="py-2 px-3">Berth Type</th>
                    <th className="py-2 px-3">Chart Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-slate-950/60 font-mono">
                  {pnrResult.passengers?.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/40">
                      <td className="py-2 px-3 text-slate-500">{idx + 1}</td>
                      <td className="py-2 px-3 font-bold text-white font-sans">{p.name}</td>
                      <td className="py-2 px-3 text-slate-300 font-sans">{p.age} / {p.gender}</td>
                      <td className="py-2 px-3 font-bold text-cyan-400">{p.coach}</td>
                      <td className="py-2 px-3 font-bold text-amber-400">{p.berth}</td>
                      <td className="py-2 px-3 text-slate-300 font-sans">{p.berth_type}</td>
                      <td className="py-2 px-3">
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Emergency Alert Cross-Link Banner */}
          {pnrResult.active_emergency_alerts_count > 0 && (
            <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-200 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  <strong>Active Emergency Onboard:</strong> There is an active emergency report open for Train #{pnrResult.train_number}.
                </span>
              </div>
              <Link
                to="/operator/dashboard"
                className="text-[10px] bg-rose-600 hover:bg-rose-500 text-white font-bold px-2.5 py-1 rounded-md transition"
              >
                View Triage
              </Link>
            </div>
          )}

          {/* Action Deck: Emergency SOS Integration + View Ticket */}
          <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-800">
            {/* Direct Integration with Emergency Incident System */}
            <Link
              to={emergencySosUrl}
              className="flex items-center space-x-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-rose-900/40"
              title="Pre-fills emergency report with verified Train, Coach, and Seat"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Report Emergency Distress for this Ticket (Pre-fills SOS) &rarr;</span>
            </Link>

            <Link
              to={`/ticket/${pnrResult.demo_pnr}`}
              className="flex items-center space-x-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition border border-slate-700"
            >
              <FileText className="w-3.5 h-3.5 text-blue-400" />
              <span>Open Digital Ticket Slip</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
