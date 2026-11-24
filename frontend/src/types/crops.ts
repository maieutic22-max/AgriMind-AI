/**
 * Crop Intelligence TypeScript Interfaces
 * Module: Crop Intelligence (Member 2)
 * Aligns with backend /api/v1/crops/recommend schemas
 * Supports both Farmer Mode (Auto-Resolution) and Expert Mode (Manual Overrides)
 */

export interface CropRecommendationRequest {
  nitrogen?: number;
  phosphorus?: number;
  potassium?: number;
  temperature?: number;
  humidity?: number;
  ph?: number;
  rainfall?: number;
  district?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  soil_type?: string;
  farm_id?: string;
  field_id?: string;
}

export type SuitabilityTier =
  | 'High Suitability'
  | 'Moderate Suitability'
  | 'Low Suitability'
  | 'Not Recommended';

export interface CropSuitabilityItem {
  rank: number;
  crop_id: string;
  crop_name: string;
  model_score: number;
  model_score_percentage: number;
  confidence_score: number;
  confidence_percentage: number;
  suitability: SuitabilityTier | string;
  is_tied: boolean;
  agronomic_reason: string;
  model_score_note: string;
}

export interface CropRecommendationData {
  recommendation_id: string;
  evaluated_at: string;
  model_name: string;
  model_version: string;
  resolution_mode?: 'auto_resolved' | 'manual_override' | string;
  resolved_sources?: Record<string, string>;
  input_parameters: {
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    temperature: number;
    humidity: number;
    ph: number;
    rainfall: number;
  };
  top_crop: CropSuitabilityItem;
  top_3_recommendations: CropSuitabilityItem[];
  top_5_recommendations: CropSuitabilityItem[];
}

export interface CropRecommendationResponse {
  status: 'success' | 'error';
  data: CropRecommendationData;
  meta: {
    timestamp: string;
    version: string;
    model_type: string;
    features_evaluated: string[];
    suitability_thresholds?: Record<string, string>;
  };
}

export interface DistrictItem {
  id: string;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  primary_soil: string;
}

export interface SoilTypeItem {
  id: string;
  name: string;
  description: string;
  texture: string;
}

export interface LocationsAndSoilsResponse {
  districts: DistrictItem[];
  soil_types: SoilTypeItem[];
}

export interface WeatherPreviewRequest {
  district?: string;
  latitude?: number;
  longitude?: number;
}

export interface WeatherPreviewResponse {
  status: string;
  temperature: number;
  humidity: number;
  rainfall: number;
  source: string;
  district: string;
  state: string;
  is_live_api: boolean;
}
