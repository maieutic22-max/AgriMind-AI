export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: 'FARMER' | 'EQUIPMENT_PROVIDER' | 'FPO_ADMIN' | 'ADMIN';
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export interface DatabaseHealth {
  status: 'connected' | 'disconnected';
  message: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  database: DatabaseHealth;
  timestamp: string;
}

export interface ModuleInfo {
  id: string;
  name: string;
  lead_member: string;
  deliverables_count: number;
  status: string;
}

export interface SystemInfoResponse {
  service: string;
  version: string;
  environment: string;
  architecture: string;
  core_capabilities_count: number;
  implementation_deliverables_count: number;
  modules: ModuleInfo[];
}

export interface FarmOverview {
  name: string;
  location: string;
  totalAcres: number;
  fieldsCount: number;
  activeCrops: string[];
}

export type CropType =
  | 'Maize'
  | 'Soybean'
  | 'Rice'
  | 'Wheat'
  | 'Sugarcane'
  | 'Cotton'
  | 'Groundnut'
  | 'Tomato'
  | 'Vegetables'
  | 'Fallow';

export type GrowthStage =
  | 'Preparation'
  | 'Seedling'
  | 'Vegetative'
  | 'Flowering'
  | 'Maturity'
  | 'Harvested';

export interface Plot {
  id: string;
  farm_id: string;
  name: string;
  area_acres: number;
  soil_type?: string | null;
  crop_type?: CropType | string;
  crop_variety?: string | null;
  growth_stage?: GrowthStage | string;
  planting_date?: string | null;
  expected_harvest_date?: string | null;
  soil_ph?: number | null;
  nitrogen_ratio?: number | null;
  phosphorus_ratio?: number | null;
  potassium_ratio?: number | null;
  irrigation_type?: string | null;
  irrigation_schedule?: string | null;
  soil_moisture?: number;
  soil_moisture_pct?: number | null;
  pump_discharge_lph?: number | null;
  last_irrigated_at?: string | null;
  rotation_deg?: number | null;
  row_spacing_m?: number | null;
  row_direction_deg?: number | null;
  health_score?: number;
  polygon_coords?: unknown;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export interface FarmWeatherCurrent {
  temperature: number;
  humidity_pct: number;
  precipitation_mm: number;
  wind_speed_kmh: number;
  condition: string;
}

export interface DailyForecast {
  date: string;
  temperature_max: number;
  temperature_min: number;
  precipitation_mm: number;
  rain_probability_pct: number;
  weather_condition: string;
}

export interface FarmWeatherResponse {
  farm_id: string;
  latitude?: number | null;
  longitude?: number | null;
  data_source: string;
  is_fallback: boolean;
  current: FarmWeatherCurrent;
  forecast_days: DailyForecast[];
  last_updated: string;
}

export interface TimelineMilestone {
  stage_index: number;
  stage_name: string;
  visual_stage: GrowthStage;
  day_number: number;
  calendar_date: string;
  gdd_required: number;
  is_completed: boolean;
  is_current: boolean;
  timing_tier?: 'HISTORICAL' | 'CURRENT' | 'PROJECTED';
}

export interface AgronomicInsightItem {
  category: string;
  severity: 'info' | 'normal' | 'warning' | 'caution' | 'favorable' | string;
  title: string;
  description: string;
}

export interface CropGrowthPrediction {
  plot_id: string;
  plot_name: string;
  crop_type: string;
  is_available?: boolean;
  is_illustrative_3d?: boolean;
  unavailability_reason?: string | null;
  crop_variety: string;
  scientific_name: string;
  planting_date: string;
  has_real_planting_date: boolean;
  days_after_planting: number;
  thermal_parameters: {
    base_temperature_c: number;
    upper_temperature_c: number;
    accumulated_gdd: number;
    historical_gdd?: number;
    historical_days_analyzed?: number;
    required_maturity_gdd: number;
    daily_gdd_rate: number;
    forecast_7d_gdd?: number;
  };
  growth_progress_pct: number;
  current_growth_stage: string;
  visual_3d_stage: GrowthStage;
  stage_description: string;
  predicted_milestone_dates: Record<string, string>;
  harvest_window: {
    start_date: string;
    end_date: string;
    days_until_harvest?: number;
    total_crop_duration_days: number;
  };
  timeline_milestones: TimelineMilestone[];
  weather_summary: {
    temperature: number;
    condition: string;
    humidity: number;
    precipitation_mm?: number;
    wind_speed_kmh?: number;
    data_source: string;
    is_fallback: boolean;
  };
  data_sources?: {
    historical_weather_source?: string;
    historical_days_count?: number;
    is_historical_fallback?: boolean;
    forecast_weather_source?: string;
    phenology_model_reference?: string;
    confidence_tier?: string;
  };
  agronomic_insights: AgronomicInsightItem[];
  transparency: {
    methodology: string;
    agronomic_reference: string;
    disclaimer: string;
  };
}

export interface PlotAgriculturalInput {
  crop_type?: CropType | string;
  crop_variety?: string;
  planting_date?: string;
  soil_type?: string;
  soil_ph?: number;
  nitrogen_ratio?: number;
  phosphorus_ratio?: number;
  potassium_ratio?: number;
  irrigation_type?: string;
  irrigation_schedule?: string;
  soil_moisture_pct?: number;
  pump_discharge_lph?: number;
  last_irrigated_at?: string;
}

export interface ReverseGeocodeResult {
  latitude: number;
  longitude: number;
  state?: string | null;
  district?: string | null;
  village?: string | null;
  address?: string | null;
  full_name?: string | null;
  postcode?: string | null;
  country?: string | null;
}

export interface Farm {
  id: string;
  user_id: string;
  name: string;
  location_name: string;
  state?: string | null;
  district?: string | null;
  village?: string | null;
  address?: string | null;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  total_acres: number;
  total_area?: number | null;
  area_unit?: 'acres' | 'hectares';
  boundary_geojson?: Record<string, unknown> | null;
  layout_config?: Record<string, unknown> | null;
  plots_count: number;
  is_gps_verified?: boolean;
  is_location_consistent?: boolean;
  location_inconsistency_note?: string | null;
  plots?: Plot[];
  created_at: string;
  updated_at: string;
}

export interface FarmCreateInput {
  name: string;
  location_name?: string;
  state?: string;
  district?: string;
  village?: string;
  address?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  total_acres?: number;
  total_area?: number;
  area_unit?: 'acres' | 'hectares';
  boundary_geojson?: Record<string, unknown>;
  plots?: Array<{
    name: string;
    area_acres: number;
    soil_type?: string;
    polygon_coords?: unknown;
    status?: string;
  }>;
}

export interface FarmUpdateInput {
  name?: string;
  location_name?: string;
  state?: string;
  district?: string;
  village?: string;
  address?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  total_acres?: number;
  total_area?: number;
  area_unit?: 'acres' | 'hectares';
  boundary_geojson?: Record<string, unknown>;
}

export interface PlotCreateInput {
  name: string;
  area_acres: number;
  soil_type?: string;
  polygon_coords?: unknown;
  status?: string;
}

// -------------------------------------------------------------
// What-If Simulator Types (Member 1 - Stage 1)
// -------------------------------------------------------------

export interface CostBreakdown {
  seed_cost: number;
  fertilizer_cost: number;
  pesticide_cost: number;
  labour_cost: number;
  irrigation_cost: number;
  machinery_cost: number;
  other_cost: number;
}

export interface WhatIfScenarioInput {
  farm_id: string;
  plot_id?: string | null;
  name: string;
  description?: string;
  crop_type: string;
  crop_variety?: string;
  area_acres: number;
  planting_date?: string;
  irrigation_type?: string;
  soil_type?: string;
  is_cost_per_acre: boolean;
  costs: CostBreakdown;
  expected_yield_per_acre?: number;
  expected_selling_price_per_qtl?: number;
  parameters?: Record<string, unknown>;
}

export interface WhatIfScenario {
  id: string;
  user_id: string;
  farm_id: string;
  plot_id?: string | null;
  name: string;
  description?: string;
  crop_type: string;
  crop_variety?: string;
  area_acres: number;
  planting_date?: string;
  irrigation_type?: string;
  soil_type?: string;
  is_cost_per_acre: boolean;
  costs: CostBreakdown;
  expected_yield_per_acre?: number;
  expected_selling_price_per_qtl?: number;
  baseline_snapshot?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
  calculated_metrics?: {
    total_expenses: number;
    cost_per_acre: number;
    total_yield_quintals?: number;
    expected_revenue?: number;
    revenue_per_acre?: number;
    net_profit?: number;
    is_profitable?: boolean;
    profit_per_acre?: number;
    roi_percentage?: number;
    breakeven_yield_per_acre?: number;
    breakeven_price_per_qtl?: number;
    cost_percentages?: Record<string, number>;
    calculation_source?: string;
  };
  agronomic_timeline?: {
    crop_name: string;
    scientific_name?: string;
    typical_duration_days: number;
    total_gdd_maturity: number;
    estimated_harvest_date?: string;
    stages?: Array<{
      name: string;
      visual_stage: string;
      gdd_min: number;
      gdd_max: number;
    }>;
  };
  ml_predictions?: Record<string, {
    status: string;
    value?: unknown;
    message: string;
    dependency?: string;
  }>;
  created_at?: string;
  updated_at?: string;
}

export interface FarmBaselineData {
  farm_id: string;
  farm_name: string;
  location_name: string;
  state?: string;
  district?: string;
  total_acres: number;
  plot_id?: string;
  plot_name?: string;
  plot_area_acres?: number;
  current_crop?: string;
  crop_variety?: string;
  soil_type?: string;
  irrigation_type?: string;
  planting_date?: string;
  latitude?: number;
  longitude?: number;
  financial_baseline: {
    has_recorded_expenses: boolean;
    total_farm_expenses: number;
    allocated_expenses: number;
    expense_count: number;
    categories: Record<string, number>;
    allocation_method: string;
    source: string;
  };
  agronomic_baseline: {
    crop_name: string;
    typical_duration_days: number;
    total_gdd_maturity: number;
    estimated_harvest_date?: string;
    stages?: Array<{
      name: string;
      visual_stage: string;
      gdd_min: number;
      gdd_max: number;
    }>;
  };
  weather_summary?: {
    location?: string;
    data_source?: string;
  };
  ml_predictions: Record<string, {
    status: string;
    message: string;
    dependency?: string;
  }>;
}

export interface ScenarioComparisonResult {
  baseline: FarmBaselineData;
  scenarios: WhatIfScenario[];
  differences: Array<{
    scenario_id: string;
    scenario_name: string;
    crop_type: string;
    delta_area_acres: number;
    delta_total_expenses_inr: number;
    delta_duration_days: number;
    delta_gdd_maturity: number;
    is_cost_higher: boolean;
    is_duration_longer: boolean;
  }>;
  economic_summary?: {
    highest_profit_scenario?: string;
    highest_profit_crop?: string;
    highest_net_profit?: number;
    profit_per_acre?: number;
    roi_percentage?: number;
  };
  transparency_notes: Record<string, string>;
}

export interface StageMilestone {
  stage_index: number;
  stage_name: string;
  visual_stage: string;
  gdd_min: number;
  gdd_max: number;
  start_day?: number;
  end_day?: number;
  estimated_start_date: string;
  estimated_end_date: string;
  duration_days: number;
  is_completed: boolean;
  is_current: boolean;
  timing_tier: 'HISTORICAL_OBSERVED' | 'LIVE_OBSERVED' | 'ATMOSPHERIC_FORECAST' | 'CLIMATOLOGICAL_PROJECTION' | string;
  desc: string;
  agronomic_focus?: string | null;
}

export interface HarvestWindow {
  start_date: string;
  end_date: string;
  days_until_harvest: number;
  total_crop_duration_days: number;
  harvest_readiness: 'PENDING_SOWING' | 'GROWING' | 'HARVEST_WINDOW_ACTIVE' | string;
}

export interface ScenarioSimulationResult {
  scenario_id?: string | null;
  scenario_name?: string | null;
  farm_id?: string | null;
  plot_id?: string | null;
  crop_type: string;
  crop_variety?: string | null;
  scientific_name: string;
  planting_date: string;
  has_real_planting_date: boolean;
  days_after_planting: number;
  days_until_planting: number;
  growth_status: 'PLANNED_PRE_SOWING' | 'ACTIVE_GROWTH' | 'HARVEST_READY' | 'SOWING_TODAY' | string;
  thermal_parameters: {
    base_temperature_c: number;
    upper_temperature_c: number;
    accumulated_gdd: number;
    historical_gdd: number;
    today_estimated_gdd?: number;
    today_gdd_status?: string;
    historical_days_analyzed: number;
    required_maturity_gdd: number;
    daily_gdd_rate: number;
    forecast_7d_gdd: number;
    gdd_calculation_method?: string;
    water_stress_factor?: number;
    soil_factor?: number;
    combined_stress_factor?: number;
    water_condition_summary?: string;
    soil_condition_summary?: string;
    water_stress_status?: string;
    soil_moisture_status?: string;
  };
  growth_progress_pct: number;
  current_growth_stage: string;
  visual_3d_stage: GrowthStage | string;
  stage_description: string;
  harvest_window: HarvestWindow;
  timeline_milestones: StageMilestone[];
  weather_summary: {
    temperature: number;
    condition: string;
    humidity: number;
    precipitation_mm?: number;
    wind_speed_kmh?: number;
    data_source: string;
    is_fallback: boolean;
  };
  weather_coverage: {
    historical_source?: string;
    historical_days?: number;
    forecast_source?: string;
    forecast_days?: number;
    projection_method?: string;
    is_fallback?: boolean;
    fallback_reason?: string | null;
  };
  warnings: string[];
  assumptions: string[];
  data_sources: {
    phenology_model_reference: string;
    is_provisional: boolean;
    confidence_tier: string;
  };
  ml_predictions: Record<string, {
    status: string;
    message: string;
    dependency?: string;
  }>;
  three_d_preview_payload: {
    crop_type: string;
    visual_3d_stage: GrowthStage | string;
    current_growth_stage: string;
    progress_pct: number;
    accumulated_gdd: number;
    required_maturity_gdd: number;
    days_after_planting: number;
    days_until_harvest: number;
    growth_status: string;
    has_native_3d_asset: boolean;
    asset_fallback_note?: string | null;
    is_hypothetical_simulation: boolean;
    simulation_disclaimer: string;
  };
}

export interface ScenarioSimulationInput {
  farm_id: string;
  plot_id?: string;
  scenario_id?: string;
  crop_type: string;
  crop_variety?: string;
  planting_date?: string;
  area_acres?: number;
  irrigation_type?: string;
  soil_type?: string;
}

export interface ScenarioGrowthComparisonResult {
  baseline_crop: string;
  baseline_stage: string;
  baseline_harvest_start?: string | null;
  baseline_duration_days?: number | null;
  scenario_simulations: ScenarioSimulationResult[];
  timeline_comparison: Array<{
    scenario_id?: string;
    scenario_name?: string;
    crop_type: string;
    planting_date: string;
    growth_status: string;
    current_growth_stage: string;
    visual_3d_stage: string;
    accumulated_gdd: number;
    required_maturity_gdd: number;
    progress_pct: number;
    days_after_planting: number;
    days_until_planting: number;
    daily_gdd_rate: number;
  }>;
  harvest_comparison: Array<{
    scenario_id?: string;
    scenario_name?: string;
    crop_type: string;
    harvest_start_date: string;
    harvest_end_date: string;
    days_until_harvest: number;
    total_crop_duration_days: number;
    duration_delta_vs_baseline_days: number;
    harvest_delta_summary: string;
  }>;
  transparency_notes: Record<string, string>;
}

// -------------------------------------------------------------
// Smart Irrigation & Equipment Types
// -------------------------------------------------------------
export type IrrigationStatus =
  | 'IRRIGATION_REQUIRED'
  | 'IRRIGATION_RECOMMENDED_SOON'
  | 'SUFFICIENT_MOISTURE'
  | 'INITIAL_ESTIMATE_LOW_CONFIDENCE'
  | 'RAINFALL_EXPECTED'
  | 'INSUFFICIENT_DATA';

export type IrrigationUrgency = 'CRITICAL' | 'MODERATE' | 'LOW' | 'NONE';

export interface FieldIrrigationRecommendation {
  plot_id: string;
  plot_name: string;
  crop_type: string;
  crop_variety?: string | null;
  growth_stage: string;
  visual_3d_stage: string;
  soil_type: string;
  area_acres: number;
  irrigation_type: string;
  status: IrrigationStatus;
  urgency: IrrigationUrgency;
  confidence_level?: 'HIGH' | 'MEDIUM' | 'LOW_ASSUMED_BASELINE' | 'INSUFFICIENT_DATA';
  data_provenance?: 'MEASURED_SOIL_TELEMETRY' | 'CALCULATED_WATER_BALANCE' | 'ASSUMED_BASELINE_INITIALIZATION' | 'MISSING_CROP_TYPE';
  is_available?: boolean;
  et0_mm_day: number;
  kc: number;
  etc_mm_day: number;
  effective_rainfall_mm: number;
  forecast_rain_next_48h_mm: number;
  current_depletion_mm: number;
  raw_mm: number;
  taw_mm: number;
  rooting_depth_m: number;
  application_efficiency_pct: number;
  net_irrigation_req_mm: number;
  gross_irrigation_req_mm: number;
  gross_irrigation_req_litres: number;
  recommended_timing: string;
  pump_discharge_lph?: number | null;
  pump_duration_hours?: number | null;
  pump_duration_minutes?: number | null;
  next_assessment_hours: number;
  deficit_or_surplus_litres: number;
  soil_moisture_pct?: number | null;
  last_irrigated_at?: string | null;
  calculation_notes: string[];
}

export interface FarmIrrigationPlan {
  farm_id: string;
  farm_name: string;
  generated_at: string;
  total_farm_water_req_litres: number;
  total_irrigable_acres: number;
  summary: {
    total_fields: number;
    irrigation_required_count: number;
    irrigation_recommended_soon_count: number;
    sufficient_moisture_count: number;
    rainfall_expected_count: number;
    recommended_timing_window: string;
  };
  fields: FieldIrrigationRecommendation[];
  weather_summary: {
    current_temp?: number;
    current_humidity?: number;
    condition?: string;
    forecast_rain_48h_mm: number;
    data_source?: string;
    is_fallback?: boolean;
  };
}

export interface IrrigationRecordCreate {
  water_applied_litres?: number;
  water_applied_mm?: number;
  duration_minutes?: number;
  irrigation_method?: string;
  source?: string;
  applied_at?: string;
  notes?: string;
  soil_moisture_before?: number;
  soil_moisture_after?: number;
}

export interface IrrigationRecord {
  id: string;
  field_id: string;
  farm_id: string;
  water_applied_litres?: number | null;
  water_applied_mm?: number | null;
  duration_minutes?: number | null;
  irrigation_method?: string | null;
  source: string;
  applied_at: string;
  notes?: string | null;
  soil_moisture_before?: number | null;
  soil_moisture_after?: number | null;
  created_at: string;
}

export interface ActiveEquipmentItem {
  booking_id: string;
  equipment_id: string;
  name: string;
  category: string;
  brand?: string | null;
  model_name?: string | null;
  image_url?: string | null;
  start_date: string;
  end_date: string;
  status: string;
  payment_status: string;
}

export interface FarmActiveEquipment {
  farm_id: string;
  active_equipment: ActiveEquipmentItem[];
}

// -------------------------------------------------------------
// Farm Layout Editor & Spatial Engine Interfaces
// -------------------------------------------------------------
export interface PlacedAsset {
  id: string;
  type: string;
  name?: string;
  position: [number, number, number] | [number, number];
  rotation?: number | [number, number, number];
  scale?: number | [number, number, number];
  metadata?: Record<string, unknown>;
}

export interface PlotLayoutItem {
  id?: string;
  name: string;
  area_acres?: number;
  crop_type?: string;
  crop_variety?: string | null;
  planting_date?: string | null;
  irrigation_type?: string | null;
  polygon_coords: unknown;
  rotation_deg?: number;
  row_spacing_m?: number;
  row_direction_deg?: number;
}

export interface SpatialErrorItem {
  code: string;
  message: string;
  entity_type: string;
  entity_id?: string | null;
  conflicting_entity_id?: string | null;
  details?: Record<string, unknown>;
}

export interface SpatialValidationResult {
  is_valid: boolean;
  errors: SpatialErrorItem[];
  warnings: string[];
}

export interface FarmLayoutResponse {
  farm_id: string;
  farm_name: string;
  boundary_geojson?: Record<string, unknown> | null;
  placed_assets: PlacedAsset[];
  plots: Plot[];
  validation: SpatialValidationResult;
}

export interface FarmLayoutUpdateRequest {
  placed_assets: PlacedAsset[];
  plots?: PlotLayoutItem[];
  boundary_geojson?: Record<string, unknown> | null;
  roads?: unknown[];
  pipelines?: unknown[];
  fences?: unknown[];
}

// Re-export Member 3 module types
export * from './finance';
export * from './profitability';
export * from './market';
export * from './fpo';
export * from './equipment';
export * from './crops';
export * from './labour';
export * from './harvest';
export * from './inventory';
export * from './forecast';
