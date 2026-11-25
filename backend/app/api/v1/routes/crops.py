"""
FastAPI Routes for Crop Intelligence
Module: Crop Intelligence (Member 2)
Endpoints:
- POST /api/v1/crops/recommend: Hybrid ML inference (Farmer Mode auto-resolved & Expert Mode manual)
- GET /api/v1/crops/locations-and-soils: Supported districts, coordinates, and visual soil textures
- POST /api/v1/crops/weather-preview: Real-time agricultural weather preview via Open-Meteo
"""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from app.schemas.crops import (
    CropRecommendationRequest,
    CropRecommendationResponse,
    LocationsAndSoilsResponse,
    DistrictItem,
    SoilTypeItem,
    WeatherPreviewRequest,
    WeatherPreviewResponse
)
from app.modules.crop_intelligence.service import (
    CropRecommendationService,
    get_crop_recommendation_service,
    ModelLoadError
)
from app.modules.crop_intelligence.weather_service import WeatherResolverService
from app.modules.crop_intelligence.soil_service import SoilResolverService
from app.core.logging import logger

router = APIRouter(prefix="/crops", tags=["Crop Intelligence (Member 2)"])


@router.get(
    "/locations-and-soils",
    response_model=LocationsAndSoilsResponse,
    status_code=status.HTTP_200_OK,
    summary="List Supported Districts and Qualitative Soil Types",
    response_description="Districts with coordinates and soil baseline profiles, plus visual soil types."
)
def get_locations_and_soils() -> LocationsAndSoilsResponse:
    """
    Returns configured Indian agricultural districts with GPS centers, primary soil types,
    and visual qualitative soil options (Black, Red, Alluvial, Sandy, Clay Loam)
    for interactive farmer dropdown selection.
    """
    districts_dict = WeatherResolverService.get_supported_districts()
    soil_baselines = SoilResolverService.get_supported_districts()
    soil_types_dict = SoilResolverService.get_supported_soil_types()

    district_items: List[DistrictItem] = []
    for d_id, d_data in districts_dict.items():
        primary_soil = soil_baselines.get(d_id, {}).get("primary_soil", "alluvial")
        district_items.append(DistrictItem(
            id=d_id,
            name=d_id.title(),
            state=d_data.get("state", "India"),
            latitude=d_data.get("lat", 0.0),
            longitude=d_data.get("lon", 0.0),
            primary_soil=primary_soil
        ))

    # Sort districts alphabetically
    district_items.sort(key=lambda d: d.name)

    soil_items: List[SoilTypeItem] = []
    for s_id, s_data in soil_types_dict.items():
        soil_items.append(SoilTypeItem(
            id=s_id,
            name=s_data.get("name", s_id.title()),
            description=s_data.get("description", ""),
            texture=s_data.get("texture", "")
        ))

    return LocationsAndSoilsResponse(
        districts=district_items,
        soil_types=soil_items
    )


@router.post(
    "/weather-preview",
    response_model=WeatherPreviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Preview Real-Time Agricultural Weather for a Location",
    response_description="Live temperature, humidity, and rainfall normal for given district or coordinates."
)
def preview_weather(request: WeatherPreviewRequest) -> WeatherPreviewResponse:
    """
    Queries Open-Meteo live API (or regional agro-climatic normal fallback)
    for given GPS coordinates or district name, giving the farmer an instant weather preview.
    """
    try:
        weather_info = WeatherResolverService.resolve_weather(
            district=request.district,
            lat=request.latitude,
            lon=request.longitude
        )
        return WeatherPreviewResponse(
            status="success",
            temperature=weather_info["temperature"],
            humidity=weather_info["humidity"],
            rainfall=weather_info["rainfall"],
            source=weather_info["source"],
            district=weather_info["district"],
            state=weather_info["state"],
            is_live_api=weather_info["is_live_api"]
        )
    except Exception as e:
        logger.error(f"Weather preview error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"code": "WEATHER_PREVIEW_ERROR", "message": str(e)}
        )


@router.post(
    "/recommend",
    response_model=CropRecommendationResponse,
    status_code=status.HTTP_200_OK,
    summary="Evaluate Soil & Climate Parameters for ML Crop Recommendation",
    response_description="Ranked Top-3 and Top-5 recommended crops with confidence scores and agronomic rationale."
)
def recommend_crops(
    request: CropRecommendationRequest,
    service: CropRecommendationService = Depends(get_crop_recommendation_service)
) -> CropRecommendationResponse:
    """
    Submits soil N-P-K nutrient parameters, soil pH, ambient temperature, relative humidity,
    and precipitation to the trained Random Forest classifier.

    - **Farmer Mode (Auto-Resolution)**: Supply `district` or `latitude`/`longitude` + `soil_type`.
      Backend auto-fetches weather from Open-Meteo and resolves regional Soil Health Card nutrient medians.
    - **Expert Mode (Manual Override)**: Explicitly provide any or all numeric parameters (`nitrogen`,
      `phosphorus`, `potassium`, `temperature`, `humidity`, `ph`, `rainfall`).

    Returns:
    - Top recommended crop
    - Top-3 alternatives with probability scores
    - Top-5 alternatives with probability scores
    - Grounded agronomic rationale
    - Resolution transparency metadata (auto_resolved vs manual_override)
    """
    try:
        return service.recommend(request)
    except ModelLoadError as e:
        logger.error(f"Crop model unavailable: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "MODEL_UNAVAILABLE",
                "message": str(e)
            }
        )
    except Exception as e:
        logger.error(f"Crop recommendation inference error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "INFERENCE_ERROR",
                "message": "An error occurred during crop recommendation inference.",
                "details": [str(e)]
            }
        )
