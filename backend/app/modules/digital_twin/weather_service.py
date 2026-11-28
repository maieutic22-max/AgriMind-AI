import logging
import json
import time
from datetime import datetime, date, timedelta
from typing import Dict, Any, Optional, Tuple, List
from urllib.request import Request, urlopen
from urllib.error import URLError

logger = logging.getLogger("agrimind.weather")

# In-memory caches
_WEATHER_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}
_HISTORICAL_CACHE: Dict[str, Dict[str, Any]] = {}
CACHE_TTL_SECONDS = 900  # 15 minutes for live/forecast weather


class WeatherService:
    @staticmethod
    def invalidate_cache(latitude: Optional[float] = None, longitude: Optional[float] = None) -> None:
        """
        Invalidates weather and historical caches.
        If coordinates are provided, invalidates entries matching those coordinates.
        If no coordinates provided, clears all weather caches.
        """
        global _WEATHER_CACHE, _HISTORICAL_CACHE
        if latitude is None or longitude is None:
            _WEATHER_CACHE.clear()
            _HISTORICAL_CACHE.clear()
            logger.info("Cleared all weather and historical caches.")
        else:
            prefix = f"{round(latitude, 2)}_{round(longitude, 2)}"
            _WEATHER_CACHE = {k: v for k, v in _WEATHER_CACHE.items() if not k.startswith(prefix)}
            _HISTORICAL_CACHE = {k: v for k, v in _HISTORICAL_CACHE.items() if not k.startswith(prefix)}
            logger.info(f"Invalidated weather cache for coordinates prefix: {prefix}")

    @staticmethod
    def get_farm_weather(latitude: Optional[float], longitude: Optional[float]) -> Dict[str, Any]:
        """
        Retrieves live agricultural weather and 7-day forecast using Open-Meteo Forecast API.
        If coordinates are missing or network is unavailable, returns a structured response
        explicitly marked as fallback or unavailable. Never silently pretends uncoordinated
        farms are in Nashik or any other arbitrary location.
        """
        # Validate coordinates
        if (
            latitude is None
            or longitude is None
            or not (-90.0 <= latitude <= 90.0)
            or not (-180.0 <= longitude <= 180.0)
        ):
            return {
                "latitude": latitude,
                "longitude": longitude,
                "is_available": False,
                "data_source": "No GPS Coordinates Configured",
                "is_fallback": True,
                "fallback_reason": "Farm GPS latitude and longitude must be configured in Farm Setup to fetch satellite weather",
                "current": {
                    "temperature": 25.0,
                    "humidity_pct": 50,
                    "precipitation_mm": 0.0,
                    "wind_speed_kmh": 0.0,
                    "condition": "Coordinates Not Set",
                },
                "forecast_days": [],
                "last_updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }

        cache_key = f"{round(latitude, 2)}_{round(longitude, 2)}"
        now = time.time()
        if cache_key in _WEATHER_CACHE:
            cached_time, cached_data = _WEATHER_CACHE[cache_key]
            if now - cached_time < CACHE_TTL_SECONDS:
                return cached_data

        url = (
            f"https://api.open-meteo.com/v1/forecast?"
            f"latitude={latitude:.4f}&longitude={longitude:.4f}&"
            f"current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&"
            f"daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration&"
            f"timezone=auto"
        )

        try:
            req = Request(url, headers={"User-Agent": "AgriMind-AI-WeatherService/1.0"})
            with urlopen(req, timeout=4.5) as response:
                payload = json.loads(response.read().decode("utf-8"))

            curr = payload.get("current", {})
            daily = payload.get("daily", {})

            # Parse daily forecast array
            dates = daily.get("time", [])
            t_max_list = daily.get("temperature_2m_max", [])
            t_min_list = daily.get("temperature_2m_min", [])
            rain_sum_list = daily.get("precipitation_sum", [])
            rain_prob_list = daily.get("precipitation_probability_max", [])
            w_code_list = daily.get("weather_code", [])
            et0_list = daily.get("et0_fao_evapotranspiration", [])

            forecast_days = []
            for i in range(min(7, len(dates))):
                forecast_days.append({
                    "date": dates[i],
                    "temperature_max": float(t_max_list[i]) if i < len(t_max_list) else 30.0,
                    "temperature_min": float(t_min_list[i]) if i < len(t_min_list) else 18.0,
                    "precipitation_mm": float(rain_sum_list[i]) if i < len(rain_sum_list) else 0.0,
                    "rain_probability_pct": int(rain_prob_list[i]) if i < len(rain_prob_list) else 0,
                    "et0_mm": float(et0_list[i]) if i < len(et0_list) and et0_list[i] is not None else 4.5,
                    "weather_condition": WeatherService._decode_wmo_code(w_code_list[i] if i < len(w_code_list) else 0),
                })

            result = {
                "latitude": latitude,
                "longitude": longitude,
                "is_available": True,
                "data_source": "Open-Meteo High-Resolution Forecast API",
                "is_fallback": False,
                "current": {
                    "temperature": float(curr.get("temperature_2m", 28.5)),
                    "humidity_pct": int(curr.get("relative_humidity_2m", 62)),
                    "precipitation_mm": float(curr.get("precipitation", 0.0)),
                    "wind_speed_kmh": float(curr.get("wind_speed_10m", 11.2)),
                    "condition": WeatherService._decode_wmo_code(curr.get("weather_code", 0)),
                },
                "forecast_days": forecast_days,
                "last_updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }

            _WEATHER_CACHE[cache_key] = (now, result)
            return result

        except (URLError, TimeoutError, Exception) as exc:
            logger.warning(f"Open-Meteo connection unavailable: {exc}. Using explicitly flagged offline fallback.")
            return WeatherService._get_fallback_weather(
                lat=latitude,
                lon=longitude,
                reason=f"Network or upstream API unavailable ({type(exc).__name__})"
            )

    @staticmethod
    def get_historical_weather(
        latitude: Optional[float],
        longitude: Optional[float],
        start_date: str,
        end_date: str,
    ) -> Dict[str, Any]:
        """
        Retrieves real daily historical temperature data between start_date and end_date
        using Open-Meteo Historical Archive API and recent forecast past_days.
        Caches historical records indefinitely in memory since past weather is immutable.
        """
        if (
            latitude is None
            or longitude is None
            or not (-90.0 <= latitude <= 90.0)
            or not (-180.0 <= longitude <= 180.0)
        ):
            return WeatherService._get_fallback_historical(
                start_date=start_date,
                end_date=end_date,
                reason="Invalid or missing GPS coordinates for farm"
            )

        cache_key = f"{round(latitude, 2)}_{round(longitude, 2)}_{start_date}_{end_date}"
        if cache_key in _HISTORICAL_CACHE:
            return _HISTORICAL_CACHE[cache_key]

        start_dt = date.fromisoformat(start_date)
        end_dt = date.fromisoformat(end_date)
        if start_dt > end_dt:
            start_dt, end_dt = end_dt, start_dt

        today = date.today()
        # Open-Meteo Archive API covers past dates up to ~2-3 days ago.
        # For dates within the last 7 days, we can supplement using the forecast API past_days.
        records: Dict[str, Dict[str, Any]] = {}

        try:
            # 1. If start date is older than 3 days ago, query Archive API
            archive_end = min(end_dt, today - timedelta(days=2))
            if start_dt <= archive_end:
                archive_url = (
                    f"https://archive-api.open-meteo.com/v1/archive?"
                    f"latitude={latitude:.4f}&longitude={longitude:.4f}&"
                    f"start_date={start_dt.isoformat()}&end_date={archive_end.isoformat()}&"
                    f"daily=temperature_2m_max,temperature_2m_min&timezone=auto"
                )
                req = Request(archive_url, headers={"User-Agent": "AgriMind-AI-WeatherArchive/1.0"})
                with urlopen(req, timeout=5.0) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
                daily = payload.get("daily", {})
                times = daily.get("time", [])
                t_maxs = daily.get("temperature_2m_max", [])
                t_mins = daily.get("temperature_2m_min", [])

                for i, d_str in enumerate(times):
                    records[d_str] = {
                        "date": d_str,
                        "temperature_max": float(t_maxs[i]) if i < len(t_maxs) and t_maxs[i] is not None else 30.0,
                        "temperature_min": float(t_mins[i]) if i < len(t_mins) and t_mins[i] is not None else 18.0,
                        "source": "Open-Meteo Historical Archive API",
                    }

            # 2. For recent days (from archive_end + 1 day to end_dt), query Forecast API past_days
            recent_start = max(start_dt, today - timedelta(days=7))
            if recent_start <= end_dt:
                forecast_url = (
                    f"https://api.open-meteo.com/v1/forecast?"
                    f"latitude={latitude:.4f}&longitude={longitude:.4f}&"
                    f"past_days=7&daily=temperature_2m_max,temperature_2m_min&timezone=auto"
                )
                req_f = Request(forecast_url, headers={"User-Agent": "AgriMind-AI-WeatherRecent/1.0"})
                with urlopen(req_f, timeout=4.5) as resp_f:
                    payload_f = json.loads(resp_f.read().decode("utf-8"))
                daily_f = payload_f.get("daily", {})
                times_f = daily_f.get("time", [])
                t_maxs_f = daily_f.get("temperature_2m_max", [])
                t_mins_f = daily_f.get("temperature_2m_min", [])

                for i, d_str in enumerate(times_f):
                    if start_date <= d_str <= end_date and d_str not in records:
                        records[d_str] = {
                            "date": d_str,
                            "temperature_max": float(t_maxs_f[i]) if i < len(t_maxs_f) and t_maxs_f[i] is not None else 30.0,
                            "temperature_min": float(t_mins_f[i]) if i < len(t_mins_f) and t_mins_f[i] is not None else 18.0,
                            "source": "Open-Meteo Recent Past Telemetry",
                        }

            sorted_records = [records[k] for k in sorted(records.keys())]

            result = {
                "latitude": latitude,
                "longitude": longitude,
                "start_date": start_date,
                "end_date": end_date,
                "is_fallback": False,
                "data_source": "Open-Meteo Historical Archive & Telemetry API",
                "days_count": len(sorted_records),
                "records": sorted_records,
            }

            _HISTORICAL_CACHE[cache_key] = result
            return result

        except Exception as exc:
            logger.warning(f"Failed to fetch real historical weather from Open-Meteo: {exc}")
            return WeatherService._get_fallback_historical(
                start_date=start_date,
                end_date=end_date,
                reason=f"Open-Meteo Archive API unreachable ({type(exc).__name__})"
            )

    @staticmethod
    def _decode_wmo_code(code: int) -> str:
        """Translates WMO weather interpretation codes into plain descriptive text."""
        if code == 0:
            return "Clear Sky"
        elif code in (1, 2):
            return "Mainly Clear / Partly Cloudy"
        elif code == 3:
            return "Overcast"
        elif code in (45, 48):
            return "Fog"
        elif code in (51, 53, 55):
            return "Drizzle"
        elif code in (61, 63, 65):
            return "Rain Showers"
        elif code in (71, 73, 75):
            return "Snow / Hail"
        elif code in (80, 81, 82):
            return "Heavy Rain Showers"
        elif code in (95, 96, 99):
            return "Thunderstorm"
        return "Fair Weather"

    @staticmethod
    def _get_fallback_weather(lat: Optional[float], lon: Optional[float], reason: str) -> Dict[str, Any]:
        """Provides an explicitly identified offline fallback when live network is unavailable."""
        return {
            "latitude": lat,
            "longitude": lon,
            "is_available": False,
            "data_source": "Regional Agricultural Climate Baseline (Offline Fallback)",
            "is_fallback": True,
            "fallback_reason": reason,
            "current": {
                "temperature": 28.0,
                "humidity_pct": 58,
                "precipitation_mm": 0.0,
                "wind_speed_kmh": 10.0,
                "condition": "Estimated - Offline Baseline",
            },
            "forecast_days": [
                {
                    "date": (date.today() + timedelta(days=i)).isoformat(),
                    "temperature_max": 30.5 + (i % 2) * 0.5,
                    "temperature_min": 18.5 + (i % 2) * 0.4,
                    "precipitation_mm": 0.0,
                    "rain_probability_pct": 10,
                    "et0_mm": 4.5 + (i % 3) * 0.3,
                    "weather_condition": "Estimated Fair Weather",
                }
                for i in range(7)
            ],
            "last_updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }

    @staticmethod
    def _get_fallback_historical(start_date: str, end_date: str, reason: str) -> Dict[str, Any]:
        """Generates documented estimated historical daily records when archive API is unavailable."""
        start_dt = date.fromisoformat(start_date)
        end_dt = date.fromisoformat(end_date)
        total_days = max(1, (end_dt - start_dt).days + 1)

        records = []
        for d in range(total_days):
            cur_date = (start_dt + timedelta(days=d)).isoformat()
            records.append({
                "date": cur_date,
                "temperature_max": 29.5,
                "temperature_min": 17.5,
                "source": "Estimated Seasonal Baseline (Historical Fallback)",
            })

        return {
            "start_date": start_date,
            "end_date": end_date,
            "is_fallback": True,
            "fallback_reason": reason,
            "data_source": "Estimated Climatological Baseline (Offline Fallback)",
            "days_count": len(records),
            "records": records,
        }
