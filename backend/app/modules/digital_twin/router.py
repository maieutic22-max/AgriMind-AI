import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.database.models.user import User
from app.core.dependencies import get_current_user
from app.modules.digital_twin.schemas import (
    ApiResponse,
    MessageResponse,
    FarmCreate,
    FarmUpdate,
    FarmResponse,
    FarmDetailResponse,
    ReverseGeocodeResponse,
    PlotCreate,
    PlotUpdate,
    PlotAgriculturalUpdate,
    PlotResponse,
    FarmWeatherResponse,
    CropGrowthPredictionResponse,
    FieldIrrigationRecommendation,
    FarmIrrigationPlanResponse,
    IrrigationRecordCreate,
    IrrigationRecordResponse,
    FarmActiveEquipmentResponse,
    FarmLayoutUpdateRequest,
    FarmLayoutResponse,
    SpatialValidationResponse,
)
from app.modules.digital_twin.farm_service import FarmService
from app.modules.digital_twin.plot_service import PlotService
from app.modules.digital_twin.weather_service import WeatherService
from app.modules.digital_twin.growth_service import GrowthPredictionService
from app.modules.digital_twin.irrigation_service import IrrigationService

router = APIRouter(tags=["Digital Twin & Farm Management"])

def _to_plot_response(plot) -> PlotResponse:
    return PlotResponse(
        id=plot.id,
        farm_id=plot.farm_id,
        name=plot.name,
        area_acres=float(plot.area_acres),
        soil_type=plot.soil_type,
        crop_type=getattr(plot, "crop_type", None) or "Maize",
        crop_variety=getattr(plot, "crop_variety", None),
        planting_date=getattr(plot, "planting_date", None),
        expected_harvest_date=getattr(plot, "expected_harvest_date", None),
        soil_ph=float(plot.soil_ph) if getattr(plot, "soil_ph", None) is not None else None,
        nitrogen_ratio=float(plot.nitrogen_ratio) if getattr(plot, "nitrogen_ratio", None) is not None else None,
        phosphorus_ratio=float(plot.phosphorus_ratio) if getattr(plot, "phosphorus_ratio", None) is not None else None,
        potassium_ratio=float(plot.potassium_ratio) if getattr(plot, "potassium_ratio", None) is not None else None,
        irrigation_type=getattr(plot, "irrigation_type", None) or "Drip Irrigation",
        irrigation_schedule=getattr(plot, "irrigation_schedule", None),
        soil_moisture_pct=float(plot.soil_moisture_pct) if getattr(plot, "soil_moisture_pct", None) is not None else None,
        pump_discharge_lph=float(plot.pump_discharge_lph) if getattr(plot, "pump_discharge_lph", None) is not None else None,
        last_irrigated_at=getattr(plot, "last_irrigated_at", None),
        rotation_deg=float(getattr(plot, "rotation_deg", 0.0) or 0.0),
        row_spacing_m=float(getattr(plot, "row_spacing_m", 0.8) or 0.8),
        row_direction_deg=float(getattr(plot, "row_direction_deg", 0.0) or 0.0),
        polygon_coords=plot.polygon_coords,
        status=plot.status,
        created_at=plot.created_at,
        updated_at=plot.updated_at
    )

def _check_location_consistency(state: Optional[str], district: Optional[str], village: Optional[str], location_name: Optional[str], lat: Optional[float], lon: Optional[float]):
    if lat is None or lon is None:
        return False, False, "Farm GPS coordinates are unconfigured. Please configure latitude and longitude in Farm Settings."

    full_loc = f"{state or ''} {district or ''} {village or ''} {location_name or ''}".lower()

    # Known geographical bounds checks
    if any(k in full_loc for k in ["karnataka", "mudhol", "bijapur", "bagalkot"]):
        if lat > 18.8:
            return True, False, f"Location Inconsistency: Stored GPS coordinates ({lat:.4f}° N, {lon:.4f}° E) point to Maharashtra (near Nashik), whereas the farm's configured location is Karnataka. Mudhol, Karnataka coordinates are approximately 16.3400° N, 75.2800° E."

    if "punjab" in full_loc and lat < 28.0:
        return True, False, f"Location Inconsistency: Stored GPS coordinates ({lat:.4f}° N, {lon:.4f}° E) are south of Punjab (expected latitude ~30.0° - 32.5° N)."

    return True, True, None

def _extract_farm_properties(farm):
    props = {}
    if farm.boundary_geojson and isinstance(farm.boundary_geojson, dict):
        props = farm.boundary_geojson.get("properties") or {}
        if not isinstance(props, dict):
            props = {}
    return {
        "state": props.get("state"),
        "district": props.get("district"),
        "village": props.get("village"),
        "address": props.get("address"),
        "description": props.get("description"),
        "latitude": props.get("latitude"),
        "longitude": props.get("longitude"),
        "area_unit": props.get("area_unit", "acres"),
        "total_area": props.get("total_area", float(farm.total_acres)),
    }

def _to_farm_response(farm) -> FarmResponse:
    plots_count = len(farm.fields) if hasattr(farm, "fields") and farm.fields is not None else 0
    props = _extract_farm_properties(farm)
    is_gps, is_consistent, note = _check_location_consistency(
        state=props["state"],
        district=props["district"],
        village=props["village"],
        location_name=farm.location_name,
        lat=props["latitude"],
        lon=props["longitude"]
    )
    return FarmResponse(
        id=farm.id,
        user_id=farm.user_id,
        name=farm.name,
        location_name=farm.location_name,
        state=props["state"],
        district=props["district"],
        village=props["village"],
        address=props["address"],
        description=props["description"],
        latitude=props["latitude"],
        longitude=props["longitude"],
        total_acres=float(farm.total_acres),
        total_area=props["total_area"],
        area_unit=props["area_unit"],
        boundary_geojson=farm.boundary_geojson,
        plots_count=plots_count,
        is_gps_verified=is_gps,
        is_location_consistent=is_consistent,
        location_inconsistency_note=note,
        created_at=farm.created_at,
        updated_at=farm.updated_at
    )

def _to_farm_detail_response(farm) -> FarmDetailResponse:
    plots = [_to_plot_response(p) for p in (farm.fields or [])]
    props = _extract_farm_properties(farm)
    is_gps, is_consistent, note = _check_location_consistency(
        state=props["state"],
        district=props["district"],
        village=props["village"],
        location_name=farm.location_name,
        lat=props["latitude"],
        lon=props["longitude"]
    )
    return FarmDetailResponse(
        id=farm.id,
        user_id=farm.user_id,
        name=farm.name,
        location_name=farm.location_name,
        state=props["state"],
        district=props["district"],
        village=props["village"],
        address=props["address"],
        description=props["description"],
        latitude=props["latitude"],
        longitude=props["longitude"],
        total_acres=float(farm.total_acres),
        total_area=props["total_area"],
        area_unit=props["area_unit"],
        boundary_geojson=farm.boundary_geojson,
        plots_count=len(plots),
        plots=plots,
        is_gps_verified=is_gps,
        is_location_consistent=is_consistent,
        location_inconsistency_note=note,
        created_at=farm.created_at,
        updated_at=farm.updated_at
    )


# =========================================================================
# Farm Endpoints
# =========================================================================

@router.post(
    "/farms",
    response_model=ApiResponse[FarmDetailResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Create a new Farm profile with optional initial plots"
)
def create_farm(
    farm_in: FarmCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    farm = FarmService.create_farm(db=db, user=current_user, farm_in=farm_in)
    return ApiResponse(
        data=_to_farm_detail_response(farm),
        message="Farm profile successfully created"
    )

@router.get(
    "/farms",
    response_model=ApiResponse[List[FarmResponse]],
    summary="List all farms belonging to the authenticated farmer"
)
def list_farms(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    farms = FarmService.get_user_farms(db=db, user=current_user)
    return ApiResponse(
        data=[_to_farm_response(f) for f in farms],
        message=f"Retrieved {len(farms)} farm(s)"
    )

@router.get(
    "/farms/reverse-geocode",
    response_model=ApiResponse[ReverseGeocodeResponse],
    summary="Reverse geocode GPS coordinates to complete address details",
)
def reverse_geocode(
    latitude: float = Query(..., ge=-90.0, le=90.0, description="Latitude in decimal degrees"),
    longitude: float = Query(..., ge=-180.0, le=180.0, description="Longitude in decimal degrees"),
    current_user: User = Depends(get_current_user),
):
    result = FarmService.reverse_geocode(latitude, longitude)
    return ApiResponse(
        data=ReverseGeocodeResponse(**result),
        message="GPS coordinates reverse-geocoded to address details successfully"
    )

@router.get(
    "/farms/{farm_id}",
    response_model=ApiResponse[FarmDetailResponse],
    summary="Retrieve farm details and its configured plots"
)
def get_farm(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    farm = FarmService.get_farm_by_id(db=db, farm_id=farm_id, user=current_user)
    return ApiResponse(
        data=_to_farm_detail_response(farm),
        message="Farm details retrieved successfully"
    )

@router.put(
    "/farms/{farm_id}",
    response_model=ApiResponse[FarmResponse],
    summary="Update farm profile details"
)
def update_farm(
    farm_id: uuid.UUID,
    farm_in: FarmUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    farm = FarmService.update_farm(db=db, farm_id=farm_id, user=current_user, farm_in=farm_in)
    return ApiResponse(
        data=_to_farm_response(farm),
        message="Farm details updated successfully"
    )

@router.delete(
    "/farms/{farm_id}",
    response_model=MessageResponse,
    summary="Safely delete a farm and all associated plots"
)
def delete_farm(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    FarmService.delete_farm(db=db, farm_id=farm_id, user=current_user)
    return MessageResponse(
        message=f"Farm '{farm_id}' and all associated plot records were successfully deleted"
    )


# =========================================================================
# Farm 3D Layout Customization & Spatial Engine Endpoints
# =========================================================================

@router.get(
    "/farms/{farm_id}/layout",
    response_model=ApiResponse[FarmLayoutResponse],
    summary="Retrieve farm 3D spatial layout, placed infrastructure, and collision validation"
)
def get_farm_layout(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    layout = FarmService.get_farm_layout(db=db, farm_id=farm_id, user=current_user)
    return ApiResponse(
        data=layout,
        message="Farm layout retrieved successfully"
    )

@router.put(
    "/farms/{farm_id}/layout",
    response_model=ApiResponse[FarmLayoutResponse],
    summary="Persist customized farm layout, placed assets, and updated plot geometries to PostgreSQL"
)
def update_farm_layout(
    farm_id: uuid.UUID,
    layout_in: FarmLayoutUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    layout = FarmService.update_farm_layout(
        db=db,
        farm_id=farm_id,
        user=current_user,
        layout_in=layout_in
    )
    return ApiResponse(
        data=layout,
        message="Farm layout persisted successfully"
    )

@router.post(
    "/farms/{farm_id}/layout/validate",
    response_model=ApiResponse[SpatialValidationResponse],
    summary="Validate proposed 3D layout changes against collision, overlap, and boundary rules"
)
def validate_farm_layout(
    farm_id: uuid.UUID,
    layout_in: FarmLayoutUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Preview layout validation without persisting to database
    farm = FarmService.get_farm_by_id(db=db, farm_id=farm_id, user=current_user)
    boundary_poly = None
    if layout_in.boundary_geojson or farm.boundary_geojson:
        b_geo = layout_in.boundary_geojson or farm.boundary_geojson
        if isinstance(b_geo, dict) and "coordinates" in b_geo:
            from app.modules.digital_twin.spatial_engine import SpatialEngine
            boundary_poly = SpatialEngine.parse_polygon_coords(b_geo["coordinates"])

    plot_dicts = []
    if layout_in.plots is not None:
        for p in layout_in.plots:
            plot_dicts.append({
                "id": p.id or "new_plot",
                "name": p.name,
                "crop_type": p.crop_type or "Maize",
                "polygon_coords": p.polygon_coords,
                "rotation_deg": float(p.rotation_deg or 0.0),
            })
    else:
        for f in farm.fields:
            plot_dicts.append({
                "id": str(f.id),
                "name": f.name,
                "crop_type": f.crop_type or "Maize",
                "polygon_coords": f.polygon_coords,
                "rotation_deg": float(f.rotation_deg or 0.0),
            })

    from app.modules.digital_twin.spatial_engine import SpatialEngine
    val_result = SpatialEngine.validate_layout(
        boundary_poly,
        plot_dicts,
        [a.model_dump(exclude_unset=True) for a in layout_in.placed_assets]
    )

    from app.modules.digital_twin.schemas import SpatialErrorSchema
    return ApiResponse(
        data=SpatialValidationResponse(
            is_valid=val_result.is_valid,
            errors=[
                SpatialErrorSchema(
                    code=e.code,
                    message=e.message,
                    entity_type=e.entity_type,
                    entity_id=e.entity_id,
                    conflicting_entity_id=e.conflicting_entity_id,
                    details=e.details
                )
                for e in val_result.errors
            ],
            warnings=val_result.warnings
        ),
        message="Layout spatial validation completed"
    )

@router.post(
    "/farms/{farm_id}/layout/reset",
    response_model=ApiResponse[FarmLayoutResponse],
    summary="Reset farm layout to default assets and plot alignment"
)
def reset_farm_layout(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    layout = FarmService.reset_farm_layout(db=db, farm_id=farm_id, user=current_user)
    return ApiResponse(
        data=layout,
        message="Farm layout reset to default configuration"
    )

@router.post(
    "/farms/{farm_id}/layout/regenerate",
    response_model=ApiResponse[FarmLayoutResponse],
    summary="Auto-arrange fields into collision-free, area-proportional layout"
)
def regenerate_farm_layout(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    layout = FarmService.regenerate_farm_layout(db=db, farm_id=farm_id, user=current_user)
    return ApiResponse(
        data=layout,
        message="Farm fields automatically arranged into collision-free layout"
    )


# =========================================================================
# Plot / Field Endpoints
# =========================================================================

@router.post(
    "/farms/{farm_id}/plots",
    response_model=ApiResponse[PlotResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Create a new plot within an existing farm"
)
def create_plot(
    farm_id: uuid.UUID,
    plot_in: PlotCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    plot = PlotService.create_plot(db=db, farm_id=farm_id, user=current_user, plot_in=plot_in)
    return ApiResponse(
        data=_to_plot_response(plot),
        message="Plot successfully created"
    )

@router.get(
    "/farms/{farm_id}/plots",
    response_model=ApiResponse[List[PlotResponse]],
    summary="List all plots configured within a farm"
)
def list_farm_plots(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    plots = PlotService.get_farm_plots(db=db, farm_id=farm_id, user=current_user)
    return ApiResponse(
        data=[_to_plot_response(p) for p in plots],
        message=f"Retrieved {len(plots)} plot(s) for farm '{farm_id}'"
    )

@router.get(
    "/plots/{plot_id}",
    response_model=ApiResponse[PlotResponse],
    summary="Retrieve individual plot details"
)
def get_plot(
    plot_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    plot = PlotService.get_plot_by_id(db=db, plot_id=plot_id, user=current_user)
    return ApiResponse(
        data=_to_plot_response(plot),
        message="Plot details retrieved successfully"
    )

@router.put(
    "/plots/{plot_id}",
    response_model=ApiResponse[PlotResponse],
    summary="Update individual plot details"
)
def update_plot(
    plot_id: uuid.UUID,
    plot_in: PlotUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    plot = PlotService.update_plot(db=db, plot_id=plot_id, user=current_user, plot_in=plot_in)
    return ApiResponse(
        data=_to_plot_response(plot),
        message="Plot details updated successfully"
    )

@router.delete(
    "/plots/{plot_id}",
    response_model=MessageResponse,
    summary="Safely delete a plot"
)
def delete_plot(
    plot_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    PlotService.delete_plot(db=db, plot_id=plot_id, user=current_user)
    return MessageResponse(
        message=f"Plot '{plot_id}' was successfully deleted"
    )


# =========================================================================
# Real Weather & Data-Driven Crop Growth Endpoints
# =========================================================================

@router.get(
    "/farms/{farm_id}/weather",
    response_model=ApiResponse[FarmWeatherResponse],
    summary="Retrieve real-time weather and 7-day forecast for farm GPS coordinates"
)
def get_farm_weather(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    farm = FarmService.get_farm_by_id(db=db, farm_id=farm_id, user=current_user)
    props = _extract_farm_properties(farm)
    lat = props.get("latitude")
    lon = props.get("longitude")

    weather_data = WeatherService.get_farm_weather(lat, lon)
    return ApiResponse(
        data=FarmWeatherResponse(
            farm_id=farm.id,
            latitude=lat,
            longitude=lon,
            data_source=weather_data.get("data_source", "Open-Meteo Automated Weather API"),
            is_fallback=weather_data.get("is_fallback", False),
            current=weather_data.get("current", {}),
            forecast_days=weather_data.get("forecast_days", []),
            last_updated=weather_data.get("last_updated", "")
        ),
        message="Live farm weather telemetry retrieved successfully"
    )

@router.get(
    "/plots/{plot_id}/growth",
    response_model=ApiResponse[CropGrowthPredictionResponse],
    summary="Calculate GDD-based crop growth stage and predicted timeline for a plot"
)
def get_plot_growth_prediction(
    plot_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    plot = PlotService.get_plot_by_id(db=db, plot_id=plot_id, user=current_user)
    farm = FarmService.get_farm_by_id(db=db, farm_id=plot.farm_id, user=current_user)
    props = _extract_farm_properties(farm)

    prediction = GrowthPredictionService.calculate_plot_growth(
        plot_id=str(plot.id),
        plot_name=plot.name,
        crop_type=getattr(plot, "crop_type", None) or "Maize",
        crop_variety=getattr(plot, "crop_variety", None),
        planting_date=getattr(plot, "planting_date", None),
        latitude=props.get("latitude"),
        longitude=props.get("longitude"),
        irrigation_type=getattr(plot, "irrigation_type", None) or "Drip Irrigation",
        soil_type=plot.soil_type or "Medium Black Clay Loam"
    )
    return ApiResponse(
        data=CropGrowthPredictionResponse(**prediction),
        message="Data-driven crop growth prediction calculated successfully"
    )

@router.get(
    "/farms/{farm_id}/growth",
    response_model=ApiResponse[List[CropGrowthPredictionResponse]],
    summary="Calculate GDD-based growth stages for all plots on a farm"
)
def get_farm_plots_growth(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    farm = FarmService.get_farm_by_id(db=db, farm_id=farm_id, user=current_user)
    plots = PlotService.get_farm_plots(db=db, farm_id=farm_id, user=current_user)
    props = _extract_farm_properties(farm)
    lat = props.get("latitude")
    lon = props.get("longitude")

    results = []
    for plot in plots:
        pred = GrowthPredictionService.calculate_plot_growth(
            plot_id=str(plot.id),
            plot_name=plot.name,
            crop_type=getattr(plot, "crop_type", None) or "Maize",
            crop_variety=getattr(plot, "crop_variety", None),
            planting_date=getattr(plot, "planting_date", None),
            latitude=lat,
            longitude=lon,
            irrigation_type=getattr(plot, "irrigation_type", None) or "Drip Irrigation",
            soil_type=plot.soil_type or "Medium Black Clay Loam"
        )
        results.append(CropGrowthPredictionResponse(**pred))

    return ApiResponse(
        data=results,
        message=f"Growth predictions calculated for {len(results)} farm parcel(s)"
    )

@router.put(
    "/plots/{plot_id}/agriculture",
    response_model=ApiResponse[PlotResponse],
    summary="Update agricultural parameters (crop, variety, planting date, soil, irrigation)"
)
def update_plot_agriculture(
    plot_id: uuid.UUID,
    agri_in: PlotAgriculturalUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    plot = PlotService.get_plot_by_id(db=db, plot_id=plot_id, user=current_user)
    update_data = agri_in.model_dump(exclude_unset=True)

    for field, value in update_data.items():
        setattr(plot, field, value)

    db.commit()
    db.refresh(plot)
    return ApiResponse(
        data=_to_plot_response(plot),
        message="Agricultural parameters successfully updated"
    )

# -------------------------------------------------------------
# Smart Irrigation & Water Management Endpoints
# -------------------------------------------------------------
@router.get(
    "/farms/{farm_id}/irrigation",
    response_model=ApiResponse[FarmIrrigationPlanResponse],
    summary="Get integrated FAO-56 smart irrigation plan for all fields on a farm"
)
def get_farm_irrigation_plan(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    plan = IrrigationService.get_farm_irrigation_plan(db=db, farm_id=farm_id, current_user=current_user)
    return ApiResponse(
        data=plan,
        message=f"Smart irrigation plan generated successfully for farm '{plan.farm_name}'"
    )

@router.get(
    "/farms/{farm_id}/plots/{plot_id}/irrigation",
    response_model=ApiResponse[FieldIrrigationRecommendation],
    summary="Get detailed FAO-56 irrigation requirement and timing for a specific plot"
)
def get_plot_irrigation_recommendation(
    farm_id: uuid.UUID,
    plot_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    rec = IrrigationService.get_plot_irrigation(db=db, farm_id=farm_id, plot_id=plot_id, current_user=current_user)
    return ApiResponse(
        data=rec,
        message=f"Irrigation recommendation calculated for parcel '{rec.plot_name}'"
    )

@router.post(
    "/farms/{farm_id}/plots/{plot_id}/irrigation/record",
    response_model=ApiResponse[IrrigationRecordResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Log a completed irrigation event for a plot"
)
def log_plot_irrigation_event(
    farm_id: uuid.UUID,
    plot_id: uuid.UUID,
    payload: IrrigationRecordCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    record = IrrigationService.log_irrigation_record(
        db=db,
        farm_id=farm_id,
        plot_id=plot_id,
        payload=payload,
        current_user=current_user
    )
    return ApiResponse(
        data=record,
        message="Irrigation event logged and soil moisture state updated"
    )

@router.get(
    "/farms/{farm_id}/plots/{plot_id}/irrigation/history",
    response_model=ApiResponse[List[IrrigationRecordResponse]],
    summary="Fetch past irrigation records for a plot"
)
def get_plot_irrigation_history(
    farm_id: uuid.UUID,
    plot_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    records = IrrigationService.get_irrigation_history(
        db=db,
        farm_id=farm_id,
        plot_id=plot_id,
        current_user=current_user
    )
    return ApiResponse(
        data=records,
        message=f"Retrieved {len(records)} irrigation record(s) for parcel"
    )

@router.get(
    "/farms/{farm_id}/irrigation/history",
    response_model=ApiResponse[List[IrrigationRecordResponse]],
    summary="Fetch past irrigation records across all farm parcels"
)
def get_farm_irrigation_history(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    records = IrrigationService.get_irrigation_history(
        db=db,
        farm_id=farm_id,
        plot_id=None,
        current_user=current_user
    )
    return ApiResponse(
        data=records,
        message=f"Retrieved {len(records)} irrigation record(s) for farm"
    )

@router.get(
    "/farms/{farm_id}/equipment/active",
    response_model=ApiResponse[FarmActiveEquipmentResponse],
    summary="Get active equipment bookings for farm within current rental window"
)
def get_farm_active_equipment(
    farm_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    active_eq = IrrigationService.get_farm_active_equipment(
        db=db,
        farm_id=farm_id,
        current_user=current_user
    )
    return ApiResponse(
        data=active_eq,
        message=f"Found {len(active_eq.active_equipment)} active rented machinery"
    )

