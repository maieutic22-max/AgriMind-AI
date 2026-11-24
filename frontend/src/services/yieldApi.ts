/**
 * Crop Yield Prediction API Service
 * Module: Crop Yield Prediction (Member 2)
 * Connects to FastAPI backend endpoints:
 * - POST /api/v1/yield/predict (Continuous crop yield estimation in t/ha)
 * - GET  /api/v1/yield/supported-features (Supported crops, states, seasons & numerical boundaries)
 */

import { apiClient } from './api';
import {
  CropYieldPredictRequest,
  CropYieldResponse,
  SupportedFeaturesResponse
} from '../types/yield';

export const yieldApi = {
  /**
   * Retrieves the supported crops, states, seasons, and typical empirical numerical ranges.
   */
  async getSupportedFeatures(): Promise<SupportedFeaturesResponse> {
    const response = await apiClient.get<SupportedFeaturesResponse>('/yield/supported-features');
    return response.data;
  },

  /**
   * Submits crop, state, season, year, rainfall, and application rates to the XGBoost regression model.
   * Production is strictly excluded to prevent data leakage.
   */
  async predictYield(params: CropYieldPredictRequest): Promise<CropYieldResponse> {
    const payload: CropYieldPredictRequest = {
      crop: params.crop.trim(),
      state: params.state.trim(),
      season: params.season.trim(),
      crop_year: Number(params.crop_year),
      annual_rainfall: Number(params.annual_rainfall),
      fertilizer_rate_kg_ha: Number(params.fertilizer_rate_kg_ha),
      pesticide_rate_kg_ha: Number(params.pesticide_rate_kg_ha)
    };

    const response = await apiClient.post<CropYieldResponse>('/yield/predict', payload);
    return response.data;
  }
};
