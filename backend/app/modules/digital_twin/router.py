import uuid
from typing import List
from fastapi import APIRouter, Depends, status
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
    PlotCreate,
    PlotUpdate,
    PlotAgriculturalUpdate,
    PlotResponse,
    FarmWeatherResponse,
    CropGrowthPredictionResponse,
)
from app.modules.digital_twin.farm_service import FarmService
from app.modules.digital_twin.plot_service import PlotService
from app.modules.digital_twin.weather_service import WeatherService
from app.modules.digital_twin.growth_service import GrowthPredictionService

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
        polygon_coords=plot.polygon_coords,
        status=plot.status,
        created_at=plot.created_at,
        updated_at=plot.updated_at
    )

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
        created_at=farm.created_at,
        updated_at=farm.updated_at
    )

def _to_farm_detail_response(farm) -> FarmDetailResponse:
    plots = [_to_plot_response(p) for p in (farm.fields or [])]
    props = _extract_farm_properties(farm)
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

