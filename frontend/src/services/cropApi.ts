/**
 * Crop Intelligence API Service
 * Module: Crop Intelligence (Member 2)
 * Connects to FastAPI endpoints:
 * - POST /api/v1/crops/recommend (Hybrid Farmer & Expert Recommendation)
 * - GET /api/v1/crops/locations-and-soils (District & Soil Profiles)
 * - POST /api/v1/crops/weather-preview (Live Agricultural Weather via Open-Meteo)
 */

import { apiClient } from './api';
import {
  CropRecommendationRequest,
  CropRecommendationResponse,
  LocationsAndSoilsResponse,
  WeatherPreviewRequest,
  WeatherPreviewResponse
} from '../types/crops';

export const cropApi = {
  /**
   * Submits parameters to the trained Random Forest recommendation engine.
   * In Farmer Mode, missing values are auto-resolved via Open-Meteo API and regional Soil Health Card data.
   */
  async recommendCrops(
    params: CropRecommendationRequest
  ): Promise<CropRecommendationResponse> {
    const payload: Record<string, any> = {};

    if (params.nitrogen !== undefined && params.nitrogen !== null && !isNaN(Number(params.nitrogen))) {
      payload.nitrogen = Number(params.nitrogen);
    }
    if (params.phosphorus !== undefined && params.phosphorus !== null && !isNaN(Number(params.phosphorus))) {
      payload.phosphorus = Number(params.phosphorus);
    }
    if (params.potassium !== undefined && params.potassium !== null && !isNaN(Number(params.potassium))) {
      payload.potassium = Number(params.potassium);
    }
    if (params.temperature !== undefined && params.temperature !== null && !isNaN(Number(params.temperature))) {
      payload.temperature = Number(params.temperature);
    }
    if (params.humidity !== undefined && params.humidity !== null && !isNaN(Number(params.humidity))) {
      payload.humidity = Number(params.humidity);
    }
    if (params.ph !== undefined && params.ph !== null && !isNaN(Number(params.ph))) {
      payload.ph = Number(params.ph);
    }
    if (params.rainfall !== undefined && params.rainfall !== null && !isNaN(Number(params.rainfall))) {
      payload.rainfall = Number(params.rainfall);
    }

    if (params.district) payload.district = params.district;
    if (params.state) payload.state = params.state;
    if (params.latitude !== undefined && params.latitude !== null) payload.latitude = Number(params.latitude);
    if (params.longitude !== undefined && params.longitude !== null) payload.longitude = Number(params.longitude);
    if (params.soil_type) payload.soil_type = params.soil_type;
    if (params.farm_id) payload.farm_id = params.farm_id;
    if (params.field_id) payload.field_id = params.field_id;

    const response = await apiClient.post<CropRecommendationResponse>(
      '/crops/recommend',
      payload
    );
    return response.data;
  },

  /**
   * Fetches supported districts with coordinates and visual soil classification types.
   */
  async getLocationsAndSoils(): Promise<LocationsAndSoilsResponse> {
    const response = await apiClient.get<LocationsAndSoilsResponse>(
      '/crops/locations-and-soils'
    );
    return response.data;
  },

  /**
   * Fetches real-time agricultural weather preview from Open-Meteo for a given district or coordinates.
   */
  async getWeatherPreview(
    params: WeatherPreviewRequest
  ): Promise<WeatherPreviewResponse> {
    const response = await apiClient.post<WeatherPreviewResponse>(
      '/crops/weather-preview',
      params
    );
    return response.data;
  }
};
