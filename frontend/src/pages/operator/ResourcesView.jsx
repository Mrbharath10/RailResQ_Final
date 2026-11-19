import React, { useState, useEffect } from 'react'
import { Users, Phone, MapPin, CheckCircle2, ShieldAlert, Plus, RefreshCw, Sparkles, Ambulance, Hospital, Activity, HeartPulse, UserCheck, Stethoscope } from 'lucide-react'
import api from '../../services/api'

export default function ResourcesView() {
  const [resources, setResources] = useState([])
  const [loading, setLoading] = useState(true)

  // Feature 5: Dynamic Simultaneous Allocation State
  const [multiAllocData, setMultiAllocData] = useState(null)
  const [allocLoading, setAllocLoading] = useState(false)

  const fetchResources = async () => {
    setLoading(true)
    try {
      const res = await api.get('/resources')
      setResources(res.data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const runSimultaneousAllocation = async () => {
    setAllocLoading(true)
    try {
      const res = await api.post('/resources/multi-emergency-allocation')
      setMultiAllocData(res.data)
    } catch (err) {
      console.error('Error running simultaneous resource allocation:', err)
    } finally {
      setAllocLoading(false)
    }
  }

  useEffect(() => {
    fetchResources()
    runSimultaneousAllocation()
  }, [])

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex justify-between items-center bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center space-x-2.5">
            <Users className="w-7 h-7 text-purple-400" />
            <span>Emergency Response Resources Directory</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Registered medical trauma units, RPF security squads, fire tenders, and station support teams.
          </p>
        </div>
        <button
          onClick={fetchResources}
          className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* FEATURE 5: Dynamic Rescue Resource Allocation */}
      <div className="bg-gradient-to-br from-purple-950/40 via-slate-900 to-slate-950 border border-purple-500/40 rounded-2xl p-6 shadow-2xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-purple-800/40 pb-4">
          <div>
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 bg-purple-900/60 border border-purple-400/40 rounded-full text-[11px] font-bold text-purple-300 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              <span>CORE FEATURE 5 &bull; DYNAMIC RESCUE RESOURCE ALLOCATION</span>
            </div>
            <h2 className="text-xl font-black text-white flex items-center space-x-2">
              <span>Joint Optimization for Simultaneous Emergencies</span>
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl mt-1 leading-relaxed">
              When two or more emergencies occur simultaneously, RailResQ dynamically checks available doctors, ALS/BLS ambulances, stretchers, and nearby hospital specializations to optimize assignments globally rather than handling each incident in isolation.
            </p>
          </div>

          <button
            onClick={runSimultaneousAllocation}
            disabled={allocLoading}
            className="self-start md:self-center px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-lg shadow-purple-600/30 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${allocLoading ? 'animate-spin' : ''}`} />
            <span>Re-Run Joint Allocation</span>
          </button>
        </div>

        {multiAllocData && (
          <div className="space-y-6">
            {/* Station Inventory Checklist */}
            <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300 block mb-2">
                Station Rescue Resources Inventory Pool:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Medical Teams:</span>
                  <strong className="text-slate-200">2 Officers Available</strong>
                  <div className="text-[10px] text-slate-400 mt-0.5">Trauma Surgeon & Gen MO</div>
                </div>
                <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Ambulance Fleet:</span>
                  <strong className="text-slate-200">1 ALS + 1 BLS</strong>
                  <div className="text-[10px] text-slate-400 mt-0.5">108 Emergency Network</div>
                </div>
                <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Stretchers Staged:</span>
                  <strong className="text-slate-200">2 Ready Units</strong>
                  <div className="text-[10px] text-slate-400 mt-0.5">Platform 1 & Lounge</div>
                </div>
                <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Hospital Network:</span>
                  <strong className="text-slate-200">2 Partner Centers</strong>
                  <div className="text-[10px] text-slate-400 mt-0.5">Apollo (Cath Lab) & Railway</div>
                </div>
              </div>
            </div>

            {/* Concurrent Emergencies Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {multiAllocData.concurrent_emergencies?.map((em) => (
                <div
                  key={em.incident_id}
                  className={`bg-slate-950 p-5 rounded-2xl border ${
                    em.priority.includes('CRITICAL') ? 'border-rose-500/60 shadow-rose-950/30' : 'border-amber-500/60 shadow-amber-950/30'
                  } shadow-xl flex flex-col justify-between space-y-4`}
                >
                  <div className="space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-mono font-bold text-purple-400">{em.incident_id}</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded ${
                            em.priority.includes('CRITICAL') ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'bg-amber-950 text-amber-300 border border-amber-800'
                          }`}>
                            {em.priority}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-white mt-1">{em.patient_name}</h3>
                      </div>
                      <span className="text-[10px] font-mono bg-slate-900 text-slate-300 px-2 py-1 rounded border border-slate-800">
                        {em.golden_hour_window}
                      </span>
                    </div>

                    <div className="text-xs text-slate-300 space-y-1">
                      <div>Train: <strong className="text-white">{em.train}</strong> &bull; Coach: <strong className="text-amber-400">{em.coach}</strong></div>
                      <div>Condition: <strong className="text-rose-300">{em.condition}</strong></div>
                    </div>

                    {/* AI Allocated Squads */}
                    <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 space-y-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300 block">
                        Dynamic Joint Resource Allocation:
                      </span>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="flex items-center space-x-1.5 text-slate-300">
                          <Stethoscope className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                          <span className="truncate">{em.allocated_resources?.assigned_medical_officer?.name}</span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-slate-300">
                          <Ambulance className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate font-semibold text-white">{em.allocated_resources?.assigned_ambulance?.type}</span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-slate-300">
                          <Activity className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                          <span className="truncate">{em.allocated_resources?.assigned_stretcher?.unit_name}</span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-slate-300">
                          <Hospital className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          <span className="truncate font-semibold text-rose-200">{em.allocated_resources?.assigned_destination_hospital?.name?.split(' ')[0]}</span>
                        </div>
                      </div>
                    </div>

                    {/* AI Rationale */}
                    <div className="text-xs text-slate-400 bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/60">
                      <span className="text-[10px] font-bold text-slate-300 uppercase block mb-0.5">Allocation Rationale:</span>
                      <p className="text-[11px] leading-relaxed text-slate-300">{em.ai_allocation_rationale}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Global Optimization Summary */}
            <div className="bg-emerald-950/30 border border-emerald-800/50 p-4 rounded-xl text-xs text-emerald-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div>
                <strong className="text-emerald-300 block mb-0.5">Uniqueness & Zero-Starvation Guarantee:</strong>
                {multiAllocData.joint_optimization_summary}
              </div>
              <span className="px-2.5 py-1 bg-emerald-900/60 text-emerald-300 rounded-lg font-mono font-bold text-[10px] shrink-0 border border-emerald-700">
                GLOBAL OPTIMA
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="text-xs font-bold text-slate-400 uppercase tracking-wider pt-2">
        Full Ground Response Roster & Capabilities
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {resources.map((r) => (
          <div
            key={r.id}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3 flex flex-col justify-between"
          >
            <div>
              <div className="flex justify-between items-start gap-2 mb-2">
                <div>
                  <h3 className="font-bold text-white text-sm leading-tight">{r.resource_name}</h3>
                  <span className="text-xs font-mono text-purple-400 font-semibold">{r.resource_code}</span>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  r.availability_status === 'AVAILABLE'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                    : 'bg-rose-950 text-rose-400 border border-rose-800'
                }`}>
                  {r.availability_status}
                </span>
              </div>

              <div className="text-xs text-slate-400 space-y-1">
                <div className="flex items-center space-x-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>Stationed at: <strong className="text-slate-200">{r.station_name} ({r.station_code})</strong></span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{r.contact_information}</span>
                </div>
              </div>

              {/* Capabilities */}
              <div className="pt-3 border-t border-slate-800 mt-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                  Capabilities & Equipment
                </span>
                <div className="flex flex-wrap gap-1">
                  {r.capabilities.map((cap, i) => (
                    <span key={i} className="text-[10px] bg-slate-950 text-slate-300 px-2 py-0.5 rounded border border-slate-800">
                      {cap}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-between items-center text-[11px] text-slate-500">
              <span>Type: {r.resource_type}</span>
              <span className="text-slate-400">ID #{r.id}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
