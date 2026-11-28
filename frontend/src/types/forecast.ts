export interface HistoricalDataPoint {
  date: string;
  modal_price: number;
  min_price: number;
  max_price: number;
  arrival_tonnes: number;
}

export interface PredictedDataPoint {
  date: string;
  day_offset: number;
  predicted_modal: number;
  lower_bound_80: number;
  upper_bound_80: number;
  lower_bound_95: number;
  upper_bound_95: number;
  expected_arrival_index: number;
  trend_signal: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

export interface ModelEvaluationMetrics {
  model_name: string;
  model_type: string;
  model_description: string;
  train_points_count: number;
  test_points_count: number;
  mae: number;
  rmse: number;
  mape: number;
  directional_accuracy_pct: number;
  evaluation_method: string;
  tested_against: string;
  is_statistically_evaluated: boolean;
}

export interface HistoricalAnalysisResponse {
  commodity: string;
  variety: string;
  market: string;
  state: string;
  district: string;
  period_days: number;
  current_modal_price: number;
  period_high_price: number;
  period_low_price: number;
  period_avg_price: number;
  volatility_pct: number;
  net_change_pct: number;
  arrival_correlation: number;
  historical_points: HistoricalDataPoint[];
  data_source: string;
}

export interface PriceForecastRequest {
  commodity: string;
  market: string;
  horizon_days: number;
  model_type: string;
  state?: string;
  district?: string;
}

export interface PriceForecastResponse {
  id?: string;
  commodity: string;
  variety: string;
  market: string;
  district: string;
  state: string;
  generated_at: string;
  forecast_horizon_days: number;
  model_name: string;
  model_type: string;
  baseline_modal_price: number;
  predicted_modal_price: number;
  price_change: number;
  price_change_pct: number;
  predicted_trend: 'BULLISH_UPWARD' | 'BEARISH_DOWNWARD' | 'RANGE_BOUND_STABLE';
  confidence_score: number;
  recommendation: 'HOLD & STORE' | 'SELL IMMEDIATELY' | 'STAGGERED SELLING';
  actionable_advisory: string;
  optimal_selling_window: string;
  evaluation_metrics: ModelEvaluationMetrics;
  historical_series: HistoricalDataPoint[];
  forecast_series: PredictedDataPoint[];
  data_source: string;
  disclaimer: string;
}

export interface ForecastHistoryItem {
  id: string;
  commodity: string;
  variety: string;
  market: string;
  state: string;
  district: string;
  model_name: string;
  model_type: string;
  forecast_horizon_days: number;
  baseline_modal_price: number;
  predicted_modal_price: number;
  price_change_pct: number;
  predicted_trend: string;
  recommendation: string;
  mape: number;
  confidence_score: number;
  created_at: string;
  is_saved: boolean;
}

export interface ModelBenchmarkComparisonResponse {
  commodity: string;
  market: string;
  baseline_modal_price: number;
  models: ModelEvaluationMetrics[];
  recommended_model: string;
  evaluation_dataset: string;
}

export interface CommodityOption {
  name: string;
  icon: string;
  default_variety: string;
  primary_mandi: string;
  district: string;
  state: string;
}

export interface MandiOption {
  market: string;
  district: string;
  state: string;
  is_primary: boolean;
}

export interface ForecastMetadataResponse {
  commodities: CommodityOption[];
  mandis_by_commodity: Record<string, MandiOption[]>;
  models: {
    id: string;
    name: string;
    tag: string;
    description: string;
    is_default: boolean;
  }[];
  horizons: {
    days: number;
    label: string;
    description: string;
  }[];
  data_source: string;
  evaluation_standard: string;
}
