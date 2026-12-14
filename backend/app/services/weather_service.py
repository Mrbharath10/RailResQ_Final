import asyncio
import datetime
import logging
import time
from typing import Any, Dict, List, Optional, Tuple
import httpx
from sqlalchemy.orm import Session

from app.models.entities import Station
from app.providers.railway_provider import INDIAN_RAILWAY_STATION_COORDS, train_tracker
from app.providers.railradar_provider import EXTRA_STATION_COORDS

logger = logging.getLogger("railresq.weather")

OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
WEATHER_ATTRIBUTION = "Weather data by Open-Meteo.com"
CACHE_TTL_SECONDS = 600  # 10-minute coordinate cache

# Standard WMO Weather Interpretation Codes (Open-Meteo WMO table)
WMO_WEATHER_CODES: Dict[int, Dict[str, str]] = {
    0: {"label": "Clear Sky", "condition": "CLEAR", "severity_hint": "LOW"},
    1: {"label": "Mainly Clear", "condition": "PARTLY_CLOUDY", "severity_hint": "LOW"},
    2: {"label": "Partly Cloudy", "condition": "PARTLY_CLOUDY", "severity_hint": "LOW"},
    3: {"label": "Overcast", "condition": "CLOUDY", "severity_hint": "LOW"},
    45: {"label": "Fog", "condition": "FOG", "severity_hint": "HIGH"},
    48: {"label": "Depositing Rime Fog", "condition": "FOG", "severity_hint": "CRITICAL"},
    51: {"label": "Light Drizzle", "condition": "DRIZZLE", "severity_hint": "LOW"},
    53: {"label": "Moderate Drizzle", "condition": "DRIZZLE", "severity_hint": "MODERATE"},
    55: {"label": "Dense Drizzle", "condition": "DRIZZLE", "severity_hint": "MODERATE"},
    56: {"label": "Light Freezing Drizzle", "condition": "FREEZING_RAIN", "severity_hint": "HIGH"},
    57: {"label": "Dense Freezing Drizzle", "condition": "FREEZING_RAIN", "severity_hint": "HIGH"},
    61: {"label": "Slight Rain", "condition": "RAIN", "severity_hint": "LOW"},
    63: {"label": "Moderate Rain", "condition": "RAIN", "severity_hint": "MODERATE"},
    65: {"label": "Heavy Rain", "condition": "HEAVY_RAIN", "severity_hint": "HIGH"},
    66: {"label": "Light Freezing Rain", "condition": "FREEZING_RAIN", "severity_hint": "HIGH"},
    67: {"label": "Heavy Freezing Rain", "condition": "FREEZING_RAIN", "severity_hint": "CRITICAL"},
    71: {"label": "Slight Snowfall", "condition": "SNOW", "severity_hint": "MODERATE"},
    73: {"label": "Moderate Snowfall", "condition": "SNOW", "severity_hint": "HIGH"},
    75: {"label": "Heavy Snowfall", "condition": "SNOW", "severity_hint": "CRITICAL"},
    77: {"label": "Snow Grains", "condition": "SNOW", "severity_hint": "MODERATE"},
    80: {"label": "Slight Rain Showers", "condition": "SHOWERS", "severity_hint": "LOW"},
    81: {"label": "Moderate Rain Showers", "condition": "SHOWERS", "severity_hint": "MODERATE"},
    82: {"label": "Violent Rain Showers", "condition": "HEAVY_RAIN", "severity_hint": "CRITICAL"},
    85: {"label": "Slight Snow Showers", "condition": "SNOW", "severity_hint": "MODERATE"},
    86: {"label": "Heavy Snow Showers", "condition": "SNOW", "severity_hint": "CRITICAL"},
    95: {"label": "Thunderstorm", "condition": "THUNDERSTORM", "severity_hint": "CRITICAL"},
    96: {"label": "Thunderstorm with Slight Hail", "condition": "THUNDERSTORM", "severity_hint": "CRITICAL"},
    99: {"label": "Thunderstorm with Heavy Hail", "condition": "THUNDERSTORM", "severity_hint": "CRITICAL"},
}

DEFAULT_MONITORED_STATIONS = ["MAS", "SBC", "MDU", "CBE", "NDLS", "CNB", "HWH", "CSMT"]


def decode_wmo_code(code: Optional[int]) -> Dict[str, str]:
    if code is None:
        return {"code": -1, "label": "Unknown Condition", "condition": "UNKNOWN", "severity_hint": "LOW"}
    meta = WMO_WEATHER_CODES.get(int(code))
    if meta:
        return {"code": int(code), **meta}
    return {"code": int(code), "label": f"Weather Code {code}", "condition": "UNKNOWN", "severity_hint": "LOW"}


class WeatherIntelligenceService:
    """
    RailResQ Weather Intelligence Module powered by Open-Meteo Free Forecast API.
    Provides station-wise live telemetry, hourly & 3-day forecasts, train-route weather assessment,
    and deterministic railway operational risk rules with TTL caching & resilient error handling.
    """

    def __init__(self):
        # Cache keyed by "lat_round4,lng_round4" -> (fetched_ts, raw_open_meteo_json)
        self._cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}
        self.stats: Dict[str, Any] = {
            "provider": "Open-Meteo",
            "api_url": OPEN_METEO_FORECAST_URL,
            "attribution": WEATHER_ATTRIBUTION,
            "cache_ttl_seconds": CACHE_TTL_SECONDS,
            "live_requests": 0,
            "cache_hits": 0,
            "errors": 0,
            "last_synced_at": None,
            "last_error": None,
        }

    def resolve_station_coords(self, db: Session, station_code: str) -> Optional[Dict[str, Any]]:
        """Resolves railway station metadata & GPS coordinates from DB or national GIS directory."""
        code = station_code.upper().strip()

        db_stn = db.query(Station).filter(Station.station_code == code).first()
        if db_stn and db_stn.latitude is not None and db_stn.longitude is not None:
            return {
                "station_code": db_stn.station_code,
                "station_name": db_stn.station_name,
                "division": db_stn.division,
                "latitude": float(db_stn.latitude),
                "longitude": float(db_stn.longitude),
                "has_medical_facility": db_stn.has_medical_facility,
                "has_fire_support": db_stn.has_fire_support,
            }

        corridor_geo = INDIAN_RAILWAY_STATION_COORDS.get(code) or EXTRA_STATION_COORDS.get(code)
        if corridor_geo and corridor_geo.get("lat") is not None and corridor_geo.get("lng") is not None:
            return {
                "station_code": code,
                "station_name": corridor_geo["name"],
                "division": "Indian Railways National Corridor",
                "latitude": float(corridor_geo["lat"]),
                "longitude": float(corridor_geo["lng"]),
                "has_medical_facility": bool(corridor_geo.get("medical", True)),
                "has_fire_support": bool(corridor_geo.get("fire", True)),
            }

        return None

    async def fetch_open_meteo_raw(
        self,
        latitude: float,
        longitude: float,
        force_refresh: bool = False
    ) -> Tuple[Optional[Dict[str, Any]], bool, bool, Optional[str]]:
        """
        Fetches actual forecast JSON from Open-Meteo API for given coordinates.
        Returns (raw_data, from_cache, is_stale_cache, error_message).
        """
        cache_key = f"{round(float(latitude), 4)},{round(float(longitude), 4)}"
        now_ts = time.time()
        cached = self._cache.get(cache_key)

        if not force_refresh and cached and (now_ts - cached[0]) < CACHE_TTL_SECONDS:
            self.stats["cache_hits"] += 1
            return (cached[1], True, False, None)

        params = {
            "latitude": round(float(latitude), 4),
            "longitude": round(float(longitude), 4),
            "current": "temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,wind_gusts_10m,weather_code",
            "hourly": "temperature_2m,precipitation_probability,precipitation,wind_speed_10m,visibility",
            "forecast_days": 3,
            "timezone": "Asia/Kolkata",
        }

        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                res = await client.get(OPEN_METEO_FORECAST_URL, params=params)
                res.raise_for_status()
                raw = res.json()
                self._cache[cache_key] = (now_ts, raw)
                self.stats["live_requests"] += 1
                self.stats["last_synced_at"] = datetime.datetime.now().strftime("%H:%M:%S")
                self.stats["last_error"] = None
                return (raw, False, False, None)
        except httpx.TimeoutException:
            err_msg = "Open-Meteo API request timed out."
        except httpx.HTTPStatusError as e:
            err_msg = f"Open-Meteo API returned HTTP {e.response.status_code}."
        except Exception as e:
            err_msg = f"Open-Meteo API connection error: {str(e)}"

        self.stats["errors"] += 1
        self.stats["last_error"] = err_msg
        logger.warning("Open-Meteo fetch failed (%s, %s): %s", latitude, longitude, err_msg)

        if cached:
            return (cached[1], True, True, err_msg)
        return (None, False, False, err_msg)

    def _transform_open_meteo_payload(
        self,
        raw: Dict[str, Any],
        from_cache: bool,
        is_stale: bool,
        location_meta: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Transforms raw Open-Meteo response into structured current, hourly, 3-day, and risk assessment."""
        cur = raw.get("current") or {}
        hourly_raw = raw.get("hourly") or {}

        times: List[str] = hourly_raw.get("time") or []
        temps: List[Optional[float]] = hourly_raw.get("temperature_2m") or []
        probs: List[Optional[float]] = hourly_raw.get("precipitation_probability") or []
        precips: List[Optional[float]] = hourly_raw.get("precipitation") or []
        winds: List[Optional[float]] = hourly_raw.get("wind_speed_10m") or []
        visibilities: List[Optional[float]] = hourly_raw.get("visibility") or []

        hourly_series: List[Dict[str, Any]] = []
        for i, t_str in enumerate(times):
            vis_m = visibilities[i] if i < len(visibilities) and visibilities[i] is not None else None
            hourly_series.append({
                "time": t_str,
                "hour_label": t_str[11:16] if len(t_str) >= 16 else t_str,
                "date": t_str[:10],
                "temperature_c": temps[i] if i < len(temps) else None,
                "rain_probability_pct": probs[i] if i < len(probs) else None,
                "rainfall_mm": precips[i] if i < len(precips) else None,
                "wind_speed_kmh": winds[i] if i < len(winds) else None,
                "visibility_m": vis_m,
                "visibility_km": round(vis_m / 1000.0, 1) if vis_m is not None else None,
            })

        # Match current hour index in hourly array to pull current visibility & rain probability
        cur_time_str = str(cur.get("time") or "")
        cur_hour_prefix = cur_time_str[:13] + ":00" if len(cur_time_str) >= 13 else ""
        cur_idx = 0
        if cur_hour_prefix:
            for idx, h in enumerate(hourly_series):
                if h["time"] == cur_hour_prefix:
                    cur_idx = idx
                    break
        cur_hourly = hourly_series[cur_idx] if hourly_series else {}

        wmo_info = decode_wmo_code(cur.get("weather_code"))
        vis_m_cur = cur_hourly.get("visibility_m")
        rain_prob_cur = cur_hourly.get("rain_probability_pct")

        current_weather = {
            "observed_at": cur_time_str,
            "temperature_c": cur.get("temperature_2m"),
            "humidity_pct": cur.get("relative_humidity_2m"),
            "precipitation_mm": cur.get("precipitation"),
            "rainfall_mm": cur.get("rain") if cur.get("rain") is not None else cur.get("precipitation"),
            "rain_probability_pct": rain_prob_cur,
            "wind_speed_kmh": cur.get("wind_speed_10m"),
            "wind_gusts_kmh": cur.get("wind_gusts_10m"),
            "visibility_m": vis_m_cur,
            "visibility_km": round(vis_m_cur / 1000.0, 1) if vis_m_cur is not None else None,
            "weather_code": wmo_info["code"],
            "weather_label": wmo_info["label"],
            "weather_condition": wmo_info["condition"],
        }

        # Upcoming 24-hour slice from current index
        next_24h = hourly_series[cur_idx:cur_idx + 24]

        # Build 3-day daily summaries strictly aggregated from Open-Meteo's 72h hourly data
        by_day: Dict[str, List[Dict[str, Any]]] = {}
        for h in hourly_series:
            by_day.setdefault(h["date"], []).append(h)

        daily_forecast: List[Dict[str, Any]] = []
        for day_str, entries in list(by_day.items())[:3]:
            day_temps = [e["temperature_c"] for e in entries if e["temperature_c"] is not None]
            day_probs = [e["rain_probability_pct"] for e in entries if e["rain_probability_pct"] is not None]
            day_rains = [e["rainfall_mm"] for e in entries if e["rainfall_mm"] is not None]
            day_winds = [e["wind_speed_kmh"] for e in entries if e["wind_speed_kmh"] is not None]
            day_vis = [e["visibility_m"] for e in entries if e["visibility_m"] is not None]

            max_prob = max(day_probs) if day_probs else 0
            total_rain = round(sum(day_rains), 1) if day_rains else 0.0
            max_wind = max(day_winds) if day_winds else 0.0
            min_vis = min(day_vis) if day_vis else None

            day_risk = self.assess_day_summary_risk(
                total_rain_mm=total_rain,
                max_rain_prob_pct=max_prob,
                max_wind_kmh=max_wind,
                min_vis_m=min_vis,
                max_temp_c=max(day_temps) if day_temps else None,
            )

            try:
                day_name = datetime.date.fromisoformat(day_str).strftime("%a, %d %b")
            except Exception:
                day_name = day_str

            daily_forecast.append({
                "date": day_str,
                "day_label": day_name,
                "temp_min_c": min(day_temps) if day_temps else None,
                "temp_max_c": max(day_temps) if day_temps else None,
                "max_rain_probability_pct": max_prob,
                "total_rainfall_mm": total_rain,
                "max_wind_speed_kmh": max_wind,
                "min_visibility_km": round(min_vis / 1000.0, 1) if min_vis is not None else None,
                "risk_level": day_risk,
            })

        # Rule-based risk assessment on current + next 6h window
        next_6h = hourly_series[cur_idx:cur_idx + 6]
        risk_assessment = self.assess_weather_risk(current_weather, next_6h)

        return {
            "success": True,
            "provider": "Open-Meteo",
            "attribution": WEATHER_ATTRIBUTION,
            "cached": from_cache,
            "is_stale_cache": is_stale,
            "timezone": raw.get("timezone", "Asia/Kolkata"),
            "elevation_m": raw.get("elevation"),
            "location": location_meta,
            "current": current_weather,
            "risk_assessment": risk_assessment,
            "hourly_next_24h": next_24h,
            "hourly_72h": hourly_series,
            "daily_forecast_3d": daily_forecast,
        }

    def assess_day_summary_risk(
        self,
        total_rain_mm: float,
        max_rain_prob_pct: float,
        max_wind_kmh: float,
        min_vis_m: Optional[float],
        max_temp_c: Optional[float],
    ) -> str:
        if (min_vis_m is not None and min_vis_m < 300) or total_rain_mm >= 35 or max_wind_kmh >= 50:
            return "CRITICAL"
        if (min_vis_m is not None and min_vis_m < 1000) or total_rain_mm >= 12 or max_wind_kmh >= 35 or (max_temp_c is not None and max_temp_c >= 43):
            return "HIGH"
        if max_rain_prob_pct >= 60 or total_rain_mm >= 3 or max_wind_kmh >= 25 or (max_temp_c is not None and max_temp_c >= 39):
            return "MODERATE"
        return "LOW"

    def assess_weather_risk(
        self,
        current: Dict[str, Any],
        next_6h: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        Rule-based railway & rescue operational weather risk engine.
        Evaluates visibility (fog/signal sighting), rainfall (flooding/braking distance),
        wind/gusts (OHE catenary safety), WMO storms, and extreme track temperatures.
        """
        score = 5
        triggered_rules: List[Dict[str, str]] = []
        advisories: List[str] = []

        temp = current.get("temperature_c")
        rain = current.get("rainfall_mm") or 0.0
        rain_prob = current.get("rain_probability_pct") or 0.0
        wind = current.get("wind_speed_kmh") or 0.0
        gusts = current.get("wind_gusts_10m") if current.get("wind_gusts_10m") is not None else (current.get("wind_gusts_kmh") or 0.0)
        vis_m = current.get("visibility_m")
        wmo = int(current.get("weather_code") or 0)

        # Look ahead 6 hours for impending spikes
        peak_6h_rain_prob = max([h.get("rain_probability_pct") or 0 for h in next_6h] or [0])
        peak_6h_rain_mm = max([h.get("rainfall_mm") or 0 for h in next_6h] or [0])
        min_6h_vis = min([h["visibility_m"] for h in next_6h if h.get("visibility_m") is not None] or [vis_m if vis_m is not None else 10000])

        # Rule 1: Visibility & Fog Signal Sighting
        eff_vis = min(vis_m, min_6h_vis) if vis_m is not None else min_6h_vis
        if eff_vis is not None:
            if eff_vis < 200:
                score += 45
                triggered_rules.append({
                    "rule": "VISIBILITY_CRITICAL_FOG",
                    "severity": "CRITICAL",
                    "metric": f"{eff_vis}m visibility",
                    "detail": "Dense fog below 200m impairs signal sighting. Enforce Fog Safe Device & speed cap."
                })
                advisories.append("Cap train section speed to 45-60 km/h and pre-alert ambulances for low-visibility road transit.")
            elif eff_vis < 1000:
                score += 30
                triggered_rules.append({
                    "rule": "VISIBILITY_POOR_MIST",
                    "severity": "HIGH",
                    "metric": f"{eff_vis}m visibility",
                    "detail": "Visibility under 1 km along corridor; heightened level-crossing & platform caution."
                })
                advisories.append("Issue caution order at manned crossings and deploy high-visibility marshals on platform edges.")
            elif eff_vis < 2500:
                score += 12
                triggered_rules.append({
                    "rule": "VISIBILITY_MODERATE_HAZE",
                    "severity": "MODERATE",
                    "metric": f"{round(eff_vis / 1000.0, 1)} km visibility",
                    "detail": "Reduced visibility haze detected; monitor optical signal clarity."
                })

        # Rule 2: Rainfall & Flooding / Track Braking Distance
        if rain >= 10.0 or peak_6h_rain_mm >= 15.0:
            score += 40
            triggered_rules.append({
                "rule": "HEAVY_RAINFALL_FLOOD_RISK",
                "severity": "CRITICAL",
                "metric": f"{max(rain, peak_6h_rain_mm)} mm/hr",
                "detail": "Heavy rainfall risks low-lying yard waterlogging and extended emergency braking distances."
            })
            advisories.append("Verify covered stretcher staging bay and check road access to nearest Trauma Hospital.")
        elif rain >= 2.5 or peak_6h_rain_mm >= 4.0 or peak_6h_rain_prob >= 75:
            score += 22
            triggered_rules.append({
                "rule": "MODERATE_RAIN_WET_RAIL",
                "severity": "HIGH" if rain >= 4.0 else "MODERATE",
                "metric": f"{rain} mm current / {peak_6h_rain_prob}% prob",
                "detail": "Wet rail adhesion & slippery platform surfaces expected within 6 hours."
            })
            advisories.append("Stage anti-skid platform mats and waterproof trauma kits at handover ramp.")
        elif max(rain_prob, peak_6h_rain_prob) >= 45:
            score += 10
            triggered_rules.append({
                "rule": "SHOWER_PROBABILITY_WATCH",
                "severity": "MODERATE",
                "metric": f"{max(rain_prob, peak_6h_rain_prob)}% rain probability",
                "detail": "Elevated rain probability in upcoming hours."
            })

        # Rule 3: Wind & Gusts (25kV OHE Catenary & Debris Risk)
        if gusts >= 60.0 or wind >= 45.0:
            score += 40
            triggered_rules.append({
                "rule": "OHE_GALE_WIND_HAZARD",
                "severity": "CRITICAL",
                "metric": f"Wind {wind} km/h (Gusts {gusts} km/h)",
                "detail": "Strong gusts threaten 25kV overhead catenary wires and trackside tree falls."
            })
            advisories.append("Keep OHE tower wagon & cutting crew on standby; monitor pantograph trip telemetry.")
        elif gusts >= 38.0 or wind >= 28.0:
            score += 18
            triggered_rules.append({
                "rule": "STRONG_WIND_GUST_ADVISORY",
                "severity": "MODERATE",
                "metric": f"Wind {wind} km/h (Gusts {gusts} km/h)",
                "detail": "Brisk crosswinds & gusts above 38 km/h; secure temporary platform shelters."
            })
            advisories.append("Monitor wind gusts on open bridges and secure portable medical equipment.")

        # Rule 4: Severe Convective WMO Weather Codes (Thunderstorm / Hail / Squall)
        if wmo in (95, 96, 99, 67, 82):
            score += 45
            triggered_rules.append({
                "rule": "CONVECTIVE_STORM_ALERT",
                "severity": "CRITICAL",
                "metric": f"WMO {wmo} ({decode_wmo_code(wmo)['label']})",
                "detail": "Active thunderstorm/squall carries lightning and signalling surge risk."
            })
            advisories.append("Suspend non-essential trackside work and protect digital signalling relays.")
        elif wmo in (63, 65, 81, 55, 57):
            score += 15
            triggered_rules.append({
                "rule": "PRECIPITATION_CONDITION_ACTIVE",
                "severity": "MODERATE",
                "metric": decode_wmo_code(wmo)["label"],
                "detail": "Active precipitation condition reported by Open-Meteo."
            })

        # Rule 5: Thermal Track Expansion / Heatwave Rescue Load
        if temp is not None:
            if temp >= 43.0:
                score += 28
                triggered_rules.append({
                    "rule": "EXTREME_HEAT_BUCKLING_RISK",
                    "severity": "HIGH",
                    "metric": f"{temp}°C",
                    "detail": "Extreme ambient heat raises LWR rail buckling and passenger heatstroke risk."
                })
                advisories.append("Increase heatstroke medical ORS stock on trains and run afternoon rail stress patrols.")
            elif temp >= 38.0:
                score += 12
                triggered_rules.append({
                    "rule": "HIGH_HEAT_INDEX",
                    "severity": "MODERATE",
                    "metric": f"{temp}°C",
                    "detail": "High thermal load in non-AC coaches; hydration watch advised."
                })
            elif temp <= 4.0:
                score += 18
                triggered_rules.append({
                    "rule": "COLD_RAIL_FRACTURE_WATCH",
                    "severity": "MODERATE",
                    "metric": f"{temp}°C",
                    "detail": "Low temperatures elevate rail weld contraction risk; night patrolling advised."
                })

        capped_score = min(100, score)
        has_critical = any(r["severity"] == "CRITICAL" for r in triggered_rules)
        has_high = any(r["severity"] == "HIGH" for r in triggered_rules)

        if has_critical or capped_score >= 65:
            level = "CRITICAL"
            summary = "Critical railway weather hazard detected. Immediate speed & rescue precautions advised."
        elif has_high or capped_score >= 40:
            level = "HIGH"
            summary = "High weather risk along corridor. Operational caution & pre-arrival readiness required."
        elif len(triggered_rules) > 0 or capped_score >= 20:
            level = "MODERATE"
            summary = "Moderate weather advisory active. Standard monitoring & buffer adjustments recommended."
        else:
            level = "LOW"
            summary = "Clear operational weather conditions. Normal railway speed & ambulance transit times expected."
            if not advisories:
                advisories.append("Nominal meteorological conditions across station & approach sector.")

        return {
            "risk_level": level,
            "risk_score": capped_score,
            "summary": summary,
            "triggered_rules": triggered_rules,
            "operational_advisories": advisories,
            "ambulance_delay_buffer_minutes": 15 if level == "CRITICAL" else (8 if level == "HIGH" else (3 if level == "MODERATE" else 0)),
        }

    async def get_station_weather(
        self,
        db: Session,
        station_code: str,
        force_refresh: bool = False
    ) -> Dict[str, Any]:
        """Retrieves live Open-Meteo weather, hourly & 3-day forecast, and risk assessment for a railway station."""
        meta = self.resolve_station_coords(db, station_code)
        if not meta:
            return {
                "success": False,
                "error": f"Unknown railway station code '{station_code}'. No GIS coordinates found.",
                "attribution": WEATHER_ATTRIBUTION,
            }

        raw, from_cache, is_stale, err = await self.fetch_open_meteo_raw(
            meta["latitude"], meta["longitude"], force_refresh=force_refresh
        )
        if not raw:
            return {
                "success": False,
                "location": meta,
                "error": err or "Unable to fetch weather from Open-Meteo API.",
                "attribution": WEATHER_ATTRIBUTION,
            }

        result = self._transform_open_meteo_payload(raw, from_cache, is_stale, meta)
        if err and is_stale:
            result["warning"] = f"Displaying cached Open-Meteo data because live refresh failed: {err}"
        return result

    async def get_coordinates_weather(
        self,
        latitude: float,
        longitude: float,
        location_name: str = "Custom Corridor Point",
        force_refresh: bool = False
    ) -> Dict[str, Any]:
        meta = {
            "station_code": "GPS",
            "station_name": location_name,
            "division": "Coordinate Query",
            "latitude": float(latitude),
            "longitude": float(longitude),
        }
        raw, from_cache, is_stale, err = await self.fetch_open_meteo_raw(
            latitude, longitude, force_refresh=force_refresh
        )
        if not raw:
            return {
                "success": False,
                "location": meta,
                "error": err or "Unable to fetch weather from Open-Meteo API.",
                "attribution": WEATHER_ATTRIBUTION,
            }
        return self._transform_open_meteo_payload(raw, from_cache, is_stale, meta)

    async def get_stations_monitor(
        self,
        db: Session,
        station_codes: Optional[List[str]] = None,
        force_refresh: bool = False
    ) -> Dict[str, Any]:
        """Station-wise weather monitoring across multiple railway junctions concurrently."""
        codes = [c.strip().upper() for c in (station_codes or DEFAULT_MONITORED_STATIONS) if c.strip()]
        tasks = [self.get_station_weather(db, code, force_refresh=force_refresh) for code in codes]
        results = await asyncio.gather(*tasks)

        station_cards = []
        alerts = []
        severity_rank = {"CRITICAL": 3, "HIGH": 2, "MODERATE": 1, "LOW": 0}

        for r in results:
            if not r.get("success"):
                station_cards.append(r)
                continue

            cur = r["current"]
            risk = r["risk_assessment"]
            loc = r["location"]
            summary_card = {
                "success": True,
                "station_code": loc["station_code"],
                "station_name": loc["station_name"],
                "latitude": loc["latitude"],
                "longitude": loc["longitude"],
                "cached": r.get("cached", False),
                "current": cur,
                "risk_level": risk["risk_level"],
                "risk_score": risk["risk_score"],
                "risk_summary": risk["summary"],
                "triggered_rules": risk["triggered_rules"],
                "operational_advisories": risk["operational_advisories"],
                "next_3d_preview": r.get("daily_forecast_3d", []),
            }
            station_cards.append(summary_card)

            if risk["risk_level"] in ("MODERATE", "HIGH", "CRITICAL"):
                alerts.append({
                    "station_code": loc["station_code"],
                    "station_name": loc["station_name"],
                    "risk_level": risk["risk_level"],
                    "risk_score": risk["risk_score"],
                    "headline": f"{loc['station_name']} ({loc['station_code']}): {cur['weather_label']} ({cur['temperature_c']}°C)",
                    "detail": risk["summary"],
                    "metrics": {
                        "temperature_c": cur["temperature_c"],
                        "rain_probability_pct": cur["rain_probability_pct"],
                        "rainfall_mm": cur["rainfall_mm"],
                        "wind_speed_kmh": cur["wind_speed_kmh"],
                        "visibility_km": cur["visibility_km"],
                    },
                    "triggered_rules": risk["triggered_rules"],
                    "advisory": risk["operational_advisories"][0] if risk["operational_advisories"] else "",
                })

        alerts.sort(key=lambda a: (severity_rank.get(a["risk_level"], 0), a["risk_score"]), reverse=True)

        return {
            "success": True,
            "provider": "Open-Meteo",
            "attribution": WEATHER_ATTRIBUTION,
            "monitored_count": len(station_cards),
            "alerts_count": len(alerts),
            "alerts": alerts,
            "stations": station_cards,
            "stats": dict(self.stats),
        }

    async def get_train_route_weather(
        self,
        db: Session,
        train_number: str,
        force_refresh: bool = False
    ) -> Dict[str, Any]:
        """Evaluates real Open-Meteo weather & operational risk across stations on a train's active route."""
        train_number = str(train_number).strip()
        # Use existing RailResQ/RailRadar route status without unnecessary duplicate external traffic
        status = train_tracker.get_train_status(train_number, force_mode="LIVE", allow_external_live=True)
        schedule = status.get("schedule") or []

        # Cap to max 8 stops evenly sampled along the route for responsive latency
        if len(schedule) > 8:
            indices = [int(i * (len(schedule) - 1) / 7) for i in range(8)]
            sampled_stops = [schedule[idx] for idx in dict.fromkeys(indices)]
        else:
            sampled_stops = schedule

        async def _fetch_stop(stop: Dict[str, Any]) -> Dict[str, Any]:
            lat = stop.get("latitude")
            lng = stop.get("longitude")
            if lat is None or lng is None:
                resolved = self.resolve_station_coords(db, stop.get("station_code", ""))
                if resolved:
                    lat, lng = resolved["latitude"], resolved["longitude"]

            if lat is None or lng is None:
                return {
                    "station_code": stop.get("station_code"),
                    "station_name": stop.get("station_name"),
                    "success": False,
                    "error": "Missing coordinates",
                }

            raw, from_cache, is_stale, err = await self.fetch_open_meteo_raw(lat, lng, force_refresh=force_refresh)
            if not raw:
                return {
                    "station_code": stop.get("station_code"),
                    "station_name": stop.get("station_name"),
                    "success": False,
                    "error": err,
                }

            meta = {
                "station_code": stop.get("station_code"),
                "station_name": stop.get("station_name"),
                "latitude": lat,
                "longitude": lng,
            }
            transformed = self._transform_open_meteo_payload(raw, from_cache, is_stale, meta)
            return {
                "success": True,
                "sequence": stop.get("sequence"),
                "station_code": stop.get("station_code"),
                "station_name": stop.get("station_name"),
                "status_on_route": stop.get("status"),
                "sch_arr": stop.get("sch_arr"),
                "distance_km": stop.get("distance_km"),
                "latitude": lat,
                "longitude": lng,
                "current": transformed["current"],
                "risk_assessment": transformed["risk_assessment"],
                "daily_forecast_3d": transformed["daily_forecast_3d"],
            }

        stop_weathers = await asyncio.gather(*[_fetch_stop(s) for s in sampled_stops])

        severity_rank = {"CRITICAL": 3, "HIGH": 2, "MODERATE": 1, "LOW": 0}
        valid_stops = [s for s in stop_weathers if s.get("success")]

        if valid_stops:
            highest_stop = max(
                valid_stops,
                key=lambda s: (severity_rank.get(s["risk_assessment"]["risk_level"], 0), s["risk_assessment"]["risk_score"])
            )
            overall_level = highest_stop["risk_assessment"]["risk_level"]
            hotspot = {
                "station_code": highest_stop["station_code"],
                "station_name": highest_stop["station_name"],
                "risk_level": overall_level,
                "risk_score": highest_stop["risk_assessment"]["risk_score"],
                "summary": highest_stop["risk_assessment"]["summary"],
                "weather_label": highest_stop["current"]["weather_label"],
            }
        else:
            overall_level = "UNKNOWN"
            hotspot = None

        return {
            "success": True,
            "provider": "Open-Meteo",
            "attribution": WEATHER_ATTRIBUTION,
            "train_number": status.get("train_number", train_number),
            "train_name": status.get("train_name", f"Train #{train_number}"),
            "route_name": status.get("route_name", ""),
            "current_station": status.get("current_station"),
            "next_station": status.get("next_station"),
            "overall_route_risk": overall_level,
            "hotspot": hotspot,
            "stops_analyzed": len(stop_weathers),
            "route_weather": stop_weathers,
        }


weather_service = WeatherIntelligenceService()
