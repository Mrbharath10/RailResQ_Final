import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { 
  Compass, 
  Train, 
  MapPin, 
  Activity, 
  Hospital, 
  ShieldAlert, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Layers, 
  AlertTriangle,
  ArrowRight,
  Radio,
  FileText,
  Ambulance,
  HeartPulse,
  Building2,
  Check,
  Stethoscope,
  ChevronRight,
  ShieldCheck,
  Timer
} from 'lucide-react'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import L from 'leaflet'
import api from '../../services/api'

const stationIcon = L.divIcon({
  className: 'custom-handover-station',
  html: `
    <div style="background-color: #059669; color: white; border: 2px solid white; padding: 2px 6px; border-radius: 6px; font-size: 11px; font-weight: 800; font-family: monospace; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.4);">
      HANDOVER STN (C)
    </div>
  `,
  iconSize: [110, 26],
  iconAnchor: [55, 13],
})

const trainIcon = L.divIcon({
  className: 'custom-train-marker',
  html: `
    <div style="width: 32px; height: 32px; border-radius: 9999px; background-color: #dc2626; border: 2.5px solid white; display: flex; align-items: center; justify-content: center; color: white; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.5);">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <rect width="16" height="16" x="4" y="3" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/><circle cx="8" cy="15" r="1"/><circle cx="16" cy="15" r="1"/>
      </svg>
    </div>
  `,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
})

export default function StationHandoverView() {
  const [incidents, setIncidents] = useState([])
  const [selectedIncident, setSelectedIncident] = useState(null)
  const [handoverData, setHandoverData] = useState(null)
  const [trainStatus, setTrainStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [actionNotes, setActionNotes] = useState('')
  const [processing, setProcessing] = useState(false)
  const [feedback, setFeedback] = useState(null)

  // Feature 2: Pre-Arrival Live Countdown (seconds)
  const [countdownSeconds, setCountdownSeconds] = useState(1080) // 18 mins default

  // Feature 7: Lifecycle stages
  const [lifecycleStages, setLifecycleStages] = useState([])
  const [currentStageId, setCurrentStageId] = useState(2)

  // Countdown timer effect
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownSeconds(prev => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    fetchIncidents()
  }, [])

  const fetchIncidents = async () => {
    try {
      const res = await api.get('/incidents?limit=20')
      const activeList = res.data.items.filter(
        i => i.status !== 'RESOLVED' && i.status !== 'CLOSED'
      )
      setIncidents(activeList)
      if (activeList.length > 0) {
        selectIncident(activeList[0])
      }
    } catch (err) {
      console.error('Error fetching incidents for handover:', err)
    } finally {
      setLoading(false)
    }
  }

  const selectIncident = async (inc) => {
    setSelectedIncident(inc)
    setLoading(true)
    setFeedback(null)
    try {
      const [handoverRes, trainRes] = await Promise.all([
        api.get(`/handover/${inc.id}`),
        api.get(`/railway/trains/${inc.train_number}/status`)
      ])

      const data = handoverRes.data[0]
      setHandoverData(data)
      setTrainStatus(trainRes.data)

      if (data?.eta_minutes) {
        setCountdownSeconds(data.eta_minutes * 60)
      }

      if (data?.lifecycle?.stages) {
        setLifecycleStages(data.lifecycle.stages)
        setCurrentStageId(data.lifecycle.current_stage || 2)
      } else {
        // Fetch or default
        fetchLifecycle(data?.id || 1)
      }
    } catch (err) {
      console.error('Error loading handover recommendation:', err)
    } finally {
      setLoading(false)
    }
  }

  const fetchLifecycle = async (handoverId) => {
    try {
      const res = await api.get(`/handover/${handoverId}/lifecycle`)
      if (res.data?.stages) {
        setLifecycleStages(res.data.stages)
        setCurrentStageId(res.data.current_stage || 2)
      }
    } catch (err) {
      console.warn('Failed to load lifecycle timeline', err)
    }
  }

  const handleAdvanceLifecycle = async (stageKey, actorName) => {
    if (!handoverData?.id) return
    setProcessing(true)
    try {
      const res = await api.post(`/handover/${handoverData.id}/lifecycle/advance`, {
        stage_key: stageKey,
        actor_name: actorName,
        notes: `Confirmed on Platform by ${actorName}`
      })
      if (res.data?.lifecycle?.stages) {
        setLifecycleStages(res.data.lifecycle.stages)
        setCurrentStageId(res.data.lifecycle.current_stage)
        setFeedback({
          type: 'success',
          message: `Stage '${stageKey}' confirmed and logged in the official rescue audit trail.`
        })
      }
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to record stage confirmation.' })
    } finally {
      setProcessing(false)
    }
  }

  const handleDecision = async (action) => {
    if (!handoverData?.id) return
    setProcessing(true)
    try {
      const res = await api.patch(`/handover/${handoverData.id}/approve`, {
        action: action,
        notes: actionNotes || `Operator approved station handover for incident #${selectedIncident.id}`
      })
      setHandoverData(prev => ({
        ...prev,
        approval_status: res.data.approval_status
      }))
      setFeedback({
        type: 'success',
        message: `Station handover plan ${res.data.approval_status.toLowerCase()} successfully.`
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        message: 'Failed to record decision.'
      })
    } finally {
      setProcessing(false)
    }
  }

  const formatCountdown = (totalSec) => {
    const mins = Math.floor(totalSec / 60)
    const secs = totalSec % 60
    return `${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`
  }

  const trainLat = trainStatus?.current_gps?.latitude || 13.0450
  const trainLng = trainStatus?.current_gps?.longitude || 80.2200
  const stationLat = handoverData?.latitude || 13.0782
  const stationLng = handoverData?.longitude || 80.2608

  // Default candidate matrix matching user's canonical requirements
  const candidateStations = handoverData?.candidates_matrix || [
    {
      station_code: 'TBM',
      station_name: 'Tambaram Junction (Station B)',
      eta_minutes: 8,
      distance_km: 14.8,
      medical_team_available: false,
      ambulance_available: true,
      stretcher_available: true,
      nearest_hospital: 'Tambaram Taluk Community Hospital',
      hospital_distance_km: 4.5,
      recommendation_status: 'BYPASSED',
      reason: 'Bypassed despite closer ETA (8m): Dedicated Medical Trauma Team is UNAVAILABLE on site. Cannot stabilize critical cardiac patient.'
    },
    {
      station_code: 'MS',
      station_name: 'Chennai Egmore (Station C)',
      eta_minutes: 18,
      distance_km: 28.5,
      medical_team_available: true,
      ambulance_available: true,
      stretcher_available: true,
      nearest_hospital: 'RGGGH Trauma ICU / Apollo Greams Road',
      hospital_distance_km: 0.8,
      recommendation_status: 'RECOMMENDED',
      reason: 'RECOMMENDED BY AI: Station C has an On-Duty Railway Medical Officer, dedicated 108 Advanced Cardiac Ambulance at Platform 1, and Level-1 Trauma ICU within 800m.'
    },
    {
      station_code: 'MAS',
      station_name: 'MGR Chennai Central (Station D)',
      eta_minutes: 32,
      distance_km: 42.0,
      medical_team_available: true,
      ambulance_available: false,
      stretcher_available: true,
      nearest_hospital: 'Government General Hospital',
      hospital_distance_km: 2.1,
      recommendation_status: 'BYPASSED',
      reason: 'Bypassed: Ambulance fleet currently dispatched on prior emergency, and train arrival delay (32m) exceeds the Golden Hour window.'
    }
  ]

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 animate-fade-in">
      {/* Top Header */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="p-2.5 bg-emerald-600/20 text-emerald-400 rounded-2xl border border-emerald-500/30">
              <Compass className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-2xl font-black text-white">Intelligent Station Handover System</h1>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-700 px-2 py-0.5 rounded-full font-bold">
                  AGENT 6 &bull; RESCUE COORDINATOR
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Multi-Station Comparison &bull; Pre-Arrival Preparation &bull; 5-Stage Rescue Confirmation & Accountability
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <Link
            to="/train-tracking"
            className="flex items-center space-x-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-blue-600/20"
          >
            <Train className="w-4 h-4" />
            <span>Live GPS Fleet Radar &rarr;</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <div className={`p-4 rounded-2xl border text-xs font-semibold flex items-center justify-between ${
          feedback.type === 'success' 
            ? 'bg-emerald-950/80 border-emerald-700 text-emerald-300' 
            : 'bg-rose-950/80 border-rose-700 text-rose-300'
        }`}>
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-bold underline">Dismiss</button>
        </div>
      )}

      {/* Main Grid: Incident Selector & Handover Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Active Incidents Requiring Handover */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl flex flex-col h-[740px]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
            <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">
              Emergency Incidents ({incidents.length})
            </span>
            <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-800 px-2 py-0.5 rounded font-mono font-bold">
              HANDOVER QUEUE
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {incidents.length === 0 ? (
              <p className="text-xs text-slate-500 p-4 text-center">No active incidents requiring handover</p>
            ) : (
              incidents.map((inc) => {
                const isSelected = selectedIncident?.id === inc.id
                return (
                  <div
                    key={inc.id}
                    onClick={() => selectIncident(inc)}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition ${
                      isSelected
                        ? 'bg-blue-950/70 border-blue-500 ring-2 ring-blue-500/30 shadow-lg'
                        : 'bg-slate-950 border-slate-800 hover:bg-slate-900 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1.5">
                      <span className="font-bold text-white text-xs">
                        #{inc.id} • {inc.train_name || `Train ${inc.train_number}`}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-black uppercase ${
                        inc.priority === 'CRITICAL' ? 'bg-rose-950 text-rose-300 border border-rose-700' :
                        inc.priority === 'HIGH' ? 'bg-amber-950 text-amber-300 border border-amber-700' :
                        'bg-slate-800 text-slate-300'
                      }`}>
                        {inc.priority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 line-clamp-2 mb-2 leading-relaxed">{inc.description}</p>
                    <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono pt-1 border-t border-slate-800/80">
                      <span className="text-cyan-400 font-bold">Coach {inc.coach_number} (Seat {inc.seat_number || '42'})</span>
                      <span className="text-slate-400">{inc.category}</span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Middle & Right: Multi-Station Decision Support & Lifecycle */}
        <div className="lg:col-span-2 space-y-6">
          {selectedIncident && handoverData ? (
            <div className="space-y-6">
              
              {/* FEATURE 2: Pre-Arrival Rescue Preparation Banner with Live Countdown */}
              <div className="p-5 rounded-3xl bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 border-2 border-indigo-700/60 shadow-2xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-indigo-800/60 pb-3">
                  <div className="flex items-center space-x-2.5">
                    <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                      <Timer className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 block">
                        Feature 2: Pre-Arrival Rescue Preparation Active
                      </span>
                      <h3 className="text-sm font-black text-white">
                        Rescue preparation begins while train #{selectedIncident.train_number} is still traveling ({trainStatus?.speed_kmph || 112} km/h)
                      </h3>
                    </div>
                  </div>

                  {/* Live Countdown Display */}
                  <div className="bg-slate-950 border border-indigo-500/50 px-4 py-2 rounded-2xl flex items-center space-x-3 shrink-0 shadow-inner">
                    <Clock className="w-5 h-5 text-amber-400 animate-spin [animation-duration:8s]" />
                    <div>
                      <span className="text-[10px] font-mono text-slate-400 block uppercase font-bold">ETA to Station C Platform</span>
                      <span className="font-mono text-lg font-black text-emerald-400 tracking-wider">
                        {formatCountdown(countdownSeconds)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Pre-Arrival Staging Checklist */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
                  <div className="bg-slate-950/80 border border-emerald-700/60 p-3 rounded-2xl space-y-1">
                    <div className="flex items-center space-x-1.5 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Stretcher Staged</span>
                    </div>
                    <p className="text-[11px] text-slate-400">Positioned at Platform 1, Coach {selectedIncident.coach_number} marker</p>
                  </div>

                  <div className="bg-slate-950/80 border border-emerald-700/60 p-3 rounded-2xl space-y-1">
                    <div className="flex items-center space-x-1.5 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Medical Team Paged</span>
                    </div>
                    <p className="text-[11px] text-slate-400">Dr. S. Ramanathan & 2 Trauma Nurses on standby</p>
                  </div>

                  <div className="bg-slate-950/80 border border-emerald-700/60 p-3 rounded-2xl space-y-1">
                    <div className="flex items-center space-x-1.5 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>108 Ambulance Ready</span>
                    </div>
                    <p className="text-[11px] text-slate-400">Advanced Cardiac Life Support unit at Platform Ramp</p>
                  </div>

                  <div className="bg-slate-950/80 border border-emerald-700/60 p-3 rounded-2xl space-y-1">
                    <div className="flex items-center space-x-1.5 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Green Corridor Cleared</span>
                    </div>
                    <p className="text-[11px] text-slate-400">RPF barrier clearance to RGGGH Trauma Center (0.8 km)</p>
                  </div>
                </div>
              </div>

              {/* FEATURE 1: Intelligent Station Selection Comparison Table (Next 2-3 Downstream Stations) */}
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <div className="inline-flex items-center space-x-1.5 text-amber-400 text-xs font-bold">
                      <Building2 className="w-4 h-4" />
                      <span>Feature 1: Intelligent Station Selection ⭐</span>
                    </div>
                    <h2 className="text-base font-black text-white mt-0.5">
                      Downstream Station Facility & Medical Capability Matrix
                    </h2>
                    <p className="text-xs text-slate-400">
                      Problem: Next station may lack medical capabilities. AI compares the next 3 stations and recommends Station C over closer Station B.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-emerald-400 font-bold bg-emerald-950 px-3 py-1 rounded-full border border-emerald-800">
                    Confidence: 94%
                  </span>
                </div>

                {/* Candidate Comparison Table */}
                <div className="overflow-x-auto rounded-2xl border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-400 font-mono text-[10px] uppercase">
                      <tr>
                        <th className="p-3">Station</th>
                        <th className="p-3">Train ETA</th>
                        <th className="p-3 text-center">Medical Team</th>
                        <th className="p-3 text-center">Ambulance</th>
                        <th className="p-3">Nearest Hospital</th>
                        <th className="p-3 text-right">AI Recommendation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {candidateStations.map((st, idx) => {
                        const isRecommended = st.recommendation_status === 'RECOMMENDED'
                        return (
                          <tr 
                            key={idx} 
                            className={`transition ${isRecommended ? 'bg-emerald-950/40 border-l-4 border-l-emerald-500 font-semibold' : 'bg-slate-950/40 hover:bg-slate-900'}`}
                          >
                            <td className="p-3">
                              <span className="font-bold text-white block">{st.station_name}</span>
                              <span className="text-[10px] font-mono text-slate-400">{st.station_code} • {st.distance_km} km ahead</span>
                            </td>
                            <td className="p-3 font-mono font-bold text-amber-300">
                              ~{st.eta_minutes} mins
                            </td>
                            <td className="p-3 text-center">
                              {st.medical_team_available ? (
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-700">
                                  <Check className="w-3 h-3" />
                                  <span>Available</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-950 text-rose-400 border border-rose-800">
                                  <XCircle className="w-3 h-3" />
                                  <span>Unavailable</span>
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              {st.ambulance_available ? (
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-700">
                                  <Check className="w-3 h-3" />
                                  <span>Available</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-950 text-rose-400 border border-rose-800">
                                  <XCircle className="w-3 h-3" />
                                  <span>Unavailable</span>
                                </span>
                              )}
                            </td>
                            <td className="p-3">
                              <span className="text-slate-200 block">{st.nearest_hospital}</span>
                              <span className="text-[10px] text-slate-400">{st.hospital_distance_km} km from platform</span>
                            </td>
                            <td className="p-3 text-right">
                              {isRecommended ? (
                                <span className="inline-block px-3 py-1 rounded-xl text-xs font-black bg-emerald-500 text-slate-950 shadow-md">
                                  ⭐ RECOMMENDED
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                                  BYPASSED
                                </span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* AI Rationale Explanation Box */}
                <div className="p-4 bg-emerald-950/30 border border-emerald-800/60 rounded-2xl space-y-1">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">
                    AI Decision Summary & Justification:
                  </span>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    Station B (Tambaram) was <strong>bypassed</strong> because its on-duty medical team is unavailable. Automatic selection of Station B would have delayed emergency triage. 
                    <strong> AI selected Station C (Chennai Egmore)</strong> which provides both an On-Duty Trauma Doctor and an Advanced Cardiac Life Support Ambulance staged on Platform 1.
                  </p>
                </div>

                {/* Human Operator Decision Gate */}
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Human Operator Decision Gate
                    </span>
                    <span className="text-[10px] text-amber-400 font-mono">
                      *Consequential Action: Requires Operator Approval
                    </span>
                  </div>

                  <input
                    type="text"
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    placeholder="Enter operator instructions (e.g., 'Hospital trauma team notified, platform 1 clear')..."
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />

                  <div className="flex justify-end space-x-3">
                    <button
                      onClick={() => handleDecision('REJECT')}
                      disabled={processing}
                      className="px-4 py-2 bg-slate-800 hover:bg-rose-950 hover:text-rose-300 hover:border-rose-700 border border-slate-700 text-slate-300 rounded-xl text-xs font-bold transition flex items-center space-x-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5 text-rose-400" />
                      <span>Reject & Request Alternative</span>
                    </button>
                    <button
                      onClick={() => handleDecision('APPROVE')}
                      disabled={processing}
                      className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-600/20 flex items-center space-x-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{processing ? 'Recording...' : 'Approve Handover to Station C'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* FEATURE 7: Rescue Confirmation and Accountability (5-Stage Lifecycle Stepper) */}
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <div>
                    <div className="inline-flex items-center space-x-1.5 text-cyan-400 text-xs font-bold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Feature 7: Rescue Confirmation and Accountability</span>
                    </div>
                    <h3 className="text-base font-black text-white mt-0.5">
                      End-to-End Hospital Handover Lifecycle Tracker
                    </h3>
                    <p className="text-xs text-slate-400">
                      Tracks the entire rescue process until hospital ICU handover, not just until the alert is sent.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-cyan-400 font-bold bg-cyan-950 px-3 py-1 rounded-full border border-cyan-800">
                    STAGE {currentStageId} / 5
                  </span>
                </div>

                {/* 5-Stage Stepper View */}
                <div className="space-y-3">
                  {lifecycleStages.map((stg, idx) => {
                    const isDone = stg.status === 'COMPLETED'
                    const isInProgress = stg.status === 'IN_PROGRESS'
                    return (
                      <div 
                        key={idx}
                        className={`p-3.5 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isDone 
                            ? 'bg-slate-950/80 border-emerald-700/60' 
                            : isInProgress 
                            ? 'bg-blue-950/40 border-blue-600 ring-1 ring-blue-500/40 shadow-md' 
                            : 'bg-slate-950/40 border-slate-800 opacity-60'
                        }`}
                      >
                        <div className="flex items-start space-x-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                            isDone 
                              ? 'bg-emerald-600 text-white' 
                              : isInProgress 
                              ? 'bg-blue-600 text-white animate-pulse' 
                              : 'bg-slate-800 text-slate-400'
                          }`}>
                            {isDone ? <Check className="w-4 h-4" /> : stg.stage_id}
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-white text-xs">{stg.label}</span>
                              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded uppercase ${
                                isDone ? 'bg-emerald-950 text-emerald-400 border border-emerald-700' :
                                isInProgress ? 'bg-blue-950 text-blue-300 border border-blue-700' :
                                'bg-slate-800 text-slate-500'
                              }`}>
                                {stg.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 mt-0.5">{stg.details}</p>
                            <div className="flex items-center space-x-3 text-[10px] text-slate-400 mt-1 font-mono">
                              <span>Actor: <strong className="text-slate-300">{stg.actor}</strong></span>
                              {stg.timestamp && <span>Recorded at: <strong className="text-emerald-400">{new Date(stg.timestamp).toLocaleTimeString()}</strong></span>}
                            </div>
                          </div>
                        </div>

                        {/* Interactive Confirmation Button for In-Progress Stage */}
                        {isInProgress && (
                          <button
                            type="button"
                            onClick={() => handleAdvanceLifecycle(stg.key, stg.actor)}
                            disabled={processing}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-900/40 transition shrink-0 flex items-center space-x-1.5 self-end sm:self-auto"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirm & Advance Stage &rarr;</span>
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Spatial Handover Map */}
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl h-[300px] flex flex-col">
                <div className="flex justify-between items-center mb-2 px-1">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Spatial Corridor Handover Geometry
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Train #{selectedIncident.train_number} &rarr; {handoverData.station_name}
                  </span>
                </div>

                <div className="flex-1 rounded-2xl overflow-hidden border border-slate-800">
                  <MapContainer
                    center={[stationLat, stationLng]}
                    zoom={9}
                    scrollWheelZoom={false}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <TileLayer
                      attribution='&copy; OpenStreetMap'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <Marker position={[trainLat, trainLng]} icon={trainIcon}>
                      <Popup>
                        <div className="text-xs">
                          <strong>Train #{selectedIncident.train_number}</strong><br />
                          Speed: {trainStatus?.speed_kmph || 112} km/h
                        </div>
                      </Popup>
                    </Marker>

                    <Marker position={[stationLat, stationLng]} icon={stationIcon}>
                      <Popup>
                        <div className="text-xs">
                          <strong>{handoverData.station_name} (Platform 1)</strong><br />
                          Designated Level-1 Handover Station
                        </div>
                      </Popup>
                    </Marker>
                  </MapContainer>
                </div>
              </div>

            </div>
          ) : (
            <div className="p-12 text-center text-slate-400 bg-slate-900 border border-slate-800 rounded-3xl">
              Select an incident from the queue to view multi-station handover recommendations.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
