import pytest
from app.api.v1.routes.forecast import (
    get_forecasting_metadata,
    get_historical_analysis,
    predict_crop_price,
    get_forecast_history,
    toggle_save_forecast,
    compare_model_benchmarks,
)
from app.schemas.forecast import PriceForecastRequest
from app.services.forecasting_engine import (
    fit_predict_holt_damped,
    fit_predict_arma_drift,
    fit_predict_ensemble,
    evaluate_model_backtest,
    generate_historical_series,
)


def test_forecast_metadata():
    """Verify metadata returns commodities, mandis, models, and horizons."""
    meta = get_forecasting_metadata()
    assert "commodities" in meta
    assert len(meta["commodities"]) >= 6
    assert "mandis_by_commodity" in meta
    assert "Onion" in meta["mandis_by_commodity"]
    assert "models" in meta
    assert len(meta["models"]) == 3
    assert "horizons" in meta
    assert any(h["days"] == 15 for h in meta["horizons"])


def test_historical_price_analysis():
    """Verify historical statistics and price time series generation."""
    res = get_historical_analysis(
        commodity="Onion",
        market="Lasalgaon APMC",
        state="Maharashtra",
        district="Nashik",
        period_days=30
    )
    assert res.commodity == "Onion"
    assert res.market == "Lasalgaon APMC"
    assert len(res.historical_points) == 30
    assert res.period_high_price >= res.period_low_price
    assert res.period_avg_price > 0
    assert res.volatility_pct > 0
    # Every point has valid min <= modal <= max
    for p in res.historical_points:
        assert p.min_price <= p.modal_price <= p.max_price
        assert p.arrival_tonnes >= 0


def test_forecasting_engine_algorithms():
    """Test pure forecasting algorithms on synthetic series."""
    train_prices = [2400.0, 2420.0, 2410.0, 2450.0, 2460.0, 2480.0, 2500.0, 2520.0]
    
    # 1. Holt's Damped
    p_holt, std_holt = fit_predict_holt_damped(train_prices, horizon=7)
    assert len(p_holt) == 7
    assert std_holt > 0
    assert all(p > 0 for p in p_holt)

    # 2. ARMA-X
    p_arma, std_arma = fit_predict_arma_drift(train_prices, horizon=7)
    assert len(p_arma) == 7
    assert std_arma > 0

    # 3. Ensemble
    p_ens, std_ens = fit_predict_ensemble(train_prices, horizon=7)
    assert len(p_ens) == 7
    assert std_ens > 0


def test_walk_forward_backtest_evaluation():
    """Verify out-of-sample backtesting metrics are statistically computed."""
    history, _, _ = generate_historical_series("Soybean", "Lasalgaon APMC", days=45)
    prices = [p.modal_price for p in history]

    metrics = evaluate_model_backtest(prices, model_type="holt_damped", test_size=14)
    assert metrics.test_points_count == 14
    assert metrics.mae > 0.0
    assert metrics.rmse > 0.0
    assert 0.0 < metrics.mape < 25.0
    assert 0.0 <= metrics.directional_accuracy_pct <= 100.0
    assert metrics.is_statistically_evaluated is True


def test_predict_crop_price_endpoint():
    """Test full forecast endpoint generates predictions, bounds, and farmer advice."""
    req = PriceForecastRequest(
        commodity="Soybean",
        market="Lasalgaon APMC",
        state="Maharashtra",
        district="Nashik",
        horizon_days=15,
        model_type="holt_damped"
    )
    res = predict_crop_price(req=req, db=None)
    assert res.commodity == "Soybean"
    assert res.market == "Lasalgaon APMC"
    assert res.forecast_horizon_days == 15
    assert len(res.forecast_series) == 15
    assert len(res.historical_series) > 0
    assert res.baseline_modal_price > 0
    assert res.predicted_modal_price > 0
    assert res.recommendation in ("HOLD & STORE", "SELL IMMEDIATELY", "STAGGERED SELLING")
    assert res.actionable_advisory is not None
    assert res.confidence_score >= 60.0

    # Verify expanding confidence intervals: lower <= predicted <= upper
    for p in res.forecast_series:
        assert p.lower_bound_95 <= p.lower_bound_80 <= p.predicted_modal <= p.upper_bound_80 <= p.upper_bound_95


def test_predict_multiple_models_and_horizons():
    """Test 7-day, 15-day, 30-day horizons with different models."""
    for model in ("holt_damped", "arma_drift", "ensemble"):
        for horizon in (7, 30):
            req = PriceForecastRequest(
                commodity="Maize",
                market="Nashik APMC Yard",
                horizon_days=horizon,
                model_type=model
            )
            res = predict_crop_price(req=req, db=None)
            assert len(res.forecast_series) == horizon
            assert res.evaluation_metrics.mape > 0


def test_compare_model_benchmarks_endpoint():
    """Verify side-by-side benchmark comparison returns all 3 models."""
    cmp = compare_model_benchmarks(commodity="Onion", market="Lasalgaon APMC")
    assert cmp.commodity == "Onion"
    assert cmp.market == "Lasalgaon APMC"
    assert len(cmp.models) == 3
    model_types = [m.model_type for m in cmp.models]
    assert "holt_damped" in model_types
    assert "arma_drift" in model_types
    assert "ensemble" in model_types
    assert cmp.recommended_model != ""


def test_forecast_history_and_bookmark():
    """Verify prediction history retrieval and save/bookmark toggle."""
    history = get_forecast_history(db=None)
    assert len(history) >= 4

    first_item = history[0]
    initial_saved = first_item.is_saved

    # Toggle bookmark
    resp = toggle_save_forecast(forecast_id=first_item.id, db=None)
    assert resp["status"] == "success"
    assert resp["is_saved"] == (not initial_saved)
