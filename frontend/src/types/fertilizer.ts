/**
 * TypeScript Interfaces for Fertilizer Recommendation Engine
 * Module: Fertilizer Recommendation Engine (Member 2 - Stage 21)
 * Aligns strictly with FastAPI backend schemas in:
 * - backend/app/schemas/fertilizer.py
 * - backend/app/schemas/fertilizer_products.py
 */

export type FertilizerStrategy = 'DAP_UREA_MOP' | 'SSP_UREA_MOP' | 'NPK_COMPLEX';

export type PhosphorusMethod = 'bray_p1' | 'olsen_p';
export type NitrogenMethod = 'kmno4_n';
export type PotassiumMethod = 'nh4oac_k';

export type NutrientDispositionStatus =
  | 'APPLICATION_REQUIRED'
  | 'CALCULATED_ZERO_DOSE'
  | 'UNCALIBRATED_EXTRAPOLATION';

export interface NutrientRequirementItem {
  nutrient: string;
  recommended_dose_kgha: number;
  raw_calculated_dose_kgha: number;
  status: NutrientDispositionStatus;
  status_message: string;
  soil_test_value_kgha: number;
  soil_test_method: string;
  calibration_envelope_kgha: [number, number];
}

export interface FertilizerNutrientResponse {
  crop: string;
  equation_id: string;
  state: string;
  zone: string;
  soil_order: string;
  target_yield_t_ha: number;
  target_yield_q_ha: number;
  fym_applied_t_ha: number;
  fym_effective_om_input: number;
  fym_effective_unit: string;
  nitrogen: NutrientRequirementItem;
  phosphorus: NutrientRequirementItem;
  potassium: NutrientRequirementItem;
  warnings: string[];
  citation: string;
}

export interface ProductAllocationItem {
  product_id: string;
  product_name: string;
  grade: string;
  quantity_kg_ha: number;
  n_supplied_kg_ha: number;
  p2o5_supplied_kg_ha: number;
  k2o_supplied_kg_ha: number;
}

export interface NutrientBalance {
  target_kg_ha: number;
  supplied_kg_ha: number;
  balance_kg_ha: number;
  status: 'BALANCED' | 'SURPLUS' | 'DEFICIT' | string;
}

export interface ProductOptimizationResult {
  strategy: FertilizerStrategy;
  products: ProductAllocationItem[];
  total_product_quantity_kg_ha: number;
  n_balance: NutrientBalance;
  p2o5_balance: NutrientBalance;
  k2o_balance: NutrientBalance;
  advisories: string[];
}

export interface ScheduleSplitStage {
  stage_name: string;
  timing: string;
  timing_das: number;
  products: ProductAllocationItem[];
  total_stage_quantity_kg_ha: number;
  n_supplied_kg_ha: number;
  p2o5_supplied_kg_ha: number;
  k2o_supplied_kg_ha: number;
}

export interface CropApplicationSchedule {
  crop_name: string;
  is_schedule_available: boolean;
  recommendation_source: string;
  stages: ScheduleSplitStage[];
  total_scheduled_product_kg_ha: number;
  schedule_advisories: string[];
}

export interface FertilizerRecommendationRequest {
  crop: string;
  state: string;
  zone?: string | null;
  soil_type?: string | null;
  target_yield_t_ha: number;
  soil_nitrogen_kgha: number;
  soil_phosphorus_kgha: number;
  soil_potassium_kgha: number;
  nitrogen_method: NitrogenMethod;
  phosphorus_method: PhosphorusMethod;
  potassium_method: PotassiumMethod;
  fym_applied_t_ha?: number;
  strategy: FertilizerStrategy;
  complex_product_id?: string | null;
}

export interface FertilizerRecommendationResponse {
  success: boolean;
  crop: string;
  equation_id: string;
  state: string;
  zone: string;
  soil_order: string;
  target_yield_t_ha: number;
  target_yield_q_ha: number;
  fym_applied_t_ha: number;
  stcr_nutrient_demand: FertilizerNutrientResponse;
  product_optimization: ProductOptimizationResult;
  application_schedule?: CropApplicationSchedule | null;
  advisories: string[];
  citation: string;
}

export interface SupportedCropItem {
  crop_name: string;
  equation_id: string;
  botanical_name: string;
  state: string;
  zone: string;
  soil_order: string;
  yield_range_t_ha: [number, number];
  yield_range_q_ha: [number, number];
  required_nitrogen_method: string;
  required_phosphorus_method: string;
  required_potassium_method: string;
  n_calibration_range_kgha: [number, number];
  p_calibration_range_kgha: [number, number];
  k_calibration_range_kgha: [number, number];
  supports_fym: boolean;
  citation: string;
}

export interface SupportedFertilizerCropsResponse {
  supported_crops: SupportedCropItem[];
  supported_strategies: string[];
  supported_products: string[];
  total_equations: number;
}
