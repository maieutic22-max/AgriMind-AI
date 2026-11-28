import math
import uuid
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.database.models.farm import Farm, FarmField, IrrigationRecord
from app.database.models.equipment import EquipmentBooking, Equipment
from app.database.models.user import User
from app.modules.digital_twin.weather_service import WeatherService
from app.modules.digital_twin.growth_service import GrowthPredictionService
from app.modules.digital_twin.schemas import (
    FieldIrrigationRecommendation,
    FarmIrrigationPlanResponse,
    IrrigationRecordCreate,
    IrrigationRecordResponse,
    ActiveEquipmentItem,
    FarmActiveEquipmentResponse,
)

logger = logging.getLogger("agrimind.irrigation")

# -----------------------------------------------------------------------------------
# FAO-56 Soil Water Retention Parameters (Available Water Capacity AWC in mm/m)
# -----------------------------------------------------------------------------------
SOIL_AWC_MM_PER_M: Dict[str, float] = {
    "clay": 190.0,
    "black soil": 190.0,
    "medium black clay loam": 180.0,
    "black clay loam": 180.0,
    "clay loam": 175.0,
    "silt loam": 170.0,
    "silty clay loam": 170.0,
    "loam": 150.0,
    "sandy clay loam": 135.0,
    "sandy loam": 120.0,
    "red sandy loam": 120.0,
    "laterite": 140.0,
    "sand": 80.0,
    "coarse sand": 60.0,
    "alluvial": 160.0,
}

# -----------------------------------------------------------------------------------
# FAO-56 Crop Coefficients (Kc), Depletion Fraction (p), and Rooting Depths (m)
# -----------------------------------------------------------------------------------
CROP_FAO56_PARAMETERS: Dict[str, Dict[str, Any]] = {
    "Maize": {
        "kc_ini": 0.35,
        "kc_mid": 1.20,
        "kc_end": 0.50,
        "p": 0.55,
        "root_depth_min_m": 0.30,
        "root_depth_max_m": 1.00,
        "optimal_timing": "Early Morning (06:00 - 08:30) or Late Afternoon (16:30 - 18:30)",
    },
    "Soybean": {
        "kc_ini": 0.40,
        "kc_mid": 1.15,
        "kc_end": 0.50,
        "p": 0.50,
        "root_depth_min_m": 0.25,
        "root_depth_max_m": 0.90,
        "optimal_timing": "Early Morning (06:00 - 08:30)",
    },
    "Rice": {
        "kc_ini": 1.05,
        "kc_mid": 1.25,
        "kc_end": 0.85,
        "p": 0.20,
        "root_depth_min_m": 0.20,
        "root_depth_max_m": 0.45,
        "optimal_timing": "Maintain continuous shallow standing water (3-5 cm) or intermittent wetting",
    },
    "Wheat": {
        "kc_ini": 0.35,
        "kc_mid": 1.15,
        "kc_end": 0.35,
        "p": 0.55,
        "root_depth_min_m": 0.25,
        "root_depth_max_m": 1.00,
        "optimal_timing": "Early Morning (06:00 - 09:00)",
    },
    "Cotton": {
        "kc_ini": 0.35,
        "kc_mid": 1.20,
        "kc_end": 0.55,
        "p": 0.65,
        "root_depth_min_m": 0.30,
        "root_depth_max_m": 1.20,
        "optimal_timing": "Early Morning (05:30 - 08:30)",
    },
    "Sugarcane": {
        "kc_ini": 0.40,
        "kc_mid": 1.25,
        "kc_end": 0.75,
        "p": 0.65,
        "root_depth_min_m": 0.35,
        "root_depth_max_m": 1.20,
        "optimal_timing": "Morning (06:00 - 09:00) or Evening (17:00 - 19:00)",
    },
    "Groundnut": {
        "kc_ini": 0.40,
        "kc_mid": 1.15,
        "kc_end": 0.60,
        "p": 0.50,
        "root_depth_min_m": 0.25,
        "root_depth_max_m": 0.80,
        "optimal_timing": "Early Morning (06:00 - 08:30)",
    },
    "Vegetables": {
        "kc_ini": 0.60,
        "kc_mid": 1.15,
        "kc_end": 0.75,
        "p": 0.40,
        "root_depth_min_m": 0.20,
        "root_depth_max_m": 0.60,
        "optimal_timing": "Early Morning (06:00 - 08:00) to minimize foliage wetting and fungal risk",
    },
    "Tomato": {
        "kc_ini": 0.60,
        "kc_mid": 1.15,
        "kc_end": 0.75,
        "p": 0.40,
        "root_depth_min_m": 0.25,
        "root_depth_max_m": 0.70,
        "optimal_timing": "Early Morning (06:00 - 08:00)",
    },
    "Potato": {
        "kc_ini": 0.50,
        "kc_mid": 1.15,
        "kc_end": 0.65,
        "p": 0.35,
        "root_depth_min_m": 0.20,
        "root_depth_max_m": 0.60,
        "optimal_timing": "Early Morning (06:00 - 08:30)",
    },
    "Mustard": {
        "kc_ini": 0.35,
        "kc_mid": 1.10,
        "kc_end": 0.35,
        "p": 0.55,
        "root_depth_min_m": 0.25,
        "root_depth_max_m": 0.90,
        "optimal_timing": "Early Morning (06:00 - 09:00)",
    },
    "Pulses": {
        "kc_ini": 0.40,
        "kc_mid": 1.10,
        "kc_end": 0.40,
        "p": 0.50,
        "root_depth_min_m": 0.25,
        "root_depth_max_m": 0.80,
        "optimal_timing": "Early Morning (06:00 - 08:30)",
    },
}

# -----------------------------------------------------------------------------------
# Irrigation Application Efficiency (eta)
# -----------------------------------------------------------------------------------
IRRIGATION_EFFICIENCIES: Dict[str, float] = {
    "drip": 0.90,
    "drip irrigation": 0.90,
    "micro drip": 0.92,
    "sprinkler": 0.75,
    "sprinkler irrigation": 0.75,
    "micro sprinkler": 0.80,
    "furrow": 0.60,
    "furrow irrigation": 0.60,
    "flood": 0.50,
    "flood irrigation": 0.50,
    "basin": 0.55,
    "canal": 0.55,
    "rainfed": 1.00,
}


class IrrigationService:
    @staticmethod
    def _get_soil_awc(soil_type: Optional[str]) -> float:
        """Looks up soil available water capacity (mm/m), defaulting to 160 mm/m."""
        if not soil_type:
            return 160.0
        normalized = soil_type.lower().strip()
        for key, val in SOIL_AWC_MM_PER_M.items():
            if key in normalized:
                return val
        return 160.0

    @staticmethod
    def _get_application_efficiency(irrigation_type: Optional[str]) -> float:
        """Returns application efficiency eta, defaulting to 0.75."""
        if not irrigation_type:
            return 0.75
        normalized = irrigation_type.lower().strip()
        for key, val in IRRIGATION_EFFICIENCIES.items():
            if key in normalized:
                return val
        return 0.75

    @staticmethod
    def _calculate_fao56_parameters(
        crop_type: str,
        visual_stage: str,
        growth_progress_pct: float
    ) -> Tuple[float, float, float, str]:
        """
        Determines FAO-56 Crop Coefficient (Kc), effective rooting depth (Zr in m),
        and depletion fraction (p) based on crop and phenological growth stage.
        """
        params = CROP_FAO56_PARAMETERS.get(crop_type)
        if not params:
            # Fallback for unlisted crops
            for key, val in CROP_FAO56_PARAMETERS.items():
                if key.lower() in crop_type.lower():
                    params = val
                    break
        if not params:
            params = CROP_FAO56_PARAMETERS["Maize"]

        kc_ini = params["kc_ini"]
        kc_mid = params["kc_mid"]
        kc_end = params["kc_end"]
        p = params["p"]
        zr_min = params["root_depth_min_m"]
        zr_max = params["root_depth_max_m"]
        timing = params["optimal_timing"]

        stage_norm = visual_stage.lower()

        if stage_norm in ("preparation", "seedling"):
            kc = kc_ini
            zr = zr_min
        elif stage_norm == "vegetative":
            # Linear ramp from initial to mid-season
            t = min(1.0, max(0.0, (growth_progress_pct - 20.0) / 35.0))
            kc = kc_ini + t * (kc_mid - kc_ini)
            zr = zr_min + t * (zr_max - zr_min) * 0.75
        elif stage_norm == "flowering":
            kc = kc_mid
            zr = zr_max
        elif stage_norm == "maturity":
            # Linear decrease towards harvest
            t = min(1.0, max(0.0, (growth_progress_pct - 75.0) / 25.0))
            kc = kc_mid - t * (kc_mid - kc_end)
            zr = zr_max
        elif stage_norm == "harvested":
            kc = 0.20
            zr = 0.20
        else:
            kc = 0.80
            zr = (zr_min + zr_max) / 2.0

        return round(kc, 2), round(zr, 2), p, timing

    @staticmethod
    def _calculate_effective_rainfall(rainfall_mm: float) -> float:
        """
        Calculates effective rainfall (Peff) using the USDA Soil Conservation Service (SCS) method.
        Rainfall <= 5.0 mm is lost to canopy interception and topsoil evaporation.
        """
        if rainfall_mm <= 5.0:
            return 0.0
        return max(0.0, round(0.8 * rainfall_mm - 2.5, 2))

    @staticmethod
    def calculate_field_irrigation(
        plot: FarmField,
        farm: Farm,
        weather: Dict[str, Any],
        growth_pred: Optional[Dict[str, Any]] = None,
        db: Optional[Session] = None
    ) -> FieldIrrigationRecommendation:
        """
        Computes precision FAO-56 irrigation requirement and timing for a single FarmField.
        Uses minimal user input: automatically retrieves crop, soil, area, sowing date,
        growth stage, and weather forecast.
        """
        plot_id_str = str(plot.id)
        plot_name = plot.name
        crop_type = getattr(plot, "crop_type", None)
        crop_variety = getattr(plot, "crop_variety", None)
        soil_type = plot.soil_type or "Medium Black Clay Loam"
        area_acres = float(plot.area_acres) if plot.area_acres else 1.0
        irrigation_type = getattr(plot, "irrigation_type", None) or "Drip Irrigation"
        pump_discharge_lph = float(plot.pump_discharge_lph) if getattr(plot, "pump_discharge_lph", None) is not None else None
        soil_moisture_pct = float(plot.soil_moisture_pct) if getattr(plot, "soil_moisture_pct", None) is not None else None
        last_irrigated_at = getattr(plot, "last_irrigated_at", None)

        calculation_notes = []

        # 0. Check for unconfigured crop type
        if not crop_type or crop_type.strip() == "":
            return FieldIrrigationRecommendation(
                plot_id=plot_id_str,
                plot_name=plot_name,
                crop_type="Unspecified Crop",
                crop_variety=crop_variety or "Unspecified Cultivar",
                growth_stage="Pending Crop Selection",
                visual_3d_stage="Vegetative",
                soil_type=soil_type,
                area_acres=area_acres,
                irrigation_type=irrigation_type,
                status="INSUFFICIENT_DATA",
                urgency="NONE",
                confidence_level="INSUFFICIENT_DATA",
                data_provenance="MISSING_CROP_TYPE",
                is_available=False,
                et0_mm_day=0.0,
                kc=0.0,
                etc_mm_day=0.0,
                effective_rainfall_mm=0.0,
                forecast_rain_next_48h_mm=0.0,
                current_depletion_mm=0.0,
                raw_mm=0.0,
                taw_mm=0.0,
                rooting_depth_m=0.0,
                application_efficiency_pct=100.0,
                net_irrigation_req_mm=0.0,
                gross_irrigation_req_mm=0.0,
                gross_irrigation_req_litres=0.0,
                recommended_timing="Configure crop type in Plot Settings",
                pump_discharge_lph=pump_discharge_lph,
                pump_duration_hours=None,
                pump_duration_minutes=None,
                next_assessment_hours=24,
                deficit_or_surplus_litres=0.0,
                soil_moisture_pct=soil_moisture_pct,
                last_irrigated_at=last_irrigated_at,
                calculation_notes=["Crop type is not configured for this field. Select crop type in Plot Settings to calculate crop water requirements."],
            )

        # 1. Growth Stage
        if growth_pred:
            growth_stage = growth_pred.get("current_growth_stage", "Vegetative Growth")
            visual_3d_stage = growth_pred.get("visual_3d_stage", "Vegetative")
            growth_pct = float(growth_pred.get("growth_progress_pct", 40.0))
        else:
            growth_stage = "Vegetative Growth"
            visual_3d_stage = "Vegetative"
            growth_pct = 40.0

        # Check for uncultivated or harvested plots
        if visual_3d_stage.lower() == "harvested":
            calculation_notes.append("Plot has reached harvest maturity. No crop irrigation required.")
            return FieldIrrigationRecommendation(
                plot_id=plot_id_str,
                plot_name=plot_name,
                crop_type=crop_type,
                crop_variety=crop_variety,
                growth_stage=growth_stage,
                visual_3d_stage=visual_3d_stage,
                soil_type=soil_type,
                area_acres=area_acres,
                irrigation_type=irrigation_type,
                status="SUFFICIENT_MOISTURE",
                urgency="NONE",
                confidence_level="HIGH" if soil_moisture_pct is not None else "MEDIUM",
                data_provenance="MEASURED_SOIL_TELEMETRY" if soil_moisture_pct is not None else "CALCULATED_WATER_BALANCE",
                is_available=True,
                et0_mm_day=0.0,
                kc=0.0,
                etc_mm_day=0.0,
                effective_rainfall_mm=0.0,
                forecast_rain_next_48h_mm=0.0,
                current_depletion_mm=0.0,
                raw_mm=0.0,
                taw_mm=0.0,
                rooting_depth_m=0.0,
                application_efficiency_pct=100.0,
                net_irrigation_req_mm=0.0,
                gross_irrigation_req_mm=0.0,
                gross_irrigation_req_litres=0.0,
                recommended_timing="No irrigation needed (Crop Harvested)",
                pump_discharge_lph=pump_discharge_lph,
                pump_duration_hours=0.0,
                pump_duration_minutes=0,
                next_assessment_hours=48,
                deficit_or_surplus_litres=0.0,
                soil_moisture_pct=soil_moisture_pct,
                last_irrigated_at=last_irrigated_at,
                calculation_notes=calculation_notes,
            )

        # 2. Reference Evapotranspiration (ET0) & Forecast Rain
        forecast_days = weather.get("forecast_days", [])
        if forecast_days and len(forecast_days) > 0:
            today_weather = forecast_days[0]
            et0_val = today_weather.get("et0_mm", 4.5)
            # Forecast rain over next 48h
            rain_today = today_weather.get("precipitation_mm", 0.0)
            rain_tomorrow = forecast_days[1].get("precipitation_mm", 0.0) if len(forecast_days) > 1 else 0.0
            forecast_rain_48h = round(rain_today + rain_tomorrow, 2)
        else:
            et0_val = 4.5
            rain_today = 0.0
            forecast_rain_48h = 0.0

        peff_today = IrrigationService._calculate_effective_rainfall(rain_today)
        peff_48h = IrrigationService._calculate_effective_rainfall(forecast_rain_48h)

        # 3. FAO-56 Crop Coefficient & Root Depth
        kc, zr, p_depletion, optimal_timing = IrrigationService._calculate_fao56_parameters(
            crop_type=crop_type,
            visual_stage=visual_3d_stage,
            growth_progress_pct=growth_pct
        )

        etc = round(kc * et0_val, 2)
        calculation_notes.append(f"FAO-56 Crop ETc: Kc ({kc}) x ET0 ({et0_val} mm/day) = {etc} mm/day")

        # 4. Soil Reservoir: TAW and RAW
        awc = IrrigationService._get_soil_awc(soil_type)
        taw = round(awc * zr, 2)
        raw = round(p_depletion * taw, 2)
        calculation_notes.append(f"Soil reservoir for {soil_type}: TAW = {taw} mm, RAW = {raw} mm at Zr = {zr} m")

        # 5. Estimate Root Zone Depletion (Dr) & Confidence Attribution
        now_utc = datetime.now(timezone.utc)
        confidence_level = "MEDIUM"
        data_provenance = "CALCULATED_WATER_BALANCE"

        if soil_moisture_pct is not None:
            confidence_level = "HIGH"
            data_provenance = "MEASURED_SOIL_TELEMETRY"
            # Field capacity approx 35%, PWP approx 15%
            fc = 35.0
            pwp = 15.0
            moist_clamped = max(pwp, min(fc, soil_moisture_pct))
            avail_fraction = (moist_clamped - pwp) / (fc - pwp)
            dr = round((1.0 - avail_fraction) * taw, 2)
            calculation_notes.append(f"Depletion derived from measured/telemetry soil moisture ({soil_moisture_pct}%): Dr = {dr} mm [High Confidence]")
        elif last_irrigated_at is not None:
            confidence_level = "MEDIUM"
            data_provenance = "CALCULATED_WATER_BALANCE"
            # Replaced time zone aware calculation
            last_dt = last_irrigated_at if last_irrigated_at.tzinfo else last_irrigated_at.replace(tzinfo=timezone.utc)
            hours_since = max(0.0, (now_utc - last_dt).total_seconds() / 3600.0)
            days_since = hours_since / 24.0
            # Daily accumulation: Dr = days * ETc - Peff
            dr = round(min(taw, max(0.0, days_since * etc - peff_today)), 2)
            calculation_notes.append(f"Depletion estimated from {round(hours_since, 1)} hrs elapsed since last irrigation: Dr = {dr} mm [Medium Confidence]")
        else:
            confidence_level = "LOW_ASSUMED_BASELINE"
            data_provenance = "ASSUMED_BASELINE_INITIALIZATION"
            # Sowing date or default estimate: baseline depletion Dr
            dr = round(0.55 * raw, 2)
            calculation_notes.append("No measured soil moisture reading or previous irrigation events recorded. Initialized baseline depletion Dr = 55% RAW [Estimated — Low Confidence]")

        # 6. Evaluate Rain Hold & Status Classification
        eta = IrrigationService._get_application_efficiency(irrigation_type)
        eta_pct = round(eta * 100.0, 1)

        # Rain hold condition: forecast rain in next 48h >= 8 mm and satisfies >= 50% of deficit
        if forecast_rain_48h >= 8.0 and peff_48h >= dr * 0.5:
            status_calc = "RAINFALL_EXPECTED"
            urgency = "LOW"
            net_req_mm = 0.0
            gross_req_mm = 0.0
            calculation_notes.append(f"Heavy rainfall forecast ({forecast_rain_48h} mm over 48h). Withholding irrigation to conserve water and prevent waterlogging.")
        elif dr >= raw:
            status_calc = "IRRIGATION_REQUIRED"
            urgency = "CRITICAL"
            net_req_mm = dr
            gross_req_mm = round(net_req_mm / eta, 2)
            calculation_notes.append(f"Depletion ({dr} mm) has reached/exceeded RAW threshold ({raw} mm). Immediate irrigation required.")
        elif dr >= 0.70 * raw:
            status_calc = "IRRIGATION_RECOMMENDED_SOON"
            urgency = "MODERATE"
            net_req_mm = dr
            gross_req_mm = round(net_req_mm / eta, 2)
            calculation_notes.append(f"Depletion ({dr} mm) is approaching RAW ({raw} mm). Schedule irrigation within 24-48 hours.")
        elif confidence_level == "LOW_ASSUMED_BASELINE":
            # Baseline initialization: Do NOT present as unconditional Sufficient Water
            status_calc = "INITIAL_ESTIMATE_LOW_CONFIDENCE"
            urgency = "NONE"
            net_req_mm = 0.0
            gross_req_mm = 0.0
            calculation_notes.append("Status is an estimated baseline. Log an irrigation event or enter soil moisture to calibrate active root-zone water balance.")
        else:
            status_calc = "SUFFICIENT_MOISTURE"
            urgency = "NONE"
            net_req_mm = 0.0
            gross_req_mm = 0.0
            calculation_notes.append(f"Root zone moisture is optimal. Depletion ({dr} mm) is well below stress threshold ({raw} mm).")

        # 7. Gross Volume in Litres
        # 1 acre = 4046.86 m^2. 1 mm of depth over 1 m^2 = 1 Litre.
        # Volume (L) = gross_req_mm * area_acres * 4046.86
        gross_litres = round(gross_req_mm * area_acres * 4046.86, 1)

        # 8. Pump Runtime
        if pump_discharge_lph and pump_discharge_lph > 0.0 and gross_litres > 0.0:
            pump_hrs = round(gross_litres / pump_discharge_lph, 2)
            pump_mins = int(round(pump_hrs * 60.0))
            calculation_notes.append(f"Pump runtime calculated based on flow rate {pump_discharge_lph} L/hr: {pump_mins} mins ({pump_hrs} hrs).")
        elif pump_discharge_lph is None or pump_discharge_lph <= 0.0:
            pump_hrs = None
            pump_mins = None
            if gross_litres > 0.0:
                calculation_notes.append("Pump discharge capacity (L/hr) is unconfigured in Plot Settings. Provide flow rate to get exact run duration.")
        else:
            pump_hrs = 0.0
            pump_mins = 0

        # Next assessment window
        if status_calc == "IRRIGATION_REQUIRED":
            next_assess = 12
        elif status_calc == "IRRIGATION_RECOMMENDED_SOON":
            next_assess = 24
        else:
            next_assess = 36

        # Deficit / surplus litres (negative = deficit)
        deficit_litres = -gross_litres if gross_litres > 0.0 else round((raw - dr) * area_acres * 4046.86, 1)

        return FieldIrrigationRecommendation(
            plot_id=plot_id_str,
            plot_name=plot_name,
            crop_type=crop_type,
            crop_variety=crop_variety,
            growth_stage=growth_stage,
            visual_3d_stage=visual_3d_stage,
            soil_type=soil_type,
            area_acres=area_acres,
            irrigation_type=irrigation_type,
            status=status_calc,
            urgency=urgency,
            confidence_level=confidence_level,
            data_provenance=data_provenance,
            is_available=True,
            et0_mm_day=round(et0_val, 2),
            kc=kc,
            etc_mm_day=etc,
            effective_rainfall_mm=peff_today,
            forecast_rain_next_48h_mm=forecast_rain_48h,
            current_depletion_mm=dr,
            raw_mm=raw,
            taw_mm=taw,
            rooting_depth_m=zr,
            application_efficiency_pct=eta_pct,
            net_irrigation_req_mm=round(net_req_mm, 2),
            gross_irrigation_req_mm=round(gross_req_mm, 2),
            gross_irrigation_req_litres=gross_litres,
            recommended_timing=optimal_timing,
            pump_discharge_lph=pump_discharge_lph,
            pump_duration_hours=pump_hrs,
            pump_duration_minutes=pump_mins,
            next_assessment_hours=next_assess,
            deficit_or_surplus_litres=deficit_litres,
            soil_moisture_pct=soil_moisture_pct,
            last_irrigated_at=last_irrigated_at,
            calculation_notes=calculation_notes,
        )

    @staticmethod
    def get_farm_irrigation_plan(db: Session, farm_id: uuid.UUID, current_user: User) -> FarmIrrigationPlanResponse:
        """
        Calculates an integrated farm-wide smart irrigation plan across all active fields.
        Automatically pulls satellite weather and crop growth stages.
        """
        farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
        if not farm:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found or access denied")

        # Extract lat/lon from boundary_geojson properties
        props = {}
        if farm.boundary_geojson and isinstance(farm.boundary_geojson, dict):
            props = farm.boundary_geojson.get("properties") or {}
        lat = props.get("latitude")
        lon = props.get("longitude")

        # Fetch Open-Meteo weather
        weather = WeatherService.get_farm_weather(latitude=lat, longitude=lon)

        fields = db.query(FarmField).filter(FarmField.farm_id == farm.id, FarmField.status == "ACTIVE").all()

        field_recommendations: List[FieldIrrigationRecommendation] = []
        total_water_litres = 0.0
        total_acres = 0.0
        status_counts: Dict[str, int] = {
            "IRRIGATION_REQUIRED": 0,
            "IRRIGATION_RECOMMENDED_SOON": 0,
            "SUFFICIENT_MOISTURE": 0,
            "INITIAL_ESTIMATE_LOW_CONFIDENCE": 0,
            "RAINFALL_EXPECTED": 0,
            "INSUFFICIENT_DATA": 0,
        }

        for plot in fields:
            # Predict growth stage via GDD
            try:
                growth_pred = GrowthPredictionService.calculate_plot_growth(
                    plot_id=str(plot.id),
                    plot_name=plot.name,
                    crop_type=getattr(plot, "crop_type", None),
                    crop_variety=getattr(plot, "crop_variety", None),
                    planting_date=getattr(plot, "planting_date", None),
                    latitude=lat,
                    longitude=lon,
                    irrigation_type=getattr(plot, "irrigation_type", None) or "Drip Irrigation",
                    soil_type=plot.soil_type or "Medium Black Clay Loam",
                )
            except Exception as e:
                logger.warning(f"Error predicting growth for plot {plot.id}: {e}")
                growth_pred = None

            rec = IrrigationService.calculate_field_irrigation(
                plot=plot,
                farm=farm,
                weather=weather,
                growth_pred=growth_pred,
                db=db
            )
            field_recommendations.append(rec)

            total_water_litres += rec.gross_irrigation_req_litres
            total_acres += rec.area_acres
            status_counts[rec.status] = status_counts.get(rec.status, 0) + 1

        summary = {
            "total_fields": len(fields),
            "irrigation_required_count": status_counts.get("IRRIGATION_REQUIRED", 0),
            "irrigation_recommended_soon_count": status_counts.get("IRRIGATION_RECOMMENDED_SOON", 0),
            "sufficient_moisture_count": status_counts.get("SUFFICIENT_MOISTURE", 0),
            "rainfall_expected_count": status_counts.get("RAINFALL_EXPECTED", 0),
            "recommended_timing_window": "06:00 - 08:30 (Morning) or 17:00 - 19:00 (Evening)",
        }

        weather_summary = {
            "current_temp": weather.get("current", {}).get("temperature"),
            "current_humidity": weather.get("current", {}).get("humidity_pct"),
            "condition": weather.get("current", {}).get("condition"),
            "forecast_rain_48h_mm": field_recommendations[0].forecast_rain_next_48h_mm if field_recommendations else 0.0,
            "data_source": weather.get("data_source"),
            "is_fallback": weather.get("is_fallback", False),
        }

        return FarmIrrigationPlanResponse(
            farm_id=str(farm.id),
            farm_name=farm.name,
            generated_at=datetime.now(timezone.utc).isoformat(),
            total_farm_water_req_litres=round(total_water_litres, 1),
            total_irrigable_acres=round(total_acres, 2),
            summary=summary,
            fields=field_recommendations,
            weather_summary=weather_summary,
        )

    @staticmethod
    def get_plot_irrigation(db: Session, farm_id: uuid.UUID, plot_id: uuid.UUID, current_user: User) -> FieldIrrigationRecommendation:
        """Computes comprehensive irrigation calculation for an individual plot."""
        farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
        if not farm:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found or access denied")

        plot = db.query(FarmField).filter(FarmField.id == plot_id, FarmField.farm_id == farm.id).first()
        if not plot:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plot not found")

        props = {}
        if farm.boundary_geojson and isinstance(farm.boundary_geojson, dict):
            props = farm.boundary_geojson.get("properties") or {}
        lat = props.get("latitude")
        lon = props.get("longitude")

        weather = WeatherService.get_farm_weather(latitude=lat, longitude=lon)

        growth_pred = None
        try:
            growth_pred = GrowthPredictionService.calculate_plot_growth(
                plot_id=str(plot.id),
                plot_name=plot.name,
                crop_type=getattr(plot, "crop_type", None),
                crop_variety=getattr(plot, "crop_variety", None),
                planting_date=getattr(plot, "planting_date", None),
                latitude=lat,
                longitude=lon,
                irrigation_type=getattr(plot, "irrigation_type", None) or "Drip Irrigation",
                soil_type=plot.soil_type or "Medium Black Clay Loam",
            )
        except Exception as e:
            logger.warning(f"Error predicting growth for plot {plot.id}: {e}")

        return IrrigationService.calculate_field_irrigation(
            plot=plot,
            farm=farm,
            weather=weather,
            growth_pred=growth_pred,
            db=db
        )

    @staticmethod
    def log_irrigation_record(
        db: Session,
        farm_id: uuid.UUID,
        plot_id: uuid.UUID,
        payload: IrrigationRecordCreate,
        current_user: User
    ) -> IrrigationRecordResponse:
        """
        Logs a completed irrigation action, updating the field's last_irrigated_at timestamp
        and optionally refreshing soil moisture.
        """
        farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
        if not farm:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found or access denied")

        plot = db.query(FarmField).filter(FarmField.id == plot_id, FarmField.farm_id == farm.id).first()
        if not plot:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plot not found")

        applied_dt = payload.applied_at or datetime.now(timezone.utc)

        # Calculate applied_mm from litres if not provided
        water_litres = payload.water_applied_litres
        water_mm = payload.water_applied_mm
        if water_litres and not water_mm and plot.area_acres:
            # Litres / (acres * 4046.86) = mm
            water_mm = round(water_litres / (float(plot.area_acres) * 4046.86), 2)
        elif water_mm and not water_litres and plot.area_acres:
            water_litres = round(water_mm * float(plot.area_acres) * 4046.86, 1)

        record = IrrigationRecord(
            id=uuid.uuid4(),
            field_id=plot.id,
            farm_id=farm.id,
            water_applied_litres=water_litres,
            water_applied_mm=water_mm,
            duration_minutes=payload.duration_minutes,
            irrigation_method=payload.irrigation_method or plot.irrigation_type or "Drip Irrigation",
            source=payload.source or "MANUAL",
            applied_at=applied_dt,
            notes=payload.notes,
            soil_moisture_before=payload.soil_moisture_before or plot.soil_moisture_pct,
            soil_moisture_after=payload.soil_moisture_after,
        )

        # Update field attributes
        plot.last_irrigated_at = applied_dt
        if payload.soil_moisture_after is not None:
            plot.soil_moisture_pct = payload.soil_moisture_after

        db.add(record)
        db.commit()
        db.refresh(record)

        return IrrigationRecordResponse.model_validate(record)

    @staticmethod
    def get_irrigation_history(
        db: Session,
        farm_id: uuid.UUID,
        plot_id: Optional[uuid.UUID],
        current_user: User
    ) -> List[IrrigationRecordResponse]:
        """Fetches historical irrigation logs for a plot or the entire farm."""
        farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
        if not farm:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found or access denied")

        query = db.query(IrrigationRecord).filter(IrrigationRecord.farm_id == farm.id)
        if plot_id:
            query = query.filter(IrrigationRecord.field_id == plot_id)

        records = query.order_by(IrrigationRecord.applied_at.desc()).limit(50).all()
        return [IrrigationRecordResponse.model_validate(r) for r in records]

    @staticmethod
    def get_farm_active_equipment(
        db: Session,
        farm_id: uuid.UUID,
        current_user: User
    ) -> FarmActiveEquipmentResponse:
        """
        Queries active equipment bookings for the farm during their valid rental window.
        Status must be 'APPROVED' or 'ACTIVE', and current UTC time within [start_date, end_date].
        """
        farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
        if not farm:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found or access denied")

        now = datetime.now(timezone.utc)
        bookings = (
            db.query(EquipmentBooking)
            .join(Equipment, EquipmentBooking.equipment_id == Equipment.id)
            .filter(
                (EquipmentBooking.farm_id == farm.id) | (EquipmentBooking.renter_id == current_user.id),
                EquipmentBooking.status.in_(["APPROVED", "ACTIVE"]),
                EquipmentBooking.start_date <= now,
                EquipmentBooking.end_date >= now,
            )
            .all()
        )

        items: List[ActiveEquipmentItem] = []
        for b in bookings:
            eq = b.equipment
            items.append(
                ActiveEquipmentItem(
                    booking_id=str(b.id),
                    equipment_id=str(eq.id),
                    name=eq.name,
                    category=eq.category,
                    brand=eq.brand,
                    model_name=eq.model_name,
                    image_url=eq.image_url,
                    start_date=b.start_date.isoformat(),
                    end_date=b.end_date.isoformat(),
                    status=b.status,
                    payment_status=b.payment_status,
                )
            )

        return FarmActiveEquipmentResponse(
            farm_id=str(farm.id),
            active_equipment=items,
        )

