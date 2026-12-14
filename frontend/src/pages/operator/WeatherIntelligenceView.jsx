import React, { useState, useEffect, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import {
  CloudRain,
  Sun,
  Cloud,
  CloudLightning,
  CloudFog,
  Wind,
  Droplets,
  Eye,
  Thermometer,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Search,
  RefreshCw,
  Train,
  MapPin,
  Clock,
  Calendar,
  Activity,
  Navigation,
  ArrowRight,
  ExternalLink
} from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts'
import api from '../../services/api'

const QUICK_STATIONS = [
  { code: 'MAS', name: 'Chennai Central' },
  { code: 'SBC', name: 'KSR Bengaluru' },
  { code: 'MDU', name: 'Madurai Jn' },
  { code: 'CBE', name: 'Coimbatore Jn' },
  { code: 'NDLS', name: 'New Delhi' },
  { code: 'CNB', name: 'Kanpur Central' },
  { code: 'HWH', name: 'Howrah Jn' },
  { code: 'CSMT', name: 'Mumbai CSMT' },
  { code: 'BPL', name: 'Bhopal Jn' }
]

const QUICK_TRAINS = [
  { num: '22436', label: '22436 Vande Bharat' },
  { num: '12393', label: '12393 Sampoorna Kranti' },
  { num: '12637', label: '12637 Pandian Express' },
  { num: '12952', label: '12952 Tejas Rajdhani' },
  { num: '12622', label: '12622 Tamil Nadu Exp' },
  { num: '20607', label: '20607 Mysuru Vande Bharat' }
]

const RISK_STYLES = {
  CRITICAL: 'bg-rose-950/90 text-rose-300 border-rose-500/70',
  HIGH: 'bg-orange-950/90 text-orange-300 border-orange-500/70',
  MODERATE: 'bg-amber-950/90 text-amber-300 border-amber-500/60',
  LOW: 'bg-emerald-950/80 text-emerald-300 border-emerald-600/50',
  UNKNOWN: 'bg-slate-900 text-slate-300 border-slate-700'
}

const WeatherConditionIcon = ({ condition, className = 'w-6 h-6' }) => {
  switch (condition) {
    case 'THUNDERSTORM':
      return <CloudLightning className={`${className} text-amber-400`} />
    case 'HEAVY_RAIN':
    case 'RAIN':
    case 'SHOWERS':
    case 'DRIZZLE':
    case 'FREEZING_RAIN':
      return <CloudRain className={`${className} text-cyan-400`} />
    case 'FOG':
      return <CloudFog className={`${className} text-slate-300`} />
    case 'CLOUDY':
    case 'PARTLY_CLOUDY':
      return <Cloud className={`${className} text-sky-300`} />
    default:
      return <Sun className={`${className} text-amber-300`} />
  }
}

export default function WeatherIntelligenceView() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialStation = (searchParams.get('station') || 'MAS').toUpperCase()
  const initialTrain = searchParams.get('train') || '22436'
  const initialTab = searchParams.get('tab') || 'station'

  const [activeTab, setActiveTab] = useState(initialTab) // 'station' | 'monitor' | 'route'

  // Station Forecast State
  const [stationCode, setStationCode] = useState(initialStation)
  const [stationInput, setStationInput] = useState(initialStation)
  const [stationWeather, setStationWeather] = useState(null)
  const [stationLoading, setStationLoading] = useState(true)
  const [stationError, setStationError] = useState(null)
  const [hourlyRange, setHourlyRange] = useState('24h') // '24h' | '72h'

  // Station-Wise Monitor State
  const [monitorData, setMonitorData] = useState(null)
  const [monitorLoading, setMonitorLoading] = useState(false)

  // Train-Route Weather State
  const [trainNumber, setTrainNumber] = useState(initialTrain)
  const [trainInput, setTrainInput] = useState(initialTrain)
  const [routeWeather, setRouteWeather] = useState(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [routeError, setRouteError] = useState(null)

  const fetchStationWeather = useCallback(async (code, forceRefresh = false) => {
    setStationLoading(true)
    setStationError(null)
    try {
      const res = await api.get(`/weather/station/${code}?force_refresh=${forceRefresh}`)
      setStationWeather(res.data)
    } catch (err) {
      console.error('Station weather fetch error:', err)
      setStationError(err.response?.data?.detail || `Failed to load Open-Meteo weather for station ${code}.`)
      setStationWeather(null)
    } finally {
      setStationLoading(false)
    }
  }, [])

  const fetchMonitorStations = useCallback(async (forceRefresh = false) => {
    setMonitorLoading(true)
    try {
      const res = await api.get(`/weather/stations/monitor?force_refresh=${forceRefresh}`)
      setMonitorData(res.data)
    } catch (err) {
      console.error('Corridor monitor error:', err)
    } finally {
      setMonitorLoading(false)
    }
  }, [])

  const fetchTrainRouteWeather = useCallback(async (tNum, forceRefresh = false) => {
    setRouteLoading(true)
    setRouteError(null)
    try {
      const res = await api.get(`/weather/train-route/${tNum}?force_refresh=${forceRefresh}`)
      setRouteWeather(res.data)
    } catch (err) {
      console.error('Route weather fetch error:', err)
      setRouteError(err.response?.data?.detail || `Failed to analyze weather for train #${tNum}.`)
    } finally {
      setRouteLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStationWeather(stationCode, false)
  }, [stationCode, fetchStationWeather])

  useEffect(() => {
    if (activeTab === 'monitor' && !monitorData) {
      fetchMonitorStations(false)
    }
    if (activeTab === 'route' && !routeWeather) {
      fetchTrainRouteWeather(trainNumber, false)
    }
  }, [activeTab, monitorData, routeWeather, trainNumber, fetchMonitorStations, fetchTrainRouteWeather])

  const selectStation = (code) => {
    const clean = code.trim().toUpperCase()
    if (!clean) return
    setStationCode(clean)
    setStationInput(clean)
    setActiveTab('station')
    setSearchParams({ station: clean, tab: 'station' })
  }

  const handleStationSubmit = (e) => {
    e.preventDefault()
    selectStation(stationInput)
  }

  const selectTrain = (num) => {
    const clean = num.trim()
    if (!clean) return
    setTrainNumber(clean)
    setTrainInput(clean)
    fetchTrainRouteWeather(clean, false)
  }

  const handleTrainSubmit = (e) => {
    e.preventDefault()
    selectTrain(trainInput)
  }

  const handleRefreshActive = () => {
    if (activeTab === 'station') fetchStationWeather(stationCode, true)
    else if (activeTab === 'monitor') fetchMonitorStations(true)
    else if (activeTab === 'route') fetchTrainRouteWeather(trainNumber, true)
  }

  const cur = stationWeather?.current
  const risk = stationWeather?.risk_assessment
  const hourlyData = hourlyRange === '72h'
    ? (stationWeather?.hourly_72h || [])
    : (stationWeather?.hourly_next_24h || [])

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-14">

      {/* Top Executive Weather Header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-sky-950/60 to-slate-900 border border-sky-800/50 p-5 md:p-6 rounded-2xl shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start space-x-3.5">
            <div className="bg-sky-500/20 p-3 rounded-2xl border border-sky-400/30 shadow-inner">
              <CloudRain className="w-7 h-7 text-sky-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
                  RailResQ Weather Intelligence Module
                </h1>
                <a
                  href="https://open-meteo.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] bg-sky-950/90 text-sky-300 border border-sky-500/40 px-2.5 py-0.5 rounded-full font-mono font-bold hover:bg-sky-900 transition inline-flex items-center space-x-1"
                >
                  <span>Weather data by Open-Meteo.com</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Station-wise meteorology &bull; Hourly &amp; 3-day forecasts &bull; Train-route weather &bull; Rule-based railway safety risk engine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switcher */}
            <div className="flex bg-slate-950 border border-slate-800 p-1 rounded-xl">
              {[
                { id: 'station', label: 'Station Forecast' },
                { id: 'monitor', label: 'Corridor Monitor' },
                { id: 'route', label: 'Train Route Weather' }
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    activeTab === t.id
                      ? 'bg-sky-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              onClick={handleRefreshActive}
              className="flex items-center space-x-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-bold text-slate-200 transition"
              title="Force live Open-Meteo API sync"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${(stationLoading || monitorLoading || routeLoading) ? 'animate-spin text-sky-400' : ''}`} />
              <span>Sync Live</span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================
          TAB 1: STATION WEATHER, HOURLY & 3-DAY FORECAST + RISK ENGINE
         ================================================================= */}
      {activeTab === 'station' && (
        <div className="space-y-6">
          {/* Station Search + Quick Pick Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <form onSubmit={handleStationSubmit} className="flex items-center space-x-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={stationInput}
                    onChange={(e) => setStationInput(e.target.value)}
                    placeholder="Station code (MAS, SBC, NDLS...)"
                    className="pl-8 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white w-56 font-mono uppercase focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition shadow"
                >
                  Get Weather
                </button>
              </form>

              {stationWeather?.location && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-mono">
                  <span className="flex items-center space-x-1 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                    <MapPin className="w-3.5 h-3.5 text-sky-400" />
                    <span>
                      {stationWeather.location.station_name} ({stationWeather.location.station_code}) &bull; Lat {stationWeather.location.latitude}, Lng {stationWeather.location.longitude}
                    </span>
                  </span>
                  <span className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                    stationWeather.cached
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                      : 'bg-sky-950/60 text-sky-300 border-sky-700/50'
                  }`}>
                    {stationWeather.cached ? 'CACHED (10m TTL)' : 'LIVE OPEN-METEO'}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center space-x-2 overflow-x-auto pb-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0">Stations:</span>
              {QUICK_STATIONS.map((s) => (
                <button
                  key={s.code}
                  onClick={() => selectStation(s.code)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold shrink-0 transition ${
                    stationCode === s.code
                      ? 'bg-sky-600 text-white shadow'
                      : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {s.code} - {s.name}
                </button>
              ))}
            </div>
          </div>

          {stationError && (
            <div className="p-4 bg-rose-950/80 border border-rose-700 rounded-2xl text-xs text-rose-200 flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{stationError}</span>
            </div>
          )}

          {stationLoading ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-16 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-sky-400 animate-spin mx-auto" />
              <p className="text-xs text-slate-300">Fetching Open-Meteo forecast for {stationCode}...</p>
            </div>
          ) : stationWeather && cur && risk ? (
            <>
              {/* Current Telemetry KPIs + Rule-Based Risk Panel */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

                {/* Left 7 Cols: 6 Required Weather Metrics */}
                <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center space-x-3">
                      <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                        <WeatherConditionIcon condition={cur.weather_condition} className="w-7 h-7" />
                      </div>
                      <div>
                        <h2 className="text-lg font-black text-white">
                          {stationWeather.location.station_name} ({stationWeather.location.station_code})
                        </h2>
                        <p className="text-xs text-sky-300 font-semibold">
                          Condition: {cur.weather_label} (WMO #{cur.weather_code}) &bull; Observed {cur.observed_at?.replace('T', ' ')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center space-x-1">
                        <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                        <span>Temperature</span>
                      </span>
                      <div className="text-2xl font-black text-white mt-1 font-mono">{cur.temperature_c ?? '--'}°C</div>
                      <span className="text-[11px] text-slate-400">Humidity: {cur.humidity_pct ?? '--'}%</span>
                    </div>

                    <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center space-x-1">
                        <Droplets className="w-3.5 h-3.5 text-sky-400" />
                        <span>Rain Probability</span>
                      </span>
                      <div className="text-2xl font-black text-sky-400 mt-1 font-mono">{cur.rain_probability_pct ?? '--'}%</div>
                      <span className="text-[11px] text-slate-400">Current hour chance</span>
                    </div>

                    <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center space-x-1">
                        <CloudRain className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Rainfall</span>
                      </span>
                      <div className="text-2xl font-black text-cyan-300 mt-1 font-mono">{cur.rainfall_mm ?? 0} mm</div>
                      <span className="text-[11px] text-slate-400">Precip: {cur.precipitation_mm ?? 0} mm</span>
                    </div>

                    <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center space-x-1">
                        <Wind className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Wind Speed</span>
                      </span>
                      <div className="text-2xl font-black text-emerald-400 mt-1 font-mono">{cur.wind_speed_kmh ?? '--'} <span className="text-xs font-normal">km/h</span></div>
                      <span className="text-[11px] text-slate-400">Gusts: {cur.wind_gusts_kmh ?? '--'} km/h</span>
                    </div>

                    <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center space-x-1">
                        <Eye className="w-3.5 h-3.5 text-purple-400" />
                        <span>Visibility</span>
                      </span>
                      <div className="text-2xl font-black text-purple-300 mt-1 font-mono">{cur.visibility_km ?? '--'} <span className="text-xs font-normal">km</span></div>
                      <span className="text-[11px] text-slate-400">{cur.visibility_m ?? '--'} meters</span>
                    </div>

                    <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center space-x-1">
                        <Cloud className="w-3.5 h-3.5 text-amber-300" />
                        <span>Condition</span>
                      </span>
                      <div className="text-sm font-black text-white mt-1.5 leading-snug">{cur.weather_label}</div>
                      <span className="text-[10px] text-slate-400 font-mono">Elev: {stationWeather.elevation_m ?? '--'}m</span>
                    </div>
                  </div>
                </div>

                {/* Right 5 Cols: Rule-Based Risk Assessment */}
                <div className={`lg:col-span-5 rounded-2xl border p-5 shadow-xl space-y-4 ${RISK_STYLES[risk.risk_level] || RISK_STYLES.LOW}`}>
                  <div className="flex justify-between items-start border-b border-white/10 pb-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider opacity-80 block">
                        Rule-Based Railway Risk Assessment
                      </span>
                      <div className="text-2xl font-black mt-0.5 flex items-center space-x-2">
                        <span>{risk.risk_level} RISK</span>
                        <span className="text-sm font-mono bg-black/40 px-2 py-0.5 rounded-lg border border-white/15">
                          Score {risk.risk_score}/100
                        </span>
                      </div>
                    </div>
                    <ShieldAlert className="w-6 h-6 shrink-0" />
                  </div>

                  <p className="text-xs leading-relaxed text-white/90">{risk.summary}</p>

                  {risk.triggered_rules?.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider opacity-80 block">
                        Triggered Safety Rules ({risk.triggered_rules.length}):
                      </span>
                      {risk.triggered_rules.map((rule, i) => (
                        <div key={i} className="bg-black/35 border border-white/10 p-2.5 rounded-xl text-xs space-y-0.5">
                          <div className="flex justify-between items-center font-mono text-[10px] font-bold">
                            <span>{rule.rule}</span>
                            <span>{rule.metric}</span>
                          </div>
                          <div className="text-[11px] text-white/80">{rule.detail}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1 pt-1 border-t border-white/10">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-80 block">
                      Operational &amp; Rescue Advisories:
                    </span>
                    <ul className="space-y-1 text-xs text-white/90 list-disc pl-4">
                      {risk.operational_advisories?.map((adv, idx) => (
                        <li key={idx}>{adv}</li>
                      ))}
                    </ul>
                    <div className="text-[11px] font-mono pt-1 text-white/80">
                      Ambulance Transit Buffer: <strong>+{risk.ambulance_delay_buffer_minutes} mins</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3-Day Forecast Section */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-white flex items-center space-x-2">
                    <Calendar className="w-4 h-4 text-sky-400" />
                    <span>3-Day Station Weather Outlook ({stationWeather.location.station_code})</span>
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">Open-Meteo 72h Forecast Aggregation</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {stationWeather.daily_forecast_3d?.map((day) => (
                    <div key={day.date} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <div>
                          <div className="font-bold text-sm text-white">{day.day_label}</div>
                          <div className="text-[10px] font-mono text-slate-500">{day.date}</div>
                        </div>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${RISK_STYLES[day.risk_level] || RISK_STYLES.LOW}`}>
                          {day.risk_level}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-500 block">Temp Range</span>
                          <strong className="font-mono text-amber-300">{day.temp_min_c}°C / {day.temp_max_c}°C</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Peak Rain Prob</span>
                          <strong className="font-mono text-sky-400">{day.max_rain_probability_pct}%</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Total Rainfall</span>
                          <strong className="font-mono text-cyan-300">{day.total_rainfall_mm} mm</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Max Wind / Min Vis</span>
                          <strong className="font-mono text-emerald-300">{day.max_wind_speed_kmh} km/h &bull; {day.min_visibility_km} km</strong>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hourly Forecast Chart + Scrollable Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center space-x-2">
                      <Clock className="w-4 h-4 text-cyan-400" />
                      <span>Hourly Forecast Timeline</span>
                    </h3>
                    <p className="text-xs text-slate-400">Temperature (°C), precipitation probability (%), rainfall, wind speed &amp; visibility.</p>
                  </div>

                  <div className="flex bg-slate-950 border border-slate-800 p-1 rounded-xl text-xs">
                    {[
                      { id: '24h', label: 'Next 24 Hours' },
                      { id: '72h', label: 'Full 3 Days (72h)' }
                    ].map((r) => (
                      <button
                        key={r.id}
                        onClick={() => setHourlyRange(r.id)}
                        className={`px-3 py-1 rounded-lg font-bold transition ${
                          hourlyRange === r.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recharts Hourly Chart */}
                <div className="h-64 w-full bg-slate-950/70 p-3 rounded-xl border border-slate-800">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={hourlyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="hour_label" stroke="#94a3b8" fontSize={10} />
                      <YAxis yAxisId="left" stroke="#f59e0b" fontSize={10} />
                      <YAxis yAxisId="right" orientation="right" stroke="#38bdf8" fontSize={10} domain={[0, 100]} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px', borderRadius: '10px' }}
                        labelStyle={{ color: '#fff', fontWeight: 'bold' }}
                      />
                      <Bar yAxisId="right" dataKey="rain_probability_pct" name="Rain Prob (%)" fill="#0284c7" opacity={0.55} radius={[4, 4, 0, 0]} />
                      <Area yAxisId="left" type="monotone" dataKey="temperature_c" name="Temp (°C)" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.18} strokeWidth={2.5} />
                      <Line yAxisId="left" type="monotone" dataKey="wind_speed_kmh" name="Wind (km/h)" stroke="#10b981" strokeWidth={2} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                {/* Compact Hourly Table */}
                <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-800 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-400 uppercase font-mono text-[10px] sticky top-0 border-b border-slate-800">
                      <tr>
                        <th className="p-2.5">Date &amp; Time</th>
                        <th className="p-2.5">Temp</th>
                        <th className="p-2.5">Rain Prob</th>
                        <th className="p-2.5">Rainfall</th>
                        <th className="p-2.5">Wind</th>
                        <th className="p-2.5">Visibility</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 bg-slate-950/40 font-mono">
                      {hourlyData.map((h, i) => (
                        <tr key={i} className="hover:bg-slate-800/40">
                          <td className="p-2.5 text-slate-200">{h.date} {h.hour_label}</td>
                          <td className="p-2.5 text-amber-300 font-bold">{h.temperature_c}°C</td>
                          <td className="p-2.5 text-sky-400 font-bold">{h.rain_probability_pct}%</td>
                          <td className="p-2.5 text-cyan-300">{h.rainfall_mm} mm</td>
                          <td className="p-2.5 text-emerald-300">{h.wind_speed_kmh} km/h</td>
                          <td className="p-2.5 text-purple-300">{h.visibility_km} km</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* =================================================================
          TAB 2: STATION-WISE CORRIDOR WEATHER MONITOR
         ================================================================= */}
      {activeTab === 'monitor' && (
        <div className="space-y-5">
          {monitorLoading ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-16 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-sky-400 animate-spin mx-auto" />
              <p className="text-xs text-slate-300">Scanning live Open-Meteo conditions across national railway hubs...</p>
            </div>
          ) : monitorData ? (
            <>
              {monitorData.alerts?.length > 0 && (
                <div className="bg-rose-950/30 border border-rose-500/40 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-rose-300 flex items-center space-x-2">
                      <ShieldAlert className="w-4 h-4 text-rose-400" />
                      <span>Active Corridor Weather Advisories ({monitorData.alerts.length})</span>
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {monitorData.alerts.map((al) => (
                      <div key={al.station_code} className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${RISK_STYLES[al.risk_level]}`}>
                        <div className="flex justify-between items-center font-bold">
                          <span>{al.headline}</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-black/40">{al.risk_level}</span>
                        </div>
                        <p className="text-[11px] opacity-90">{al.advisory || al.detail}</p>
                        <button
                          onClick={() => selectStation(al.station_code)}
                          className="text-[11px] underline font-bold pt-0.5"
                        >
                          Inspect {al.station_code} Hourly Forecast &rarr;
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {monitorData.stations?.map((st) => (
                  <div
                    key={st.station_code}
                    onClick={() => selectStation(st.station_code)}
                    className="bg-slate-900 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-4 cursor-pointer transition shadow-xl space-y-3"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] font-mono font-bold text-sky-400">{st.station_code}</span>
                        <h3 className="font-bold text-white text-sm">{st.station_name}</h3>
                      </div>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${RISK_STYLES[st.risk_level] || RISK_STYLES.LOW}`}>
                        {st.risk_level}
                      </span>
                    </div>

                    {st.success && st.current ? (
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                          <div className="flex items-center space-x-2">
                            <WeatherConditionIcon condition={st.current.weather_condition} className="w-5 h-5" />
                            <span className="text-slate-200 font-semibold">{st.current.weather_label}</span>
                          </div>
                          <span className="font-mono font-black text-base text-white">{st.current.temperature_c}°C</span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono text-slate-300">
                          <div className="bg-slate-950/60 px-2 py-1 rounded">Rain: {st.current.rain_probability_pct}% ({st.current.rainfall_mm}mm)</div>
                          <div className="bg-slate-950/60 px-2 py-1 rounded">Wind: {st.current.wind_speed_kmh} km/h</div>
                          <div className="bg-slate-950/60 px-2 py-1 rounded col-span-2">Visibility: {st.current.visibility_km} km</div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-rose-400">{st.error || 'Unavailable'}</div>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* =================================================================
          TAB 3: TRAIN-ROUTE WEATHER MONITORING
         ================================================================= */}
      {activeTab === 'route' && (
        <div className="space-y-5">
          {/* Train Selector Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <form onSubmit={handleTrainSubmit} className="flex items-center space-x-2">
                <div className="relative">
                  <Train className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={trainInput}
                    onChange={(e) => setTrainInput(e.target.value)}
                    placeholder="Train # (22436, 12393...)"
                    className="pl-8 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white w-52 font-mono focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition"
                >
                  Scan Train Route Weather
                </button>
              </form>

              {routeWeather && (
                <div className="flex items-center space-x-2 text-xs">
                  <span className="text-slate-400">Overall Route Risk:</span>
                  <span className={`px-2.5 py-1 rounded-lg font-black border text-[11px] ${RISK_STYLES[routeWeather.overall_route_risk] || RISK_STYLES.LOW}`}>
                    {routeWeather.overall_route_risk}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center space-x-2 overflow-x-auto pb-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0">Routes:</span>
              {QUICK_TRAINS.map((qt) => (
                <button
                  key={qt.num}
                  onClick={() => selectTrain(qt.num)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold shrink-0 transition ${
                    trainNumber === qt.num
                      ? 'bg-blue-600 text-white shadow'
                      : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {qt.label}
                </button>
              ))}
            </div>
          </div>

          {routeError && (
            <div className="p-4 bg-rose-950/80 border border-rose-700 rounded-2xl text-xs text-rose-200">{routeError}</div>
          )}

          {routeLoading ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-16 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-sky-400 animate-spin mx-auto" />
              <p className="text-xs text-slate-300">Analyzing Open-Meteo weather along route stops for Train #{trainNumber}...</p>
            </div>
          ) : routeWeather ? (
            <div className="space-y-4">
              {/* Train Summary & Hotspot Card */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-wrap justify-between items-center gap-4">
                <div>
                  <div className="text-xs font-mono text-blue-400 font-bold">#{routeWeather.train_number}</div>
                  <h2 className="text-lg font-black text-white">{routeWeather.train_name}</h2>
                  <p className="text-xs text-slate-400">{routeWeather.route_name}</p>
                </div>

                {routeWeather.hotspot && (
                  <div className={`px-4 py-3 rounded-xl border text-xs max-w-md ${RISK_STYLES[routeWeather.hotspot.risk_level]}`}>
                    <div className="font-bold">
                      Route Weather Hotspot: {routeWeather.hotspot.station_name} ({routeWeather.hotspot.station_code})
                    </div>
                    <div className="text-[11px] opacity-90 mt-0.5">{routeWeather.hotspot.summary}</div>
                  </div>
                )}
              </div>

              {/* Stop-by-Stop Weather Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {routeWeather.route_weather?.map((stop, idx) => (
                  <div key={`${stop.station_code}-${idx}`} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg">
                    <div className="flex justify-between items-start border-b border-slate-800 pb-2">
                      <div>
                        <span className="text-[10px] font-mono text-slate-400">
                          {stop.distance_km} km &bull; Arr {stop.sch_arr}
                        </span>
                        <h3 className="text-sm font-bold text-white">{stop.station_name} ({stop.station_code})</h3>
                      </div>
                      {stop.risk_assessment && (
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded border ${RISK_STYLES[stop.risk_assessment.risk_level]}`}>
                          {stop.risk_assessment.risk_level}
                        </span>
                      )}
                    </div>

                    {stop.success && stop.current ? (
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-1.5">
                            <WeatherConditionIcon condition={stop.current.weather_condition} className="w-5 h-5" />
                            <span className="text-slate-200 font-semibold">{stop.current.weather_label}</span>
                          </div>
                          <span className="font-mono font-black text-white">{stop.current.temperature_c}°C</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono text-slate-300 bg-slate-950 p-2 rounded-lg border border-slate-800">
                          <div>Rain: {stop.current.rain_probability_pct}%</div>
                          <div>Amt: {stop.current.rainfall_mm}mm</div>
                          <div>Wind: {stop.current.wind_speed_kmh}km/h</div>
                          <div>Vis: {stop.current.visibility_km}km</div>
                        </div>
                        <button
                          onClick={() => selectStation(stop.station_code)}
                          className="text-[11px] text-sky-400 hover:underline font-bold"
                        >
                          Full Station Forecast &rarr;
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs text-rose-400">{stop.error || 'Weather unavailable'}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Mandatory Open-Meteo Attribution Footer */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          Meteorological observations &amp; 72-hour railway forecasts &bull; <strong className="text-sky-300">Weather data by Open-Meteo.com</strong>
        </span>
        <Link to="/operator/dashboard" className="text-blue-400 hover:underline font-semibold flex items-center space-x-1">
          <span>Back to Control-Room Dashboard</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  )
}
