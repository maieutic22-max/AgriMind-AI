import uuid
from datetime import datetime, date
from sqlalchemy import Column, String, Float, Integer, DateTime, Date, Text, JSON, Boolean
from sqlalchemy.dialects.postgresql import UUID

from app.database.base import Base, TimestampMixin


class PriceForecastRecord(Base, TimestampMixin):
    """
    Agricultural Commodity Price Forecast & Evaluation Record.
    Captures model predictions, walk-forward evaluation metrics,
    confidence intervals, and actionable farmer advisories.
    """
    __tablename__ = "price_forecast_records"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    commodity = Column(String(100), nullable=False, index=True)  # e.g. Maize, Soybean, Onion, Tomato
    variety = Column(String(100), nullable=False, default="Standard / Hybrid")
    state = Column(String(100), nullable=False, index=True)
    district = Column(String(100), nullable=False, index=True)
    market = Column(String(150), nullable=False, index=True)  # e.g. Lasalgaon APMC, Nashik APMC Yard

    # Model metadata
    model_name = Column(String(100), nullable=False, default="Holt's Damped Trend Model")
    model_type = Column(String(50), nullable=False, default="holt_damped")  # holt_damped, arma_drift, ensemble
    forecast_horizon_days = Column(Integer, nullable=False, default=15)  # 7, 15, 30 days

    # Price Predictions (₹ / Quintal)
    baseline_modal_price = Column(Float, nullable=False)
    predicted_modal_price = Column(Float, nullable=False)
    price_change = Column(Float, nullable=False)
    price_change_pct = Column(Float, nullable=False)
    predicted_trend = Column(String(50), nullable=False, default="RANGE_BOUND_STABLE")  # BULLISH_UPWARD, BEARISH_DOWNWARD, RANGE_BOUND_STABLE
    confidence_score = Column(Float, nullable=False, default=85.0)  # Statistical confidence %

    # Farmer Advisory
    recommendation = Column(String(100), nullable=False, default="HOLD & STORE")  # SELL IMMEDIATELY, HOLD & STORE, STAGGERED SELLING
    actionable_advisory = Column(Text, nullable=True)
    optimal_selling_window = Column(String(100), nullable=True)  # e.g. "Day 8 to Day 12"

    # Walk-forward backtest evaluation metrics
    mae = Column(Float, nullable=False, default=0.0)  # Mean Absolute Error (₹/qtl)
    rmse = Column(Float, nullable=False, default=0.0)  # Root Mean Square Error (₹/qtl)
    mape = Column(Float, nullable=False, default=0.0)  # Mean Absolute Percentage Error (%)
    directional_accuracy = Column(Float, nullable=False, default=0.0)  # Directional Hit Rate (%)
    evaluation_notes = Column(String(255), nullable=True)

    # Series payloads
    historical_series = Column(JSON, nullable=True)
    forecast_series = Column(JSON, nullable=True)

    # Audit & Provenance
    data_source = Column(String(200), default="Official AGMARKNET / Directorate of Marketing & Inspection (agmarknet.gov.in)")
    generated_by = Column(String(100), default="AgriMind AI Forecasting Engine")
    is_saved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            "id": str(self.id),
            "commodity": self.commodity,
            "variety": self.variety,
            "state": self.state,
            "district": self.district,
            "market": self.market,
            "model_name": self.model_name,
            "model_type": self.model_type,
            "forecast_horizon_days": self.forecast_horizon_days,
            "baseline_modal_price": self.baseline_modal_price,
            "predicted_modal_price": self.predicted_modal_price,
            "price_change": self.price_change,
            "price_change_pct": self.price_change_pct,
            "predicted_trend": self.predicted_trend,
            "confidence_score": self.confidence_score,
            "recommendation": self.recommendation,
            "actionable_advisory": self.actionable_advisory,
            "optimal_selling_window": self.optimal_selling_window,
            "mae": self.mae,
            "rmse": self.rmse,
            "mape": self.mape,
            "directional_accuracy": self.directional_accuracy,
            "evaluation_notes": self.evaluation_notes,
            "historical_series": self.historical_series or [],
            "forecast_series": self.forecast_series or [],
            "data_source": self.data_source,
            "generated_by": self.generated_by,
            "is_saved": self.is_saved,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
