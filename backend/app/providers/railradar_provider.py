import os
import time
import logging
import datetime
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple
import httpx

from app.core.config import settings

logger = logging.getLogger("railresq.railradar")

RAILRADAR_API_KEY = os.getenv("RAILRADAR_API_KEY", settings.RAILRADAR_API_KEY)
RAILRADAR_BASE_URL = os.getenv("RAILRADAR_BASE_URL", settings.RAILRADAR_BASE_URL)

# Extended coordinate dictionary for common intermediate junctions
EXTRA_STATION_COORDS: Dict[str, Dict[str, Any]] = {
    "ETW": {"name": "Etawah Jn", "lat": 26.7856, "lng": 79.0215, "medical": True, "fire": True},
    "PHD": {"name": "Phaphund", "lat": 26.6050, "lng": 79.4650, "medical": False, "fire": False},
    "TBM": {"name": "Tambaram", "lat": 12.9249, "lng": 80.1167, "medical": False, "fire": True},
    "MDU": {"name": "Madurai Jn", "lat": 9.9195, "lng": 78.1103, "medical": True, "fire": True},
    "CBE": {"name": "Coimbatore Jn", "lat": 10.9972, "lng": 76.9668, "medical": True, "fire": True},
    "TPJ": {"name": "Tiruchchirappalli", "lat": 10.7932, "lng": 78.6852, "medical": True, "fire": True},
    "SA": {"name": "Salem Jn", "lat": 11.6708, "lng": 78.1157, "medical": True, "fire": True},
    "ED": {"name": "Erode Jn", "lat": 11.3282, "lng": 77.7267, "medical": True, "fire": True},
    "KTE": {"name": "Katni", "lat": 23.8343, "lng": 80.3894, "medical": True, "fire": True},
    "STA": {"name": "Satna", "lat": 24.5732, "lng": 80.8322, "medical": True, "fire": True},
    "MTJ": {"name": "Mathura Jn", "lat": 27.4793, "lng": 77.6746, "medical": True, "fire": True},
    "BINA": {"name": "Bina Jn", "lat": 24.1830, "lng": 78.2030, "medical": True, "fire": False},
    "JHS": {"name": "Virangana Lakshmibai Jhansi", "lat": 25.4484, "lng": 78.5685, "medical": True, "fire": True},
    "MMB": {"name": "Mahbubnagar", "lat": 16.7488, "lng": 77.9850, "medical": True, "fire": False},
    "KRJ": {"name": "Khurja Jn", "lat": 28.2500, "lng": 77.8500, "medical": False, "fire": True},
    "FTP": {"name": "Fatehpur", "lat": 25.9265, "lng": 80.8130, "medical": True, "fire": False},
    "MGS": {"name": "Pt. DD Upadhyaya Jn", "lat": 25.2818, "lng": 83.1189, "medical": True, "fire": True},
    "GAYA": {"name": "Gaya Jn", "lat": 24.8054, "lng": 85.0020, "medical": True, "fire": True},
    "MKA": {"name": "Mokama", "lat": 25.3944, "lng": 85.9189, "medical": False, "fire": True},
}

# Standard Indian Railways Rake Composition Blueprints by Train Class (Fallback)
RAKE_COMPOSITION_BLUEPRINTS = {
    "RAJDHANI": [
        {"position": 1, "code": "ENG", "type": "Locomotive", "class": "WAP-7 (Electric 6000 HP)", "berths": 0, "color": "bg-slate-700"},
        {"position": 2, "code": "EOG", "type": "End-on-Generation", "class": "Luggage & Generator Car", "berths": 0, "color": "bg-slate-800"},
        {"position": 3, "code": "B1", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 4, "code": "B2", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 5, "code": "B3", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 6, "code": "B4", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 7, "code": "B5", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 8, "code": "B6", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 9, "code": "PC", "type": "Pantry Car", "class": "Hot Catering & Medical First Aid", "berths": 0, "color": "bg-amber-800"},
        {"position": 10, "code": "B7", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 11, "code": "B8", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 12, "code": "A1", "type": "AC 2-Tier", "class": "2A (Premium Sleeper)", "berths": 54, "color": "bg-indigo-900"},
        {"position": 13, "code": "A2", "type": "AC 2-Tier", "class": "2A (Premium Sleeper)", "berths": 54, "color": "bg-indigo-900"},
        {"position": 14, "code": "A3", "type": "AC 2-Tier", "class": "2A (Premium Sleeper)", "berths": 54, "color": "bg-indigo-900"},
        {"position": 15, "code": "A4", "type": "AC 2-Tier", "class": "2A (Premium Sleeper)", "berths": 54, "color": "bg-indigo-900"},
        {"position": 16, "code": "H1", "type": "First Class AC", "class": "1A (Coupe & Cabins)", "berths": 24, "color": "bg-purple-900"},
        {"position": 17, "code": "EOG", "type": "End-on-Generation", "class": "Luggage & Guard Van", "berths": 0, "color": "bg-slate-800"}
    ],
    "VANDE_BHARAT": [
        {"position": 1, "code": "C1", "type": "AC Chair Car", "class": "AC Chair Car (CC)", "berths": 44, "color": "bg-cyan-900"},
        {"position": 2, "code": "C2", "type": "AC Chair Car", "class": "AC Chair Car (CC)", "berths": 78, "color": "bg-cyan-900"},
        {"position": 3, "code": "C3", "type": "AC Chair Car", "class": "AC Chair Car (CC)", "berths": 78, "color": "bg-cyan-900"},
        {"position": 4, "code": "C4", "type": "AC Chair Car", "class": "AC Chair Car (CC)", "berths": 78, "color": "bg-cyan-900"},
        {"position": 5, "code": "E1", "type": "Executive Class", "class": "Executive Chair Car (EC)", "berths": 52, "color": "bg-amber-900"},
        {"position": 6, "code": "E2", "type": "Executive Class", "class": "Executive Chair Car (EC)", "berths": 52, "color": "bg-amber-900"},
        {"position": 7, "code": "C5", "type": "AC Chair Car", "class": "AC Chair Car (CC)", "berths": 78, "color": "bg-cyan-900"},
        {"position": 8, "code": "C6", "type": "AC Chair Car", "class": "AC Chair Car (CC)", "berths": 44, "color": "bg-cyan-900"}
    ],
    "SUPERFAST": [
        {"position": 1, "code": "ENG", "type": "Locomotive", "class": "WAP-7 / WDP-4D", "berths": 0, "color": "bg-slate-700"},
        {"position": 2, "code": "SLR", "type": "Seating-cum-Luggage", "class": "Disabled Berth & Guard Van", "berths": 30, "color": "bg-slate-800"},
        {"position": 3, "code": "GS1", "type": "General Second", "class": "Unreserved Seating", "berths": 100, "color": "bg-amber-950"},
        {"position": 4, "code": "GS2", "type": "General Second", "class": "Unreserved Seating", "berths": 100, "color": "bg-amber-950"},
        {"position": 5, "code": "S1", "type": "Sleeper Class", "class": "SL (Non-AC Sleeper)", "berths": 72, "color": "bg-emerald-950"},
        {"position": 6, "code": "S2", "type": "Sleeper Class", "class": "SL (Non-AC Sleeper)", "berths": 72, "color": "bg-emerald-950"},
        {"position": 7, "code": "S3", "type": "Sleeper Class", "class": "SL (Non-AC Sleeper)", "berths": 72, "color": "bg-emerald-950"},
        {"position": 8, "code": "S4", "type": "Sleeper Class", "class": "SL (Non-AC Sleeper)", "berths": 72, "color": "bg-emerald-950"},
        {"position": 9, "code": "S5", "type": "Sleeper Class", "class": "SL (Non-AC Sleeper)", "berths": 72, "color": "bg-emerald-950"},
        {"position": 10, "code": "S6", "type": "Sleeper Class", "class": "SL (Non-AC Sleeper)", "berths": 72, "color": "bg-emerald-950"},
        {"position": 11, "code": "PC", "type": "Pantry Car", "class": "Pantry & First Aid", "berths": 0, "color": "bg-amber-800"},
        {"position": 12, "code": "B1", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 13, "code": "B2", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 14, "code": "B3", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 15, "code": "B4", "type": "AC 3-Tier", "class": "3A (Economy AC)", "berths": 72, "color": "bg-blue-900"},
        {"position": 16, "code": "A1", "type": "AC 2-Tier", "class": "2A (Premium Sleeper)", "berths": 54, "color": "bg-indigo-900"},
        {"position": 17, "code": "A2", "type": "AC 2-Tier", "class": "2A (Premium Sleeper)", "berths": 54, "color": "bg-indigo-900"},
        {"position": 18, "code": "H1", "type": "First Class AC", "class": "1A (Executive Cabins)", "berths": 24, "color": "bg-purple-900"},
        {"position": 19, "code": "GS3", "type": "General Second", "class": "Unreserved Seating", "berths": 100, "color": "bg-amber-950"},
        {"position": 20, "code": "SLR", "type": "Seating-cum-Luggage", "class": "Luggage & Brake Van", "berths": 30, "color": "bg-slate-800"}
    ]
}


def _classify_coach_code(code: str) -> Tuple[str, str, int, str]:
    """Maps Indian Railways coach code to (type, class_name, berths, color)."""
    c = code.upper().strip()
    if c in ("ENG", "LOCO"):
        return ("Locomotive", "WAP-7 / WDP-4D Electric Loco", 0, "bg-slate-700")
    if c in ("LPR", "EOG", "SLRD", "SLR", "DL1", "DL2"):
        return ("Power / Guard Van", "End-on-Generation & Divyang Berth", 20 if "SLR" in c else 0, "bg-slate-800")
    if c == "VP":
        return ("VPH Parcel", "High-Capacity Parcel Van", 0, "bg-stone-800")
    if c == "PC":
        return ("Pantry Car", "Hot Catering & Onboard First-Aid Station", 0, "bg-amber-800")
    if c.startswith("GEN") or c.startswith("GS") or c.startswith("UR"):
        return ("General Unreserved", "Second Class Unreserved (II)", 100, "bg-amber-950")
    if c.startswith("H"):
        return ("First Class AC", "1A (Executive Private Cabins)", 24, "bg-purple-900")
    if c.startswith("A"):
        return ("AC 2-Tier", "2A (Premium Sleeper)", 52, "bg-indigo-900")
    if c.startswith("BE") or c.startswith("M"):
        return ("AC 3-Tier Economy", "3E (High-Density Economy AC)", 80, "bg-sky-900")
    if c.startswith("B"):
        return ("AC 3-Tier", "3A (Standard AC Sleeper)", 72, "bg-blue-900")
    if c.startswith("E"):
        return ("Executive Chair Car", "EC (Vande Bharat Executive Class)", 52, "bg-amber-900")
    if c.startswith("C"):
        return ("AC Chair Car", "CC (Vande Bharat / Shatabdi Chair)", 78, "bg-cyan-900")
    if c.startswith("D"):
        return ("Second Sitting", "2S (Reserved Chair Car)", 108, "bg-teal-950")
    if c.startswith("S"):
        return ("Sleeper Class", "SL (Non-AC Sleeper)", 72, "bg-emerald-950")
    return ("Passenger Coach", f"Coach {c}", 72, "bg-slate-800")


def _format_iso_time(val: Optional[str]) -> str:
    """Converts ISO timestamp like '2026-12-01T08:53:00+05:30' or '08:19' to 'HH:MM'."""
    if not val:
        return "--:--"
    s = str(val).strip()
    if "T" in s:
        try:
            time_part = s.split("T")[1]
            return time_part[:5]
        except Exception:
            return s
    return s[:5]


class RailRadarProvider:
    """
    RailRadar Official Indian Railways Developer API v1 Integration.
    Docs: https://api.railradar.in/v1
    Capabilities:
      1. Live train running status      -> GET /v1/trains/{number}/live
      2. Train route and schedules      -> GET /v1/trains/{number}?haltsOnly=true
      3. Station information & board    -> GET /v1/stations/{code}/live?hoursAhead=4
      4. GPS-based tracking estimates   -> Distance/segment interpolation + bearing estimation
    Includes smart TTL caching & rate-limit header tracking to preserve sandbox quota.
    """

    LIVE_TTL_SECONDS = 60
    SCHEDULE_TTL_SECONDS = 900
    STATION_TTL_SECONDS = 90

    def __init__(self):
        self.api_key = RAILRADAR_API_KEY
        self.base_url = RAILRADAR_BASE_URL.rstrip("/")
        self._live_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}
        self._schedule_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}
        self._station_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}

        self.quota_info: Dict[str, Any] = {
            "limit_min": 10,
            "remaining_min": None,
            "limit_month": 1000,
            "remaining_month": None,
            "live_api_calls": 0,
            "cache_hits": 0,
            "last_synced_at": None,
            "last_error": None,
            "last_http_status": None,
        }

    def set_api_key(self, api_key: str):
        self.api_key = api_key.strip()
        self._live_cache.clear()
        self._schedule_cache.clear()
        self._station_cache.clear()
        self.quota_info["last_error"] = None
        try:
            env_path = Path(__file__).resolve().parent.parent.parent / ".env"
            if env_path.exists():
                lines = env_path.read_text(encoding="utf-8").splitlines()
                updated = False
                new_lines = []
                for line in lines:
                    if line.startswith("RAILRADAR_API_KEY="):
                        new_lines.append(f'RAILRADAR_API_KEY="{self.api_key}"')
                        updated = True
                    else:
                        new_lines.append(line)
                if not updated:
                    new_lines.append(f'RAILRADAR_API_KEY="{self.api_key}"')
                env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
        except Exception as e:
            logger.warning("Could not persist RAILRADAR_API_KEY to .env: %s", e)

    def get_status_info(self) -> Dict[str, Any]:
        has_key = bool(self.api_key and len(self.api_key) > 5)
        masked = f"{self.api_key[:7]}...{self.api_key[-4:]}" if has_key else "NOT_CONFIGURED"
        return {
            "configured": has_key,
            "masked_key": masked,
            "base_url": self.base_url,
            "provider": "RailRadar API v1 (Indian Railways Developer Feed)",
            "sandbox_cache_ttl_seconds": {
                "live_status": self.LIVE_TTL_SECONDS,
                "train_schedule": self.SCHEDULE_TTL_SECONDS,
                "station_board": self.STATION_TTL_SECONDS,
            },
            "quota": dict(self.quota_info),
            "supported_features": [
                "Live train running status",
                "Train route and schedules",
                "Station information",
                "GPS-based tracking estimates",
            ],
        }

    def _get_headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "X-Api-Key": self.api_key,
            "Accept": "application/json",
        }

    def _record_headers(self, res: httpx.Response):
        h = res.headers
        self.quota_info["last_http_status"] = res.status_code
        self.quota_info["last_synced_at"] = datetime.datetime.now().strftime("%H:%M:%S")
        self.quota_info["live_api_calls"] += 1

        def _parse_int(val: Optional[str]) -> Optional[int]:
            try:
                return int(val) if val is not None else None
            except Exception:
                return None

        if h.get("x-ratelimit-limit-min"):
            self.quota_info["limit_min"] = _parse_int(h.get("x-ratelimit-limit-min"))
        if h.get("x-ratelimit-remaining-min"):
            self.quota_info["remaining_min"] = _parse_int(h.get("x-ratelimit-remaining-min"))
        if h.get("x-ratelimit-limit-month"):
            self.quota_info["limit_month"] = _parse_int(h.get("x-ratelimit-limit-month"))
        if h.get("x-ratelimit-remaining-month"):
            self.quota_info["remaining_month"] = _parse_int(h.get("x-ratelimit-remaining-month"))

    def get_train_live(self, train_number: str, force_refresh: bool = False) -> Optional[Dict[str, Any]]:
        """Calls RailRadar GET /v1/trains/{number}/live with TTL cache."""
        train_number = str(train_number).strip()
        if not self.api_key:
            return None

        now_ts = time.time()
        cached = self._live_cache.get(train_number)
        if not force_refresh and cached and (now_ts - cached[0]) < self.LIVE_TTL_SECONDS:
            self.quota_info["cache_hits"] += 1
            return cached[1]

        url = f"{self.base_url}/trains/{train_number}/live"
        try:
            with httpx.Client(timeout=7.0) as client:
                res = client.get(url, headers=self._get_headers())
                self._record_headers(res)
                if res.status_code == 200:
                    raw = res.json()
                    data = raw.get("data", raw)
                    self.quota_info["last_error"] = None
                    self._live_cache[train_number] = (now_ts, data)
                    logger.info("RailRadar live status fetched for train %s", train_number)
                    return data
                else:
                    self.quota_info["last_error"] = f"HTTP {res.status_code}: {res.text[:160]}"
                    logger.warning("RailRadar /live HTTP %s for %s: %s", res.status_code, train_number, res.text[:160])
        except Exception as e:
            self.quota_info["last_error"] = str(e)
            logger.warning("RailRadar live API error for train %s: %s", train_number, e)
        return cached[1] if cached else None

    def get_train_schedule(self, train_number: str, halts_only: bool = True, force_refresh: bool = False) -> Optional[Dict[str, Any]]:
        """Calls RailRadar GET /v1/trains/{number}?haltsOnly=true with long TTL cache."""
        train_number = str(train_number).strip()
        if not self.api_key:
            return None

        cache_key = f"{train_number}:{halts_only}"
        now_ts = time.time()
        cached = self._schedule_cache.get(cache_key)
        if not force_refresh and cached and (now_ts - cached[0]) < self.SCHEDULE_TTL_SECONDS:
            self.quota_info["cache_hits"] += 1
            return cached[1]

        url = f"{self.base_url}/trains/{train_number}?haltsOnly={'true' if halts_only else 'false'}"
        try:
            with httpx.Client(timeout=7.0) as client:
                res = client.get(url, headers=self._get_headers())
                self._record_headers(res)
                if res.status_code == 200:
                    raw = res.json()
                    data = raw.get("data", raw)
                    self.quota_info["last_error"] = None
                    self._schedule_cache[cache_key] = (now_ts, data)
                    logger.info("RailRadar schedule fetched for train %s", train_number)
                    return data
                else:
                    self.quota_info["last_error"] = f"HTTP {res.status_code}: {res.text[:160]}"
        except Exception as e:
            self.quota_info["last_error"] = str(e)
            logger.warning("RailRadar schedule API error for train %s: %s", train_number, e)
        return cached[1] if cached else None

    def get_train_live_normalized(
        self,
        train_number: str,
        station_coords_map: Dict[str, Dict[str, Any]],
        force_refresh: bool = False,
        active_emergency_id: Optional[int] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Combines RailRadar /trains/{num}/live + cached /trains/{num}?haltsOnly=true
        to produce standardized RailResQ telemetry with GPS-based tracking estimates,
        full route schedules, station information, and coach composition.
        """
        train_number = str(train_number).strip()
        live_data = self.get_train_live(train_number, force_refresh=force_refresh)
        if not live_data or not isinstance(live_data, dict):
            return None

        # Fetch schedule once (cached for 15 mins) to obtain accurate lat/lng of every halt
        sched_data = self.get_train_schedule(train_number, halts_only=True, force_refresh=False)

        train_meta = live_data.get("train") or (sched_data.get("train") if sched_data else {}) or {}
        train_name = live_data.get("trainName") or train_meta.get("name") or f"Express #{train_number}"
        train_type = train_meta.get("type") or "Express"
        category = train_meta.get("category") or "Express"
        source_meta = train_meta.get("source") or {}
        dest_meta = train_meta.get("destination") or {}
        total_dist = float(train_meta.get("distance") or 1.0)
        avg_speed = float(train_meta.get("avgSpeed") or 85.0)
        max_speed = float(train_meta.get("maxSpeed") or 130.0)
        coach_pos_str = train_meta.get("coachPosition") or ""

        # Build halt coordinate lookup from sched_data + station_coords_map + EXTRA_STATION_COORDS
        coord_lookup: Dict[str, Tuple[float, float]] = {}
        sched_halt_meta: Dict[str, Dict[str, Any]] = {}
        if source_meta.get("code") and source_meta.get("lat") and source_meta.get("lng"):
            coord_lookup[source_meta["code"].upper()] = (float(source_meta["lat"]), float(source_meta["lng"]))
        if dest_meta.get("code") and dest_meta.get("lat") and dest_meta.get("lng"):
            coord_lookup[dest_meta["code"].upper()] = (float(dest_meta["lat"]), float(dest_meta["lng"]))

        if sched_data and isinstance(sched_data.get("route"), list):
            for rs in sched_data["route"]:
                st = rs.get("station") or {}
                code = (st.get("code") or "").upper()
                if code:
                    sched_halt_meta[code] = rs
                    if st.get("lat") is not None and st.get("lng") is not None:
                        coord_lookup[code] = (float(st["lat"]), float(st["lng"]))

        def _lookup_geo(code: str) -> Optional[Tuple[float, float, bool, bool]]:
            c = code.upper()
            base_geo = station_coords_map.get(c) or EXTRA_STATION_COORDS.get(c) or {}
            has_med = bool(base_geo.get("medical", False))
            has_fire = bool(base_geo.get("fire", False))
            if c in coord_lookup:
                return (coord_lookup[c][0], coord_lookup[c][1], has_med, has_fire)
            if base_geo.get("lat") is not None and base_geo.get("lng") is not None:
                return (float(base_geo["lat"]), float(base_geo["lng"]), has_med, has_fire)
            return None

        raw_route = live_data.get("route") or []
        prev_halt_info = live_data.get("previousHalt") or {}
        next_halt_info = live_data.get("nextHalt") or {}
        curr_loc = live_data.get("currentLocation") or {}

        next_halt_code = (next_halt_info.get("stationCode") or "").upper()
        prev_halt_code = (prev_halt_info.get("stationCode") or "").upper()
        curr_code = (curr_loc.get("stationCode") or prev_halt_code or source_meta.get("code") or "").upper()

        # Process halts & full intermediate route
        halts_schedule: List[Dict[str, Any]] = []
        full_route_stations: List[Dict[str, Any]] = []

        # Collect halt indices with known coordinates for interpolation
        known_points: List[Tuple[float, float, float]] = []  # (distance_km, lat, lng)
        for r in raw_route:
            code = (r.get("stationCode") or "").upper()
            dist_km = float(r.get("distance") or 0.0)
            g = _lookup_geo(code)
            if g:
                known_points.append((dist_km, g[0], g[1]))
        known_points.sort(key=lambda x: x[0])

        def _interp_coords(dist_km: float) -> Tuple[float, float, bool]:
            if not known_points:
                return (25.4484, 81.8333, True)
            if dist_km <= known_points[0][0]:
                return (known_points[0][1], known_points[0][2], False)
            if dist_km >= known_points[-1][0]:
                return (known_points[-1][1], known_points[-1][2], False)
            for i in range(len(known_points) - 1):
                d0, lat0, lng0 = known_points[i]
                d1, lat1, lng1 = known_points[i + 1]
                if d0 <= dist_km <= d1:
                    if d1 == d0:
                        return (lat0, lng0, False)
                    t = (dist_km - d0) / (d1 - d0)
                    return (round(lat0 + (lat1 - lat0) * t, 5), round(lng0 + (lng1 - lng0) * t, 5), True)
            return (known_points[-1][1], known_points[-1][2], True)

        curr_seq = int(curr_loc.get("sequence") or 0)

        for r in raw_route:
            seq = int(r.get("sequence") or 0)
            code = (r.get("stationCode") or "").upper()
            name = r.get("stationName") or code
            is_halt = bool(r.get("isHalt", False))
            dist_km = float(r.get("distance") or 0.0)
            raw_status = (r.get("status") or "upcoming").lower()

            g = _lookup_geo(code)
            if g:
                lat, lng, has_med, has_fire = g
                gps_interpolated = False
            else:
                lat, lng, gps_interpolated = _interp_coords(dist_km)
                has_med = is_halt
                has_fire = is_halt

            st_norm_status = "PASSED" if raw_status in ("departed", "passed", "completed") else (
                "APPROACHING" if code == next_halt_code else "UPCOMING"
            )

            sched_meta = sched_halt_meta.get(code, {})
            sch_arr = _format_iso_time(r.get("scheduledArrival") or sched_meta.get("arrival") or r.get("scheduledDeparture"))
            sch_dep = _format_iso_time(r.get("scheduledDeparture") or sched_meta.get("departure") or r.get("scheduledArrival"))
            act_arr = _format_iso_time(r.get("actualArrival")) if r.get("actualArrival") else sch_arr
            act_dep = _format_iso_time(r.get("actualDeparture")) if r.get("actualDeparture") else sch_dep

            entry = {
                "sequence": seq,
                "station_code": code,
                "station_name": name,
                "is_halt": is_halt,
                "is_current_position": code == curr_code or seq == curr_seq,
                "latitude": round(lat, 5),
                "longitude": round(lng, 5),
                "gps_estimated": gps_interpolated,
                "distance_km": round(dist_km, 1),
                "sch_arr": sch_arr,
                "sch_dep": sch_dep,
                "act_arr": act_arr,
                "act_dep": act_dep,
                "delay_arrival_min": r.get("delayArrival"),
                "delay_departure_min": r.get("delayDeparture"),
                "platform": str(r.get("platform") or sched_meta.get("platform") or "-"),
                "halt_minutes": sched_meta.get("haltMinutes"),
                "speed_to_next_kmph": r.get("speedToNextStationKmph"),
                "provenance": r.get("provenance") or ("live" if raw_status == "departed" else "scheduled"),
                "has_medical": has_med,
                "has_fire": has_fire,
                "status": st_norm_status,
            }
            full_route_stations.append(entry)
            if is_halt:
                halts_schedule.append(entry)

        # Fallback if raw_route has no halts parsed (use sched_data)
        if not halts_schedule and sched_data and isinstance(sched_data.get("route"), list):
            for rs in sched_data["route"]:
                st = rs.get("station") or {}
                code = (st.get("code") or "").upper()
                g = _lookup_geo(code)
                lat, lng, has_med, has_fire = g if g else (25.4484, 81.8333, True, True)
                halts_schedule.append({
                    "sequence": rs.get("sequence", 1),
                    "station_code": code,
                    "station_name": st.get("name", code),
                    "is_halt": True,
                    "is_current_position": code == curr_code,
                    "latitude": round(lat, 5),
                    "longitude": round(lng, 5),
                    "gps_estimated": False,
                    "distance_km": round(float(rs.get("distance") or 0.0), 1),
                    "sch_arr": rs.get("arrival") or rs.get("departure") or "--:--",
                    "sch_dep": rs.get("departure") or rs.get("arrival") or "--:--",
                    "act_arr": rs.get("arrival") or "--:--",
                    "act_dep": rs.get("departure") or "--:--",
                    "platform": str(rs.get("platform") or "1"),
                    "halt_minutes": rs.get("haltMinutes"),
                    "speed_to_next_kmph": rs.get("speedToNextStationKmph"),
                    "provenance": "scheduled",
                    "has_medical": has_med,
                    "has_fire": has_fire,
                    "status": "PASSED" if code == prev_halt_code else ("APPROACHING" if code == next_halt_code else "UPCOMING"),
                })

        # GPS-Based Tracking Estimate Calculation
        covered_dist = float(curr_loc.get("distanceFromOriginKm") or prev_halt_info.get("distance") or 0.0)
        seg_progress = float(curr_loc.get("segmentProgress") or 0.0)
        bearing_deg = float(curr_loc.get("bearingDegrees") or 0.0)
        g_curr = _lookup_geo(curr_code) if curr_code else None
        if g_curr:
            gps_lat, gps_lng = g_curr[0], g_curr[1]
            gps_method = "Station GIS Lock (RailRadar CurrentLocation)"
        else:
            gps_lat, gps_lng, was_interp = _interp_coords(covered_dist)
            gps_method = "GPS Distance-Segment Interpolation (RailRadar Live)" if was_interp else "Station GIS Lock"

        # Speed handling (RailRadar sometimes returns 0 speedKmh between updates while status=='running')
        raw_speed = float(curr_loc.get("speedKmh") or 0.0)
        live_status = str(live_data.get("status") or "running").lower()
        is_at_halt = bool(curr_loc.get("isHalt", False))
        speed_estimated = False
        if live_status == "completed":
            effective_speed = 0
        elif raw_speed > 5:
            effective_speed = int(round(raw_speed))
        elif live_status == "running" and not is_at_halt:
            # Estimate from current route segment speed or avgSpeed
            seg_entry = next((r for r in full_route_stations if r["sequence"] == curr_seq), None)
            est = float((seg_entry or {}).get("speed_to_next_kmph") or avg_speed or 92.0)
            effective_speed = int(round(est))
            speed_estimated = True
        else:
            effective_speed = 0

        delay_minutes = int(live_data.get("delayMinutes") or curr_loc.get("delayMinutes") or 0)
        next_dist = float(next_halt_info.get("distance") or total_dist)
        dist_to_next = max(0.0, round(next_dist - covered_dist, 1)) if live_status != "completed" else 0.0

        calc_speed = max(45, effective_speed if effective_speed > 0 else int(avg_speed))
        eta_mins = 0 if live_status == "completed" else max(1, int((dist_to_next / calc_speed) * 60))

        # Determine expected arrival at next halt if RailRadar already computed it
        next_route_obj = next((r for r in halts_schedule if r["station_code"] == next_halt_code), None)
        expected_arr_str = (next_route_obj or {}).get("act_arr") or (
            datetime.datetime.now() + datetime.timedelta(minutes=eta_mins)
        ).strftime("%H:%M")

        progress_pct = 100 if live_status == "completed" else min(100, max(0, int((covered_dist / max(1.0, total_dist)) * 100)))

        next_station_name = next_halt_info.get("stationName") or (dest_meta.get("name") if live_status == "completed" else curr_loc.get("stationName") or "Terminal")
        final_next_code = next_halt_code or (dest_meta.get("code") or curr_code)

        # Build Coach summary list from coachPosition string
        coaches_tokens = [c.strip() for c in coach_pos_str.split("-") if c.strip()]

        return {
            "train_number": train_number,
            "train_name": train_name,
            "train_type": train_type,
            "category": category,
            "zone": f"Indian Railways ({train_type})",
            "route_name": f"{source_meta.get('name', 'Origin')} ({source_meta.get('code', '')}) -> {dest_meta.get('name', 'Destination')} ({dest_meta.get('code', '')})",
            "source_station": source_meta.get("code", ""),
            "source_station_name": source_meta.get("name", ""),
            "destination_station": dest_meta.get("code", ""),
            "destination_station_name": dest_meta.get("name", ""),
            "run_days": train_meta.get("runDays") or [],
            "classes": (sched_data or {}).get("train", {}).get("availableClasses") or ["1A", "2A", "3A", "SL"],
            "total_halts": train_meta.get("totalHalts") or len(halts_schedule),
            "return_train": train_meta.get("returnTrain"),
            "coach_position_string": coach_pos_str,
            "coach_tokens": coaches_tokens,
            "data_mode": "LIVE (RailRadar v1)",
            "is_simulated": False,
            "is_live": bool(live_data.get("isLive", True)),
            "tracking_mode": live_data.get("trackingMode", "real-time"),
            "rail_status": live_status.upper(),  # RUNNING, COMPLETED, etc.
            "start_date": live_data.get("startDate"),
            "source": "RailRadar API v1 (Live Feed + GPS Estimate)",
            "current_status": f"{curr_loc.get('status', 'en-route').upper()} @ {curr_loc.get('stationName', curr_code)}",
            "current_station": curr_code,
            "current_station_name": curr_loc.get("stationName") or prev_halt_info.get("stationName") or curr_code,
            "previous_halt_code": prev_halt_code,
            "previous_halt_name": prev_halt_info.get("stationName", ""),
            "next_station": final_next_code,
            "next_station_name": next_station_name,
            "speed_kmph": effective_speed,
            "speed_estimated": speed_estimated,
            "avg_speed_kmph": round(avg_speed, 1),
            "max_speed_kmph": round(max_speed, 1),
            "delay_minutes": delay_minutes,
            "delay_status": "RIGHT_TIME" if delay_minutes <= 0 else f"+{delay_minutes}M_DELAY",
            "has_active_emergency": active_emergency_id is not None,
            "active_emergency_id": active_emergency_id,
            "current_gps": {
                "latitude": round(gps_lat, 5),
                "longitude": round(gps_lng, 5),
                "bearing_degrees": round(bearing_deg, 1),
                "segment_progress": round(seg_progress, 2),
                "distance_from_last_station_km": float(curr_loc.get("distanceFromLastStationKm") or 0.0),
                "estimation_method": gps_method,
            },
            "distance_covered_km": round(covered_dist, 1),
            "total_route_km": round(total_dist, 1),
            "progress_percent": progress_pct,
            "distance_to_next_km": dist_to_next,
            "eta_next_station_minutes": eta_mins,
            "expected_arrival_time": expected_arr_str,
            "last_updated": live_data.get("lastUpdatedAt") or datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "freshness": "RAILRADAR_LIVE_V1",
            "confidence": 0.99 if not speed_estimated else 0.94,
            "railradar_quota": dict(self.quota_info),
            "schedule": halts_schedule,
            "full_route": full_route_stations,
        }

    def get_station_live(self, station_code: str, hours_ahead: int = 4, force_refresh: bool = False) -> Dict[str, Any]:
        """
        Calls RailRadar GET /v1/stations/{code}/live?hoursAhead={hours_ahead}
        Parses RailRadar's nested response envelope into clean flat fields + station info.
        """
        station_code = station_code.upper().strip()
        cache_key = f"{station_code}:{hours_ahead}"
        now_ts = time.time()
        cached = self._station_cache.get(cache_key)
        if not force_refresh and cached and (now_ts - cached[0]) < self.STATION_TTL_SECONDS:
            self.quota_info["cache_hits"] += 1
            return cached[1]

        url = f"{self.base_url}/stations/{station_code}/live?hoursAhead={hours_ahead}"

        if self.api_key:
            try:
                with httpx.Client(timeout=7.0) as client:
                    res = client.get(url, headers=self._get_headers())
                    self._record_headers(res)
                    if res.status_code == 200:
                        raw = res.json()
                        data = raw.get("data", raw)
                        st_obj = data.get("station") or {}
                        window_obj = data.get("window") or {}
                        raw_trains = data.get("trains") or []

                        normalized_trains = []
                        for item in raw_trains:
                            # Handle nested RailRadar structure: { train: {...}, stop: {...}, live: {...} }
                            if isinstance(item, dict) and "train" in item:
                                tr = item.get("train") or {}
                                stp = item.get("stop") or {}
                                lv = item.get("live") or {}

                                live_type = str(lv.get("type") or "").lower()
                                delay_min = int(lv.get("delayMinutes") or 0)
                                if live_type == "at-station":
                                    norm_status = "AT_PLATFORM"
                                elif live_type in ("approaching", "arriving", "expected"):
                                    norm_status = "APPROACHING"
                                elif delay_min > 5:
                                    norm_status = "DELAYED"
                                else:
                                    norm_status = "RIGHT_TIME" if delay_min <= 0 else "ON_RUN"

                                normalized_trains.append({
                                    "train_number": tr.get("number", ""),
                                    "train_name": tr.get("name", ""),
                                    "train_type": tr.get("type", "Express"),
                                    "origin": tr.get("source", ""),
                                    "destination": tr.get("destination", ""),
                                    "run_days": tr.get("runDays") or [],
                                    "platform": str(stp.get("platform") or "-"),
                                    "scheduled_arrival": _format_iso_time(stp.get("arrival")),
                                    "scheduled_departure": _format_iso_time(stp.get("departure")),
                                    "expected_arrival": _format_iso_time(lv.get("expectedArrivalTime")) if lv.get("expectedArrivalTime") else _format_iso_time(stp.get("arrival")),
                                    "expected_departure": _format_iso_time(lv.get("expectedDepartureTime")) if lv.get("expectedDepartureTime") else _format_iso_time(stp.get("departure")),
                                    "delay_minutes": delay_min,
                                    "distance_km": stp.get("distance"),
                                    "status": norm_status,
                                    "live_type": live_type or "scheduled",
                                })
                            elif isinstance(item, dict):
                                normalized_trains.append(item)

                        result = {
                            "success": True,
                            "source": "RailRadar API v1 (Live Station Board)",
                            "is_live": True,
                            "station_code": st_obj.get("code", station_code),
                            "station_name": st_obj.get("name", station_code),
                            "station_info": {
                                "code": st_obj.get("code", station_code),
                                "name": st_obj.get("name", station_code),
                                "city": st_obj.get("city", ""),
                                "elevation_m": st_obj.get("elevation_m"),
                                "latitude": st_obj.get("lat"),
                                "longitude": st_obj.get("lng"),
                                "window": window_obj,
                            },
                            "hours_ahead": hours_ahead,
                            "total_trains": len(normalized_trains),
                            "trains": normalized_trains,
                            "quota": dict(self.quota_info),
                            "last_updated": datetime.datetime.now().strftime("%H:%M:%S"),
                        }
                        self.quota_info["last_error"] = None
                        self._station_cache[cache_key] = (now_ts, result)
                        return result
                    else:
                        self.quota_info["last_error"] = f"HTTP {res.status_code}: {res.text[:160]}"
            except Exception as e:
                self.quota_info["last_error"] = str(e)
                logger.warning("RailRadar station live API error for %s: %s. Using fallback.", station_code, e)

        if cached:
            return cached[1]
        return self._generate_station_board(station_code, hours_ahead)

    def get_coach_composition(self, train_number: str, station_code: Optional[str] = None) -> Dict[str, Any]:
        """
        Builds real coach sequence from RailRadar cached/live train metadata (`coachPosition`),
        falling back gracefully to verified IR blueprints.
        """
        train_number = str(train_number).strip()
        coach_pos_str = ""
        train_name = f"Train #{train_number}"
        train_type = "Express"

        # Check live cache or schedule cache first
        live_cached = self._live_cache.get(train_number)
        if live_cached:
            tr_meta = live_cached[1].get("train") or {}
            coach_pos_str = tr_meta.get("coachPosition") or ""
            train_name = tr_meta.get("name") or live_cached[1].get("trainName") or train_name
            train_type = tr_meta.get("type") or train_type
        else:
            sched = self.get_train_schedule(train_number, halts_only=True, force_refresh=False)
            if sched:
                tr_meta = sched.get("train") or {}
                coach_pos_str = tr_meta.get("coachPosition") or ""
                train_name = tr_meta.get("name") or train_name
                train_type = tr_meta.get("type") or train_type

        if coach_pos_str:
            tokens = [tok.strip() for tok in coach_pos_str.split("-") if tok.strip()]
            enriched_coaches = []
            for idx, tok in enumerate(tokens, start=1):
                c_type, c_class, berths, color = _classify_coach_code(tok)
                enriched_coaches.append({
                    "position": idx,
                    "coach_code": tok,
                    "coach_type": c_type,
                    "class_name": c_class,
                    "class_code": tok,
                    "total_berths": berths,
                    "color": color,
                    "fire_extinguisher": True,
                    "emergency_alarm_chain": berths > 0,
                    "first_aid_kit": tok in ("PC", "SLR", "SLRD", "B1", "A1", "E1", "C1"),
                    "has_active_emergency": False,
                })
            return {
                "success": True,
                "source": "RailRadar API v1 (Live Rake Coach Position)",
                "train_number": train_number,
                "train_name": train_name,
                "train_type": train_type,
                "coach_position_string": coach_pos_str,
                "total_coaches": len(enriched_coaches),
                "locomotive_type": "Vande Bharat EMU Self-Propelled" if "vande" in train_type.lower() else "WAP-7 High-Speed Electric (3-Phase AC)",
                "coaches": enriched_coaches,
            }

        # Blueprint fallback
        rake_type = "SUPERFAST"
        if any(x in train_number for x in ["12301", "12952", "12424", "22692"]):
            rake_type = "RAJDHANI"
        elif any(x in train_number for x in ["22436", "22440", "20901", "20607"]):
            rake_type = "VANDE_BHARAT"

        blueprint = RAKE_COMPOSITION_BLUEPRINTS.get(rake_type, RAKE_COMPOSITION_BLUEPRINTS["SUPERFAST"])
        enriched_coaches = []
        for c in blueprint:
            enriched_coaches.append({
                "position": c["position"],
                "coach_code": c["code"],
                "coach_type": c["type"],
                "class_name": c["class"],
                "class_code": c["code"],
                "total_berths": c["berths"],
                "color": c["color"],
                "fire_extinguisher": True,
                "emergency_alarm_chain": c["berths"] > 0,
                "first_aid_kit": c["code"] in ["PC", "SLR", "B1", "A1", "C1", "E1"],
                "has_active_emergency": False,
            })

        return {
            "success": True,
            "source": "RailRadar Verified IR Rake Blueprint",
            "train_number": train_number,
            "train_name": train_name,
            "train_type": rake_type,
            "coach_position_string": "-".join(c["coach_code"] for c in enriched_coaches),
            "total_coaches": len(enriched_coaches),
            "locomotive_type": "WAP-7 High-Speed Electric (3-Phase AC)",
            "coaches": enriched_coaches,
        }

    def _generate_station_board(self, station_code: str, hours_ahead: int) -> Dict[str, Any]:
        """Generates fallback Indian Railways live arrivals and departures timetable."""
        now = datetime.datetime.now()
        station_names = {
            "NDLS": "New Delhi",
            "CNB": "Kanpur Central",
            "PRYJ": "Prayagraj Junction",
            "DDU": "Pt. Deen Dayal Upadhyaya",
            "HWH": "Howrah Junction",
            "BPL": "Bhopal Junction",
            "CSMT": "Mumbai CSMT",
            "SBC": "KSR Bengaluru",
            "MAS": "MGR Chennai Central",
            "BSB": "Varanasi Junction",
            "PNBE": "Patna Junction",
            "RJPB": "Rajendra Nagar Terminal",
        }
        st_name = station_names.get(station_code, f"Station {station_code}")

        trains_pool = [
            {"num": "12393", "name": "Sampoorna Kranti Express", "origin": "RJPB", "dest": "NDLS", "pf": "4", "delay": 0, "status": "APPROACHING", "mins": 14},
            {"num": "12301", "name": "Howrah Rajdhani Express", "origin": "HWH", "dest": "NDLS", "pf": "16", "delay": 5, "status": "AT_PLATFORM", "mins": -2},
            {"num": "22436", "name": "Vande Bharat Express", "origin": "NDLS", "dest": "BSB", "pf": "5", "delay": 0, "status": "RIGHT_TIME", "mins": 35},
            {"num": "12952", "name": "Mumbai Tejas Rajdhani", "origin": "NDLS", "dest": "MMCT", "pf": "1", "delay": 8, "status": "APPROACHING", "mins": 22},
            {"num": "12004", "name": "Lucknow Shatabdi Express", "origin": "NDLS", "dest": "LKO", "pf": "2", "delay": 0, "status": "RIGHT_TIME", "mins": 65},
            {"num": "12424", "name": "Dibrugarh Rajdhani Express", "origin": "NDLS", "dest": "DBRG", "pf": "3", "delay": 12, "status": "DELAYED", "mins": 48},
            {"num": "12622", "name": "Tamil Nadu Express", "origin": "NDLS", "dest": "MAS", "pf": "7", "delay": 0, "status": "RIGHT_TIME", "mins": 90},
            {"num": "22692", "name": "Bengaluru Rajdhani Express", "origin": "NZM", "dest": "SBC", "pf": "8", "delay": 0, "status": "RIGHT_TIME", "mins": 110},
        ]

        live_trains = []
        for t in trains_pool:
            sch_time = now + datetime.timedelta(minutes=t["mins"])
            exp_time = sch_time + datetime.timedelta(minutes=t["delay"])
            live_trains.append({
                "train_number": t["num"],
                "train_name": t["name"],
                "train_type": "Express",
                "origin": t["origin"],
                "destination": t["dest"],
                "run_days": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
                "platform": t["pf"],
                "scheduled_arrival": sch_time.strftime("%H:%M"),
                "expected_arrival": exp_time.strftime("%H:%M"),
                "scheduled_departure": (sch_time + datetime.timedelta(minutes=5)).strftime("%H:%M"),
                "expected_departure": (exp_time + datetime.timedelta(minutes=5)).strftime("%H:%M"),
                "delay_minutes": t["delay"],
                "status": t["status"],
            })

        return {
            "success": True,
            "source": "RailRadar Fallback Corridor Board",
            "is_live": False,
            "station_code": station_code,
            "station_name": st_name,
            "station_info": {
                "code": station_code,
                "name": st_name,
                "city": st_name.split(" ")[0],
                "elevation_m": 215,
                "window": {"from": now.strftime("%H:%M"), "to": (now + datetime.timedelta(hours=hours_ahead)).strftime("%H:%M")},
            },
            "hours_ahead": hours_ahead,
            "total_trains": len(live_trains),
            "trains": live_trains,
            "quota": dict(self.quota_info),
            "last_updated": now.strftime("%H:%M:%S"),
        }


railradar_provider = RailRadarProvider()
