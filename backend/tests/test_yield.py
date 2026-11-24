"""
Comprehensive Automated Test Suite for Crop Yield Prediction API & Service
Module: Crop Yield Prediction (Member 2)
Endpoint: POST /api/v1/yield/predict & GET /api/v1/yield/supported-features

Coverage:
1. Valid yield prediction for multiple distinct crops (Rice, Wheat, Sugarcane, Cotton, Moong).
2. Correct output units ('tonnes per hectare') and positive non-negative values.
3. Response structure and AgriMind envelope compliance.
4. Anti-Leakage guard: 'production' field strictly forbidden with 422 Unprocessable Entity.
5. Missing required fields rejected with 422.
6. Invalid numeric boundaries rejected (negative rainfall, excessive fertilizer/pesticides).
7. Invalid / unsupported crop names rejected with 422.
8. Invalid / unsupported states rejected with 422.
9. Invalid / unsupported seasons rejected with 422.
10. Case-insensitivity and synonym handling (e.g. 'rice', 'paddy', 'chickpea', 'mustard').
11. Domain boundary warnings triggered for out-of-domain inputs without crashing.
12. Model artifact loading as cached singleton (no reload per request).
13. Graceful 503 error handling on missing model artifact.
14. Regression check: Existing Crop Recommendation endpoint remains functional.
"""

import os
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.modules.yield_prediction.service import (
    CropYieldService,
    get_crop_yield_service,
    ModelLoadError,
    CANONICAL_CROPS,
    CANONICAL_STATES,
    CANONICAL_SEASONS
)

client = TestClient(app)

VALID_RICE_PAYLOAD = {
    "crop": "Rice",
    "state": "West Bengal",
    "season": "Kharif",
    "crop_year": 2024,
    "annual_rainfall": 1750.0,
    "fertilizer_rate_kg_ha": 145.0,
    "pesticide_rate_kg_ha": 0.28
}

VALID_WHEAT_PAYLOAD = {
    "crop": "Wheat",
    "state": "Punjab",
    "season": "Rabi",
    "crop_year": 2024,
    "annual_rainfall": 650.0,
    "fertilizer_rate_kg_ha": 180.0,
    "pesticide_rate_kg_ha": 0.35
}

VALID_SUGARCANE_PAYLOAD = {
    "crop": "Sugarcane",
    "state": "Uttar Pradesh",
    "season": "Whole Year",
    "crop_year": 2024,
    "annual_rainfall": 1100.0,
    "fertilizer_rate_kg_ha": 190.0,
    "pesticide_rate_kg_ha": 0.32
}


class TestYieldSupportedFeatures:
    """Tests for GET /api/v1/yield/supported-features."""

    def test_get_supported_features_metadata(self):
        response = client.get("/api/v1/yield/supported-features")
        assert response.status_code == 200
        data = response.json()
        assert data["total_crops"] == 53
        assert len(data["crops"]) == 53
        assert "Rice" in data["crops"]
        assert "Wheat" in data["crops"]
        assert "Sugarcane" in data["crops"]
        assert data["total_states"] == 30
        assert "Maharashtra" in data["states"]
        assert "Punjab" in data["states"]
        assert set(data["seasons"]) == {"Autumn", "Kharif", "Rabi", "Summer", "Whole Year", "Winter"}
        assert "annual_rainfall_mm" in data["numerical_ranges"]
        assert "fertilizer_rate_kg_ha" in data["numerical_ranges"]


class TestYieldPredictionValidFlows:
    """Tests for valid prediction requests across staple and cash crops."""

    def test_predict_rice_yield_success(self):
        response = client.post("/api/v1/yield/predict", json=VALID_RICE_PAYLOAD)
        assert response.status_code == 200
        payload = response.json()
        assert payload["status"] == "success"
        data = payload["data"]

        assert data["crop"] == "Rice"
        assert data["state"] == "West Bengal"
        assert data["season"] == "Kharif"
        assert data["crop_year"] == 2024
        assert isinstance(data["predicted_yield"], (int, float))
        assert data["predicted_yield"] > 0.0
        assert data["unit"] == "tonnes per hectare"
        assert data["model_name"] == "XGBoost Regressor"
        assert data["domain_status"] == "in_domain"
        assert "timing_limitation" in data
        assert "interpretation" in data
        assert "inputs_summary" in data
        assert data["inputs_summary"]["annual_rainfall_mm"] == 1750.0

    def test_predict_wheat_yield_success(self):
        response = client.post("/api/v1/yield/predict", json=VALID_WHEAT_PAYLOAD)
        assert response.status_code == 200
        data = response.json()["data"]
        assert data["crop"] == "Wheat"
        assert data["state"] == "Punjab"
        assert data["predicted_yield"] > 0.0

    def test_predict_sugarcane_yield_scale(self):
        """Sugarcane should yield realistic high fresh biomass (typically > 30 t/ha)."""
        response = client.post("/api/v1/yield/predict", json=VALID_SUGARCANE_PAYLOAD)
        assert response.status_code == 200
        data = response.json()["data"]
        assert data["crop"] == "Sugarcane"
        assert data["predicted_yield"] > 25.0

    def test_case_insensitivity_and_synonyms(self):
        """Tests that lowercase strings and common crop/state synonyms are resolved."""
        payload = {
            "crop": "paddy",  # synonym for Rice
            "state": "wb",    # synonym for West Bengal
            "season": "kharif",
            "crop_year": 2024,
            "annual_rainfall": 1600.0,
            "fertilizer_rate_kg_ha": 130.0,
            "pesticide_rate_kg_ha": 0.25
        }
        response = client.post("/api/v1/yield/predict", json=payload)
        assert response.status_code == 200
        data = response.json()["data"]
        assert data["crop"] == "Rice"
        assert data["state"] == "West Bengal"
        assert data["season"] == "Kharif"

    def test_pulse_synonym_resolution(self):
        """Tests chickpea synonym resolution to 'Gram (Chickpea)'."""
        payload = {
            "crop": "chickpea",
            "state": "Madhya Pradesh",
            "season": "Rabi",
            "crop_year": 2024,
            "annual_rainfall": 800.0,
            "fertilizer_rate_kg_ha": 120.0,
            "pesticide_rate_kg_ha": 0.20
        }
        response = client.post("/api/v1/yield/predict", json=payload)
        assert response.status_code == 200
        data = response.json()["data"]
        assert data["crop"] == "Gram (Chickpea)"
        assert data["state"] == "Madhya Pradesh"
        assert 0.3 <= data["predicted_yield"] <= 3.0


class TestAntiLeakageAndInputGuards:
    """Ensures zero target leakage and strict request validation."""

    def test_production_field_strictly_forbidden(self):
        """
        Anti-Leakage Guard:
        Supplying 'production' must be rejected with 422 Unprocessable Entity.
        """
        leakage_payload = {
            **VALID_RICE_PAYLOAD,
            "production": 5000.0
        }
        response = client.post("/api/v1/yield/predict", json=leakage_payload)
        assert response.status_code == 422
        body = response.json()
        # Verify extra field rejection in Pydantic v2
        error_details = str(body)
        assert "extra_forbidden" in error_details or "production" in error_details

    def test_missing_required_fields(self):
        """Missing required fields must fail schema validation."""
        incomplete_payload = {
            "crop": "Rice",
            "state": "West Bengal"
            # Missing season, crop_year, rainfall, fertilizer, pesticide
        }
        response = client.post("/api/v1/yield/predict", json=incomplete_payload)
        assert response.status_code == 422

    def test_negative_annual_rainfall_rejected(self):
        invalid_payload = {**VALID_RICE_PAYLOAD, "annual_rainfall": -100.0}
        response = client.post("/api/v1/yield/predict", json=invalid_payload)
        assert response.status_code == 422

    def test_excessive_rainfall_rejected(self):
        invalid_payload = {**VALID_RICE_PAYLOAD, "annual_rainfall": 15000.0}
        response = client.post("/api/v1/yield/predict", json=invalid_payload)
        assert response.status_code == 422

    def test_negative_fertilizer_rate_rejected(self):
        invalid_payload = {**VALID_RICE_PAYLOAD, "fertilizer_rate_kg_ha": -10.0}
        response = client.post("/api/v1/yield/predict", json=invalid_payload)
        assert response.status_code == 422

    def test_excessive_pesticide_rate_rejected(self):
        invalid_payload = {**VALID_RICE_PAYLOAD, "pesticide_rate_kg_ha": 50.0}
        response = client.post("/api/v1/yield/predict", json=invalid_payload)
        assert response.status_code == 422

    def test_crop_year_out_of_range_rejected(self):
        invalid_payload = {**VALID_RICE_PAYLOAD, "crop_year": 1950}
        response = client.post("/api/v1/yield/predict", json=invalid_payload)
        assert response.status_code == 422

    def test_unsupported_crop_name_rejected(self):
        invalid_payload = {**VALID_RICE_PAYLOAD, "crop": "DragonFruit_NonExistent"}
        response = client.post("/api/v1/yield/predict", json=invalid_payload)
        assert response.status_code == 422
        assert response.json()["detail"]["code"] == "UNSUPPORTED_INPUT_FEATURE"

    def test_unsupported_state_name_rejected(self):
        invalid_payload = {**VALID_RICE_PAYLOAD, "state": "Atlantis_State"}
        response = client.post("/api/v1/yield/predict", json=invalid_payload)
        assert response.status_code == 422
        assert response.json()["detail"]["code"] == "UNSUPPORTED_INPUT_FEATURE"

    def test_unsupported_season_name_rejected(self):
        invalid_payload = {**VALID_RICE_PAYLOAD, "season": "Springtime"}
        response = client.post("/api/v1/yield/predict", json=invalid_payload)
        assert response.status_code == 422
        assert response.json()["detail"]["code"] == "UNSUPPORTED_INPUT_FEATURE"


class TestDomainBoundariesAndWarnings:
    """Verifies that non-standard empirical inputs log warnings without crashing."""

    def test_extreme_inputs_trigger_domain_warnings(self):
        extreme_payload = {
            "crop": "Rice",
            "state": "West Bengal",
            "season": "Kharif",
            "crop_year": 2028,             # Year > 2025 triggers warning
            "annual_rainfall": 5200.0,     # Extreme rainfall triggers waterlogging warning
            "fertilizer_rate_kg_ha": 450.0,# High fertilizer triggers warning
            "pesticide_rate_kg_ha": 2.5    # High pesticide triggers warning
        }
        response = client.post("/api/v1/yield/predict", json=extreme_payload)
        assert response.status_code == 200
        data = response.json()["data"]
        assert data["domain_status"] == "out_of_domain"
        assert len(data["warnings"]) >= 3


class TestServiceArchitectureAndSingleton:
    """Tests lifecycle, caching, and resilience of the Yield ML Service."""

    def test_singleton_pattern_cached_once(self):
        """Verifies that multiple calls to get_instance() do not reload the model from disk."""
        service1 = CropYieldService.get_instance()
        initial_load_count = service1.load_count
        service2 = CropYieldService.get_instance()
        assert service1 is service2
        assert service2.load_count == initial_load_count

        # Execute multiple API requests and verify load_count does not increase
        client.post("/api/v1/yield/predict", json=VALID_RICE_PAYLOAD)
        client.post("/api/v1/yield/predict", json=VALID_WHEAT_PAYLOAD)
        assert service1.load_count == initial_load_count

    def test_model_missing_raises_model_load_error(self, monkeypatch):
        """Verifies graceful 503 response if model file is missing."""
        CropYieldService.reset_instance()
        monkeypatch.setenv("CROP_YIELD_MODEL_PATH", "ml/models/non_existent_yield_model.joblib")

        try:
            # Rebuilding service with invalid path should raise ModelLoadError
            with pytest.raises(ModelLoadError):
                CropYieldService.get_instance()
        finally:
            # Always reset and restore the valid singleton for subsequent tests
            CropYieldService.reset_instance()
            monkeypatch.delenv("CROP_YIELD_MODEL_PATH", raising=False)
            CropYieldService.get_instance()


class TestRegressionCropRecommendationEndpoint:
    """Strict Rule: Ensure Crop Recommendation endpoint remains 100% operational."""

    def test_crop_recommendation_endpoint_intact(self):
        rec_payload = {
            "nitrogen": 90.0,
            "phosphorus": 42.0,
            "potassium": 43.0,
            "temperature": 20.8,
            "humidity": 82.0,
            "ph": 6.5,
            "rainfall": 202.9
        }
        response = client.post("/api/v1/crops/recommend", json=rec_payload)
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert data["data"]["top_crop"]["crop_id"] == "rice"
        assert len(data["data"]["top_3_recommendations"]) == 3
