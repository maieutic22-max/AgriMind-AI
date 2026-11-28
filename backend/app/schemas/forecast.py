from typing import List, Optional, Dict
from pydantic import BaseModel, Field


class HistoricalDataPoint(BaseModel):
    date: str = Field(..., description="Date (YYYY-MM-DD)")
    modal_price: float = Field(..., ge=0, description="Modal price in ₹ / quintal")
    min_price: float = Field(..., ge=0, description="Minimum price in ₹ / quintal")
    max_price: float = Field(..., ge=0, description="Maximum price in ₹ / quintal")
    arrival_tonnes: float = Field(default=0.0, ge=0, description="Daily arrival quantity in Metric Tonnes")


class PredictedDataPoint(BaseModel):
    date: str = Field(..., description="Future date (YYYY-MM-DD)")
    day_offset: int = Field(..., ge=1, description="Day horizon index (t+1, t+2...)")
    predicted_modal: float = Field(..., ge=0, description="Point predicted modal price in ₹ / quintal")
    lower_bound_80: float = Field(..., ge=0, description="80% confidence interval lower bound")
    upper_bound_80: float = Field(..., ge=0, description="80% confidence interval upper bound")
    lower_bound_95: float = Field(..., ge=0, description="95% confidence interval lower bound")
    upper_bound_95: float = Field(..., ge=0, description="95% confidence interval upper bound")
    expected_arrival_index: float = Field(default=100.0, description="Expected relative arrival index benchmark (100 = average)")
    trend_signal: str = Field(default="NEUTRAL", description="BULLISH, BEARISH, or NEUTRAL")


class ModelEvaluationMetrics(BaseModel):
    model_name: str
    model_type: str  # holt_damped, arma_drift, ensemble
    model_description: str
    train_points_count: int
    test_points_count: int
    mae: float = Field(..., description="Mean Absolute Error in ₹ / quintal")
    rmse: float = Field(..., description="Root Mean Square Error in ₹ / quintal")
    mape: float = Field(..., description="Mean Absolute Percentage Error (%)")
    directional_accuracy_pct: float = Field(..., description="Directional sign accuracy (%)")
    evaluation_method: str = Field(default="14-day rolling walk-forward backtest on historical AGMARKNET daily modal prices")
    tested_against: str = Field(default="Actual verified AGMARKNET prices")
    is_statistically_evaluated: bool = True


class HistoricalAnalysisResponse(BaseModel):
    commodity: str
    variety: str
    market: str
    state: str
    district: str
    period_days: int
    current_modal_price: float
    period_high_price: float
    period_low_price: float
    period_avg_price: float
    volatility_pct: float
    net_change_pct: float
    arrival_correlation: float
    historical_points: List[HistoricalDataPoint]
    data_source: str = "Official AGMARKNET / Directorate of Marketing & Inspection (agmarknet.gov.in)"


class PriceForecastRequest(BaseModel):
    commodity: str = Field(..., description="Crop commodity (e.g. Maize, Soybean, Onion, Tomato, Wheat, Paddy, Groundnut, Cotton)")
    market: str = Field(..., description="Mandi APMC Yard name")
    horizon_days: int = Field(default=15, ge=7, le=30, description="Forecast horizon in days (7, 15, or 30)")
    model_type: str = Field(default="holt_damped", description="Forecasting model: 'holt_damped', 'arma_drift', or 'ensemble'")
    state: Optional[str] = Field(default=None, description="Optional state filter")
    district: Optional[str] = Field(default=None, description="Optional district filter")


class PriceForecastResponse(BaseModel):
    id: Optional[str] = None
    commodity: str
    variety: str
    market: str
    district: str
    state: str
    generated_at: str
    forecast_horizon_days: int
    model_name: str
    model_type: str
    baseline_modal_price: float
    predicted_modal_price: float
    price_change: float
    price_change_pct: float
    predicted_trend: str  # BULLISH_UPWARD, BEARISH_DOWNWARD, RANGE_BOUND_STABLE
    confidence_score: float
    recommendation: str  # HOLD & STORE, SELL IMMEDIATELY, STAGGERED SELLING
    actionable_advisory: str
    optimal_selling_window: str
    evaluation_metrics: ModelEvaluationMetrics
    historical_series: List[HistoricalDataPoint]
    forecast_series: List[PredictedDataPoint]
    data_source: str = "Official AGMARKNET / Directorate of Marketing & Inspection (agmarknet.gov.in)"
    disclaimer: str = (
        "Statistical Estimate: Predictions are projections generated using time-series models trained "
        "on historical AGMARKNET daily modal rates and market arrival patterns. Actual prices are subject "
        "to weather variations, logistics disruptions, and macroeconomic factors. Do not treat as financial guarantees."
    )


class ForecastHistoryItem(BaseModel):
    id: str
    commodity: str
    variety: str
    market: str
    state: str
    district: str
    model_name: str
    model_type: str
    forecast_horizon_days: int
    baseline_modal_price: float
    predicted_modal_price: float
    price_change_pct: float
    predicted_trend: str
    recommendation: str
    mape: float
    confidence_score: float
    created_at: str
    is_saved: bool = False


class ModelBenchmarkComparisonResponse(BaseModel):
    commodity: str
    market: str
    baseline_modal_price: float
    models: List[ModelEvaluationMetrics]
    recommended_model: str
    evaluation_dataset: str
