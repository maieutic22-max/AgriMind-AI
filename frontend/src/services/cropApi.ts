/**
 * Crop Intelligence API Service
 * Module: Crop Intelligence (Member 2)
 * Connects to FastAPI endpoint POST /api/v1/crops/recommend
 */

import { apiClient } from './api';
import {
  CropRecommendationRequest,
  CropRecommendationResponse
} from '../types/crops';

export const cropApi = {
  /**
   * Submits soil chemistry and micro-climatic parameters to the trained Random Forest model.
   * Returns ranked recommendations, suitability tiers, and grounded agronomic rationale.
   */
  async recommendCrops(
    params: CropRecommendationRequest
  ): Promise<CropRecommendationResponse> {
    const payload = {
      nitrogen: Number(params.nitrogen),
      phosphorus: Number(params.phosphorus),
      potassium: Number(params.potassium),
      temperature: Number(params.temperature),
      humidity: Number(params.humidity),
      ph: Number(params.ph),
      rainfall: Number(params.rainfall),
      ...(params.farm_id ? { farm_id: params.farm_id } : {}),
      ...(params.field_id ? { field_id: params.field_id } : {})
    };

    const response = await apiClient.post<CropRecommendationResponse>(
      '/crops/recommend',
      payload
    );
    return response.data;
  }
};
