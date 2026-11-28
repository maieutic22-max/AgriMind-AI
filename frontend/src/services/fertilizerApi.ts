/**
 * Fertilizer Recommendation API Service
 * Module: Fertilizer Recommendation Engine (Member 2 - Stage 21)
 * Connects to FastAPI backend endpoints:
 * - GET  /api/v1/fertilizer/supported-crops (Grade A STCR crops, calibration bounds, soil methods)
 * - POST /api/v1/fertilizer/recommend (STCR nutrient demand, product allocation, split schedule)
 */

import { apiClient } from './api';
import {
  FertilizerRecommendationRequest,
  FertilizerRecommendationResponse,
  SupportedFertilizerCropsResponse,
} from '../types/fertilizer';

export const fertilizerApi = {
  /**
   * Retrieves verified Grade A STCR crops, regional calibration ranges,
   * required extractant methods (Bray-1 vs Olsen), and commercial fertilizer strategies.
   */
  async getSupportedCrops(): Promise<SupportedFertilizerCropsResponse> {
    const response = await apiClient.get<SupportedFertilizerCropsResponse>('/fertilizer/supported-crops');
    return response.data;
  },

  /**
   * Submits soil test values, analytical extractants, target yield, and strategy
   * to calculate STCR nutrient requirements, commercial product doses, and split application schedules.
   */
  async recommendFertilizer(
    params: FertilizerRecommendationRequest
  ): Promise<FertilizerRecommendationResponse> {
    const payload: Record<string, any> = {
      crop: params.crop.trim(),
      state: params.state.trim(),
      target_yield_t_ha: Number(params.target_yield_t_ha),
      soil_nitrogen_kgha: Number(params.soil_nitrogen_kgha),
      soil_phosphorus_kgha: Number(params.soil_phosphorus_kgha),
      soil_potassium_kgha: Number(params.soil_potassium_kgha),
      nitrogen_method: params.nitrogen_method,
      phosphorus_method: params.phosphorus_method,
      potassium_method: params.potassium_method,
      fym_applied_t_ha: Number(params.fym_applied_t_ha ?? 0),
      strategy: params.strategy,
    };

    if (params.zone) {
      payload.zone = params.zone.trim();
    }
    if (params.soil_type) {
      payload.soil_type = params.soil_type.trim();
    }
    if (params.strategy === 'NPK_COMPLEX' && params.complex_product_id) {
      payload.complex_product_id = params.complex_product_id.trim();
    } else {
      payload.complex_product_id = null;
    }

    const response = await apiClient.post<FertilizerRecommendationResponse>(
      '/fertilizer/recommend',
      payload
    );
    return response.data;
  },
};
