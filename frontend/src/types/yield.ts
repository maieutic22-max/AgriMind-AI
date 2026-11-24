/**
 * TypeScript Interfaces for Crop Yield Prediction
 * Module: Crop Yield Prediction (Member 2)
 * Aligns strictly with FastAPI backend schemas in backend/app/schemas/yield_prediction.py.
 */

export interface CropYieldPredictRequest {
  crop: string;
  state: string;
  season: string;
  crop_year: number;
  annual_rainfall: number;
  fertilizer_rate_kg_ha: number;
  pesticide_rate_kg_ha: number;
}

export interface YieldInputsSummary {
  crop: string;
  state: string;
  season: string;
  crop_year: number;
  annual_rainfall_mm: number;
  fertilizer_rate_kg_ha: number;
  pesticide_rate_kg_ha: number;
}

export interface CropYieldData {
  crop: string;
  state: string;
  season: string;
  crop_year: number;
  predicted_yield: number;
  unit: string;
  model_name: string;
  model_version: string;
  domain_status: 'in_domain' | 'out_of_domain' | string;
  warnings: string[];
  interpretation: string;
  timing_limitation: string;
  inputs_summary: YieldInputsSummary;
}

export interface CropYieldResponse {
  status: string;
  data: CropYieldData;
  meta: {
    timestamp: string;
    version: string;
    target_variable: string;
    leakage_prevention: string;
    model_type: string;
    [key: string]: any;
  };
}

export interface NumericalRange {
  min: number;
  typical_mean?: number;
  max: number;
}

export interface SupportedFeaturesResponse {
  total_crops: number;
  crops: string[];
  total_states: number;
  states: string[];
  seasons: string[];
  numerical_ranges: {
    annual_rainfall_mm: NumericalRange;
    fertilizer_rate_kg_ha: NumericalRange;
    pesticide_rate_kg_ha: NumericalRange;
    crop_year: NumericalRange;
    [key: string]: NumericalRange;
  };
}
