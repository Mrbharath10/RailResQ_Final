from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.services.weather_service import weather_service, DEFAULT_MONITORED_STATIONS

router = APIRouter(prefix="/weather", tags=["Weather Intelligence (Open-Meteo)"])


@router.get("/status", summary="Get Open-Meteo Weather Service Health & Cache Telemetry")
def get_weather_service_status():
    """Returns Open-Meteo integration metadata, cache hits, live calls, and attribution."""
    return {
        "success": True,
        **weather_service.stats,
        "default_monitored_stations": DEFAULT_MONITORED_STATIONS,
    }


@router.get("/stations/monitor", summary="Station-Wise Weather Monitoring Across Railway Junctions")
async def monitor_stations_weather(
    codes: Optional[str] = Query(None, description="Comma-separated station codes (e.g. MAS,SBC,NDLS,MDU)"),
    force_refresh: bool = Query(False, description="Bypass 10-min cache and query Open-Meteo live"),
    db: Session = Depends(get_db),
):
    """
    Retrieves live Open-Meteo current conditions, rule-based railway risk assessments,
    and 3-day forecasts across multiple railway stations using their GIS coordinates.
    """
    code_list = [c.strip().upper() for c in codes.split(",")] if codes else None
    return await weather_service.get_stations_monitor(db=db, station_codes=code_list, force_refresh=force_refresh)


@router.get("/station/{station_code}", summary="Get Station Weather, Hourly & 3-Day Forecast")
async def get_station_weather(
    station_code: str,
    force_refresh: bool = Query(False, description="Bypass 10-min cache"),
    db: Session = Depends(get_db),
):
    """
    Resolves railway station latitude/longitude and fetches live weather,
    hourly timeline, 3-day forecast, and railway risk assessment from Open-Meteo.
    """
    res = await weather_service.get_station_weather(db=db, station_code=station_code, force_refresh=force_refresh)
    if not res.get("success"):
        status_code = 404 if "Unknown railway station" in str(res.get("error", "")) else 502
        raise HTTPException(status_code=status_code, detail=res.get("error", "Open-Meteo fetch failed"))
    return res


@router.get("/coordinates", summary="Get Weather by Explicit Latitude & Longitude")
async def get_coordinates_weather(
    lat: float = Query(..., description="Latitude (e.g. 13.0827)"),
    lng: float = Query(..., description="Longitude (e.g. 80.2707)"),
    name: str = Query("Corridor Coordinate", description="Location label"),
    force_refresh: bool = Query(False),
):
    """Fetches actual Open-Meteo forecast directly by latitude and longitude."""
    res = await weather_service.get_coordinates_weather(
        latitude=lat, longitude=lng, location_name=name, force_refresh=force_refresh
    )
    if not res.get("success"):
        raise HTTPException(status_code=502, detail=res.get("error", "Open-Meteo fetch failed"))
    return res


@router.get("/train-route/{train_number}", summary="Train-Route Weather Monitoring Using Active Schedule")
async def get_train_route_weather(
    train_number: str,
    force_refresh: bool = Query(False, description="Bypass 10-min cache"),
    db: Session = Depends(get_db),
):
    """
    Pulls route stops for the specified train and evaluates live Open-Meteo weather
    and operational risk along the entire journey corridor.
    """
    return await weather_service.get_train_route_weather(db=db, train_number=train_number, force_refresh=force_refresh)


@router.get("/alerts", summary="Operator Control-Room Weather Risk Alerts")
async def get_weather_alerts(
    codes: Optional[str] = Query(None, description="Optional comma-separated station codes"),
    force_refresh: bool = Query(False),
    db: Session = Depends(get_db),
):
    """
    Aggregates rule-based operational weather warnings across monitored stations
    for immediate display on the Operator Command Dashboard.
    """
    code_list = [c.strip().upper() for c in codes.split(",")] if codes else None
    monitor = await weather_service.get_stations_monitor(db=db, station_codes=code_list, force_refresh=force_refresh)
    return {
        "success": True,
        "provider": "Open-Meteo",
        "attribution": monitor["attribution"],
        "monitored_count": monitor["monitored_count"],
        "alerts_count": monitor["alerts_count"],
        "alerts": monitor["alerts"],
        "stations_summary": [
            {
                "station_code": s.get("station_code"),
                "station_name": s.get("station_name"),
                "risk_level": s.get("risk_level"),
                "temperature_c": s.get("current", {}).get("temperature_c"),
                "weather_label": s.get("current", {}).get("weather_label"),
                "wind_speed_kmh": s.get("current", {}).get("wind_speed_kmh"),
                "visibility_km": s.get("current", {}).get("visibility_km"),
                "rain_probability_pct": s.get("current", {}).get("rain_probability_pct"),
            }
            for s in monitor["stations"] if s.get("success")
        ],
    }
