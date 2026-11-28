"""
Automated Test Suite for Fertilizer Recommendation API Endpoints.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 20)
Endpoints:
- POST /api/v1/fertilizer/recommend
- GET  /api/v1/fertilizer/supported-crops
"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.security import create_access_token

client = TestClient(app)

VALID_MAIZE_PAYLOAD = {
    "crop": "Hybrid Maize",
    "state": "Karnataka",
    "zone": "Zone 6 (Southern Dry Zone)",
    "soil_type": "Red Sandy Loam",
    "target_yield_t_ha": 6.0,
    "soil_nitrogen_kgha": 280.0,
    "soil_phosphorus_kgha": 32.0,
    "soil_potassium_kgha": 220.0,
    "nitrogen_method": "kmno4_n",
    "phosphorus_method": "bray_p1",
    "potassium_method": "nh4oac_k",
    "fym_applied_t_ha": 0.0,
    "strategy": "DAP_UREA_MOP",
}

VALID_RAGI_PAYLOAD = {
    "crop": "Finger Millet",
    "state": "Karnataka",
    "zone": "Zone 5 (Eastern Dry Zone)",
    "soil_type": "Red Sandy Loam",
    "target_yield_t_ha": 3.5,
    "soil_nitrogen_kgha": 200.0,
    "soil_phosphorus_kgha": 20.0,
    "soil_potassium_kgha": 150.0,
    "nitrogen_method": "kmno4_n",
    "phosphorus_method": "olsen_p",
    "potassium_method": "nh4oac_k",
    "fym_applied_t_ha": 5.0,
    "strategy": "DAP_UREA_MOP",
}

VALID_RICE_PAYLOAD = {
    "crop": "Aerobic Rice",
    "state": "Karnataka",
    "zone": "Zone 5 (Eastern Dry Zone)",
    "soil_type": "Red Sandy Loam",
    "target_yield_t_ha": 4.5,
    "soil_nitrogen_kgha": 200.0,
    "soil_phosphorus_kgha": 25.0,
    "soil_potassium_kgha": 150.0,
    "nitrogen_method": "kmno4_n",
    "phosphorus_method": "olsen_p",
    "potassium_method": "nh4oac_k",
    "fym_applied_t_ha": 0.0,
    "strategy": "DAP_UREA_MOP",
}


# ===========================================================================
# 1. METADATA & SUPPORTED CROPS ENDPOINT
# ===========================================================================

class TestFertilizerMetadataEndpoint:
    def test_get_supported_crops_returns_200_and_all_crops(self):
        resp = client.get("/api/v1/fertilizer/supported-crops")
        assert resp.status_code == 200
        data = resp.json()

        assert data["total_equations"] == 3
        crops = {c["crop_name"] for c in data["supported_crops"]}
        assert crops == {"Hybrid Maize", "Finger Millet", "Aerobic Rice"}

        # Check strategies and products listed
        assert "DAP_UREA_MOP" in data["supported_strategies"]
        assert "SSP_UREA_MOP" in data["supported_strategies"]
        assert "NPK_COMPLEX" in data["supported_strategies"]

        assert "UREA" in data["supported_products"]
        assert "DAP" in data["supported_products"]
        assert "MOP" in data["supported_products"]
        assert "SSP" in data["supported_products"]

    def test_supported_crop_detail_attributes(self):
        resp = client.get("/api/v1/fertilizer/supported-crops")
        assert resp.status_code == 200
        data = resp.json()

        maize = next(c for c in data["supported_crops"] if c["crop_name"] == "Hybrid Maize")
        assert maize["equation_id"] == "EQ-MAIZE-01"
        assert maize["required_phosphorus_method"] == "bray_p1"
        assert maize["yield_range_t_ha"] == [5.0, 8.0]
        assert maize["supports_fym"] is False


# ===========================================================================
# 2. SUCCESSFUL RECOMMENDATION FOR ALL THREE CROPS
# ===========================================================================

class TestFertilizerRecommendSuccess:
    def test_hybrid_maize_recommendation_success(self):
        resp = client.post("/api/v1/fertilizer/recommend", json=VALID_MAIZE_PAYLOAD)
        assert resp.status_code == 200
        data = resp.json()

        assert data["success"] is True
        assert data["crop"] == "Hybrid Maize"
        assert data["equation_id"] == "EQ-MAIZE-01"
        assert data["target_yield_t_ha"] == 6.0
        assert data["target_yield_q_ha"] == 60.0

        # STCR calculated doses: FN = 3.84*60 - 0.42*280 = 112.80
        stcr = data["stcr_nutrient_demand"]
        assert stcr["nitrogen"]["recommended_dose_kgha"] == 112.80
        assert stcr["phosphorus"]["recommended_dose_kgha"] == 56.44
        assert stcr["potassium"]["recommended_dose_kgha"] == 44.80

        # Optimizer product quantities:
        opt = data["product_optimization"]
        prod_map = {p["product_id"]: p for p in opt["products"]}
        assert prod_map["DAP"]["quantity_kg_ha"] > 0.0
        assert prod_map["UREA"]["quantity_kg_ha"] > 0.0
        assert prod_map["MOP"]["quantity_kg_ha"] > 0.0
        assert opt["n_balance"]["status"] == "BALANCED"

        # Application schedule:
        sched = data["application_schedule"]
        assert sched["is_schedule_available"] is True
        assert len(sched["stages"]) == 2
        assert abs(sched["total_scheduled_product_kg_ha"] - opt["total_product_quantity_kg_ha"]) <= 0.05

    def test_finger_millet_recommendation_success(self):
        resp = client.post("/api/v1/fertilizer/recommend", json=VALID_RAGI_PAYLOAD)
        assert resp.status_code == 200
        data = resp.json()

        assert data["crop"] == "Finger Millet"
        assert data["equation_id"] == "EQ-RAGI-01"
        stcr = data["stcr_nutrient_demand"]
        assert stcr["nitrogen"]["recommended_dose_kgha"] > 0.0
        assert data["product_optimization"]["total_product_quantity_kg_ha"] > 0.0
        assert len(data["application_schedule"]["stages"]) == 2

    def test_aerobic_rice_recommendation_success(self):
        resp = client.post("/api/v1/fertilizer/recommend", json=VALID_RICE_PAYLOAD)
        assert resp.status_code == 200
        data = resp.json()

        assert data["crop"] == "Aerobic Rice"
        assert data["equation_id"] == "EQ-RICE-01"
        stcr = data["stcr_nutrient_demand"]
        assert stcr["nitrogen"]["recommended_dose_kgha"] > 0.0
        # Aerobic rice has 3 physiological stages:
        assert len(data["application_schedule"]["stages"]) == 3


# ===========================================================================
# 3. VALIDATION AND REJECTION TESTS
# ===========================================================================

class TestFertilizerValidationRejections:
    def test_unsupported_crop_rejected_with_422(self):
        payload = {**VALID_MAIZE_PAYLOAD, "crop": "Sugarcane"}
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 422
        data = resp.json()
        assert data["detail"]["code"] == "UNSUPPORTED_CROP"
        assert "not supported" in data["detail"]["message"]

    def test_unsupported_region_rejected_with_422(self):
        payload = {**VALID_MAIZE_PAYLOAD, "state": "Punjab"}
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 422
        data = resp.json()
        assert data["detail"]["code"] == "UNSUPPORTED_REGION"

    def test_maize_rejects_olsen_phosphorus_method(self):
        payload = {**VALID_MAIZE_PAYLOAD, "phosphorus_method": "olsen_p"}
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 422
        data = resp.json()
        assert data["detail"]["code"] == "SOIL_METHOD_MISMATCH"
        assert "bray_p1" in data["detail"]["message"]

    def test_ragi_rejects_bray_phosphorus_method(self):
        payload = {**VALID_RAGI_PAYLOAD, "phosphorus_method": "bray_p1"}
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 422
        data = resp.json()
        assert data["detail"]["code"] == "SOIL_METHOD_MISMATCH"
        assert "olsen_p" in data["detail"]["message"]

    def test_target_yield_below_minimum_rejected_with_422(self):
        payload = {**VALID_MAIZE_PAYLOAD, "target_yield_t_ha": 3.0}  # Min is 5.0
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 422
        data = resp.json()
        assert data["detail"]["code"] == "YIELD_TARGET_OUT_OF_BOUNDS"

    def test_target_yield_above_maximum_rejected_with_422(self):
        payload = {**VALID_RAGI_PAYLOAD, "target_yield_t_ha": 7.0}  # Max is 4.5
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 422
        data = resp.json()
        assert data["detail"]["code"] == "YIELD_TARGET_OUT_OF_BOUNDS"

    def test_extra_forbidden_fields_rejected_with_422(self):
        payload = {**VALID_MAIZE_PAYLOAD, "unauthorized_extra_field": "injected"}
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 422


# ===========================================================================
# 4. ZERO-DOSE & CALIBRATION BOUNDARY HANDLING
# ===========================================================================

class TestZeroDoseAndCalibrationAPI:
    def test_aerobic_rice_potassium_zero_dose_api(self):
        """
        Aerobic rice at T=3.5 t/ha, SK=164 kg/ha results in zero potassium dose.
        Must return CALCULATED_ZERO_DOSE, 0.0 kg/ha recommended, and 0.0 MOP.
        """
        payload = {
            **VALID_RICE_PAYLOAD,
            "target_yield_t_ha": 3.5,
            "soil_potassium_kgha": 164.0,
            "fym_applied_t_ha": 0.0,
        }
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 200
        data = resp.json()

        k_item = data["stcr_nutrient_demand"]["potassium"]
        assert k_item["recommended_dose_kgha"] == 0.0
        assert k_item["status"] == "CALCULATED_ZERO_DOSE"
        assert "mathematical outcome of the linear STCR model" in k_item["status_message"]
        assert "scientifically verified to satisfy" not in k_item["status_message"]

        # Verify MOP quantity is 0.0 in product optimization
        mop_prod = next(p for p in data["product_optimization"]["products"] if p["product_id"] == "MOP")
        assert mop_prod["quantity_kg_ha"] == 0.0

    def test_out_of_calibration_soil_test_api(self):
        """
        Maize with P exceeding calibration ceiling (SP=120 > 60).
        Must return UNCALIBRATED_EXTRAPOLATION, dose clamped to 0.0.
        """
        payload = {
            **VALID_MAIZE_PAYLOAD,
            "soil_phosphorus_kgha": 120.0,
        }
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 200
        data = resp.json()

        p_item = data["stcr_nutrient_demand"]["phosphorus"]
        assert p_item["recommended_dose_kgha"] == 0.0
        assert p_item["status"] == "UNCALIBRATED_EXTRAPOLATION"
        assert "exceeds the maximum experimental calibration ceiling" in p_item["status_message"]


# ===========================================================================
# 5. PRODUCT STRATEGY & MASS BALANCE API TESTS
# ===========================================================================

class TestProductOptimizerStrategiesAPI:
    def test_ssp_urea_mop_strategy_api(self):
        payload = {
            **VALID_MAIZE_PAYLOAD,
            "strategy": "SSP_UREA_MOP",
        }
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 200
        data = resp.json()

        opt = data["product_optimization"]
        assert opt["strategy"] == "SSP_UREA_MOP"
        prod_map = {p["product_id"]: p for p in opt["products"]}
        assert "SSP" in prod_map and prod_map["SSP"]["quantity_kg_ha"] > 0.0
        assert "DAP" not in prod_map
        assert opt["p2o5_balance"]["status"] == "BALANCED"

    def test_npk_complex_strategy_api(self):
        payload = {
            **VALID_MAIZE_PAYLOAD,
            "strategy": "NPK_COMPLEX",
            "complex_product_id": "NPK_10_26_26",
        }
        resp = client.post("/api/v1/fertilizer/recommend", json=payload)
        assert resp.status_code == 200
        data = resp.json()

        opt = data["product_optimization"]
        assert opt["strategy"] == "NPK_COMPLEX"
        prod_map = {p["product_id"]: p for p in opt["products"]}
        assert "NPK_10_26_26" in prod_map
        assert prod_map["NPK_10_26_26"]["quantity_kg_ha"] > 0.0


# ===========================================================================
# 6. AUTHENTICATION BEHAVIOR TESTS
# ===========================================================================

class TestFertilizerAuthenticationBehavior:
    def test_unauthenticated_request_succeeds(self):
        """Public farmer access without token succeeds."""
        resp = client.post("/api/v1/fertilizer/recommend", json=VALID_MAIZE_PAYLOAD)
        assert resp.status_code == 200

    def test_authenticated_request_with_valid_token_succeeds(self):
        """Authenticated request with valid JWT access token succeeds."""
        token = create_access_token(subject="farmer-12345")
        headers = {"Authorization": f"Bearer {token}"}
        resp = client.post("/api/v1/fertilizer/recommend", json=VALID_MAIZE_PAYLOAD, headers=headers)
        assert resp.status_code == 200
        assert resp.json()["success"] is True

    def test_authenticated_metadata_request_with_valid_token_succeeds(self):
        token = create_access_token(subject="farmer-12345")
        headers = {"Authorization": f"Bearer {token}"}
        resp = client.get("/api/v1/fertilizer/supported-crops", headers=headers)
        assert resp.status_code == 200
