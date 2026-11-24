"""
Automated Test Suite for Crop Recommendation API & ML Service
Module: Crop Intelligence (Member 2)
Endpoint: POST /api/v1/crops/recommend
Comprehensive coverage:
1. Valid prediction request.
2. Top-3 and Top-5 results count and distinctness.
3. Correct ranking.
4. Correct feature order.
5. Invalid numeric ranges rejected.
6. Missing input fields rejected.
7. Model loading failure handling.
8. Response envelope and schema.
9. Model loaded only once (caching verification).
10. Model inference validity & non-contradiction.
11. Zero-score crops are NOT labeled Moderate or Highly Suitable.
12. Explanations do not contradict input conditions.
13. Prediction scores are between 0 and 1.
14. Equal scores / ties are handled consistently and flagged.
"""

import os
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.schemas.crops import CropRecommendationRequest, CropRecommendationResponse
from app.modules.crop_intelligence.service import (
    CropRecommendationService,
    get_crop_recommendation_service,
    ModelLoadError,
    FEATURE_NAMES
)

client = TestClient(app)

# Standard test payload for a known Rice profile (high rainfall, humid)
VALID_RICE_PAYLOAD = {
    "nitrogen": 90.0,
    "phosphorus": 42.0,
    "potassium": 43.0,
    "temperature": 20.8,
    "humidity": 82.0,
    "ph": 6.5,
    "rainfall": 202.9,
    "farm_id": "1a42b8e2-5678-4321-a1b2-c3d4e5f67890",
    "field_id": "d932e6a1-9012-4567-b890-123456789abc"
}

# Standard test payload for a known Cotton profile
VALID_COTTON_PAYLOAD = {
    "nitrogen": 120.0,
    "phosphorus": 40.0,
    "potassium": 20.0,
    "temperature": 24.0,
    "humidity": 80.0,
    "ph": 6.8,
    "rainfall": 80.0
}


# -------------------------------------------------------------------------
# Test 1: Valid prediction request returns HTTP 200 and standard envelope
# -------------------------------------------------------------------------
def test_valid_prediction_request():
    response = client.post("/api/v1/crops/recommend", json=VALID_RICE_PAYLOAD)
    assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
    json_data = response.json()
    assert json_data["status"] == "success"
    assert "data" in json_data
    assert "meta" in json_data
    data = json_data["data"]
    assert data["top_crop"]["crop_id"] == "rice"
    assert data["top_crop"]["rank"] == 1
    assert data["top_crop"]["model_score"] > 0.5


# -------------------------------------------------------------------------
# Test 2: Top-3 and Top-5 results count and distinctness
# -------------------------------------------------------------------------
def test_top3_and_top5_results():
    response = client.post("/api/v1/crops/recommend", json=VALID_RICE_PAYLOAD)
    assert response.status_code == 200
    data = response.json()["data"]

    top_3 = data["top_3_recommendations"]
    top_5 = data["top_5_recommendations"]

    assert len(top_3) == 3
    assert len(top_5) == 5

    top3_crops = [item["crop_id"] for item in top_3]
    top5_crops = [item["crop_id"] for item in top_5]
    assert len(set(top3_crops)) == 3, "Top 3 crops must be distinct"
    assert len(set(top5_crops)) == 5, "Top 5 crops must be distinct"
    assert top3_crops == top5_crops[:3]


# -------------------------------------------------------------------------
# Test 3: Correct ranking in strictly descending confidence order
# -------------------------------------------------------------------------
def test_correct_ranking_order():
    response = client.post("/api/v1/crops/recommend", json=VALID_COTTON_PAYLOAD)
    assert response.status_code == 200
    top_5 = response.json()["data"]["top_5_recommendations"]

    scores = [item["model_score"] for item in top_5]
    ranks = [item["rank"] for item in top_5]

    for i in range(len(scores) - 1):
        assert scores[i] >= scores[i + 1], f"Ranking order violated: {scores[i]} < {scores[i+1]}"

    assert ranks == [1, 2, 3, 4, 5]


# -------------------------------------------------------------------------
# Test 4: Correct feature order in service layer
# -------------------------------------------------------------------------
def test_correct_feature_order():
    service = get_crop_recommendation_service()
    req = CropRecommendationRequest(**VALID_RICE_PAYLOAD)

    assert FEATURE_NAMES == ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
    res = service.recommend(req)
    assert res.meta["features_evaluated"] == FEATURE_NAMES
    assert res.data.input_parameters["nitrogen"] == 90.0
    assert res.data.input_parameters["rainfall"] == 202.9


# -------------------------------------------------------------------------
# Test 5: Invalid numeric ranges rejected with HTTP 422
# -------------------------------------------------------------------------
@pytest.mark.parametrize("invalid_field,invalid_val", [
    ("nitrogen", -5.0),
    ("nitrogen", 350.0),
    ("phosphorus", -1.0),
    ("potassium", 500.0),
    ("temperature", -25.0),
    ("temperature", 75.0),
    ("humidity", -10.0),
    ("humidity", 105.0),
    ("ph", -0.5),
    ("ph", 14.5),
    ("rainfall", -1.0),
    ("rainfall", 2500.0)
])
def test_invalid_numeric_ranges_rejected(invalid_field, invalid_val):
    payload = VALID_RICE_PAYLOAD.copy()
    payload[invalid_field] = invalid_val
    response = client.post("/api/v1/crops/recommend", json=payload)
    assert response.status_code == 422, f"Value {invalid_val} for {invalid_field} should have returned 422"


# -------------------------------------------------------------------------
# Test 6: Omitted input fields are automatically resolved in Farmer Mode
# -------------------------------------------------------------------------
@pytest.mark.parametrize("missing_field", [
    "nitrogen", "phosphorus", "potassium", "temperature", "humidity", "ph", "rainfall"
])
def test_missing_input_fields_auto_resolved(missing_field):
    payload = VALID_RICE_PAYLOAD.copy()
    del payload[missing_field]
    response = client.post("/api/v1/crops/recommend", json=payload)
    assert response.status_code == 200, f"Payload missing {missing_field} should auto-resolve with 200: {response.text}"
    json_data = response.json()
    assert json_data["status"] == "success"
    assert json_data["data"]["resolution_mode"] == "auto_resolved"


# -------------------------------------------------------------------------
# Test 6b: Malformed / non-numeric input types rejected with HTTP 422
# -------------------------------------------------------------------------
def test_malformed_input_types_rejected():
    payload = {"nitrogen": "not_a_number", "district": "Pune"}
    response = client.post("/api/v1/crops/recommend", json=payload)
    assert response.status_code == 422


# -------------------------------------------------------------------------
# Test 7: Model loading failure graceful handling
# -------------------------------------------------------------------------
def test_model_loading_failure_handling():
    with pytest.raises(ModelLoadError) as exc_info:
        CropRecommendationService(model_path="ml/models/non_existent_model.joblib")
    assert "Model artifact not found" in str(exc_info.value)


# -------------------------------------------------------------------------
# Test 8: Response envelope and schema conformance
# -------------------------------------------------------------------------
def test_response_envelope_schema():
    response = client.post("/api/v1/crops/recommend", json=VALID_RICE_PAYLOAD)
    assert response.status_code == 200
    json_data = response.json()

    validated = CropRecommendationResponse(**json_data)
    assert validated.status == "success"
    assert validated.meta["version"] == "v1"
    assert validated.data.model_version == "1.0.0"
    assert validated.data.recommendation_id.startswith("rec_")
    # Verify backward compatibility fields are populated
    assert validated.data.top_crop.confidence_score == validated.data.top_crop.model_score


# -------------------------------------------------------------------------
# Test 9: Model loaded only once (caching verification)
# -------------------------------------------------------------------------
def test_model_loaded_only_once():
    service1 = get_crop_recommendation_service()
    initial_count = service1.load_count

    for _ in range(5):
        resp = client.post("/api/v1/crops/recommend", json=VALID_RICE_PAYLOAD)
        assert resp.status_code == 200

    service2 = get_crop_recommendation_service()
    assert service1 is service2, "Service instances must be the same singleton"
    assert service2.load_count == initial_count, "Model artifact must not be reloaded on every request"


# -------------------------------------------------------------------------
# Test 10: Model inference produces valid outputs and grounded explanations
# -------------------------------------------------------------------------
def test_model_inference_validity():
    service = get_crop_recommendation_service()
    req = CropRecommendationRequest(**VALID_RICE_PAYLOAD)
    res = service.recommend(req)

    top_crop = res.data.top_crop
    assert top_crop.crop_id in service.classes
    assert 0.0 <= top_crop.model_score <= 1.0
    assert top_crop.model_score_percentage == round(top_crop.model_score * 100.0, 2)
    assert len(top_crop.agronomic_reason) > 20, "Agronomic explanation must be meaningful"
    assert "Ensemble" in top_crop.model_score_note


# -------------------------------------------------------------------------
# Test 11: Zero-score crops are NOT labeled Moderate or Highly Suitable
# -------------------------------------------------------------------------
def test_zero_score_crops_not_moderate_or_suitable():
    response = client.post("/api/v1/crops/recommend", json=VALID_RICE_PAYLOAD)
    assert response.status_code == 200
    data = response.json()["data"]

    for item in data["top_5_recommendations"]:
        if item["model_score"] < 0.01:
            assert item["suitability"] == "Not Recommended", (
                f"Crop {item['crop_id']} with score {item['model_score']} must be labeled 'Not Recommended', "
                f"got '{item['suitability']}'"
            )


# -------------------------------------------------------------------------
# Test 12: Explanations do not contradict input conditions
# -------------------------------------------------------------------------
def test_explanations_do_not_contradict_inputs():
    response = client.post("/api/v1/crops/recommend", json=VALID_RICE_PAYLOAD)
    assert response.status_code == 200
    data = response.json()["data"]

    for item in data["top_5_recommendations"]:
        reason = item["agronomic_reason"].lower()
        if item["model_score"] < 0.01:
            # Must not claim to closely match
            assert "closely match" not in reason, (
                f"Crop {item['crop_id']} with 0 score should not claim to 'closely match'"
            )
            assert "not recommended" in reason, (
                f"Crop {item['crop_id']} with 0 score explanation should state 'Not recommended'"
            )


# -------------------------------------------------------------------------
# Test 13: Prediction scores are between 0 and 1
# -------------------------------------------------------------------------
def test_prediction_scores_bounded():
    response = client.post("/api/v1/crops/recommend", json=VALID_RICE_PAYLOAD)
    assert response.status_code == 200
    data = response.json()["data"]

    for item in data["top_5_recommendations"]:
        assert 0.0 <= item["model_score"] <= 1.0
        assert 0.0 <= item["model_score_percentage"] <= 100.0
        assert 0.0 <= item["confidence_score"] <= 1.0
        assert 0.0 <= item["confidence_percentage"] <= 100.0


# -------------------------------------------------------------------------
# Test 14: Equal scores / ties handled consistently and flagged
# -------------------------------------------------------------------------
def test_equal_scores_handled_consistently():
    response = client.post("/api/v1/crops/recommend", json=VALID_RICE_PAYLOAD)
    assert response.status_code == 200
    top_5 = response.json()["data"]["top_5_recommendations"]

    # Check that any crops with identical scores have is_tied == True
    scores = [item["model_score"] for item in top_5]
    for item in top_5:
        if scores.count(item["model_score"]) > 1:
            assert item["is_tied"] is True, f"Crop {item['crop_id']} shares score {item['model_score']} but is_tied is False"
            assert "tied" in item["model_score_note"].lower()


# -------------------------------------------------------------------------
# Test 15: Locations and Soils listing endpoint returns districts and soil types
# -------------------------------------------------------------------------
def test_locations_and_soils_endpoint():
    response = client.get("/api/v1/crops/locations-and-soils")
    assert response.status_code == 200
    json_data = response.json()
    assert "districts" in json_data
    assert "soil_types" in json_data
    assert len(json_data["districts"]) > 10
    assert len(json_data["soil_types"]) >= 5
    
    district_names = [d["name"].lower() for d in json_data["districts"]]
    assert "pune" in district_names
    assert "ludhiana" in district_names

    soil_ids = [s["id"] for s in json_data["soil_types"]]
    assert "black" in soil_ids
    assert "red" in soil_ids
    assert "alluvial" in soil_ids


# -------------------------------------------------------------------------
# Test 16: Weather preview endpoint returns temperature, humidity, rainfall
# -------------------------------------------------------------------------
def test_weather_preview_endpoint():
    payload = {"district": "Pune"}
    response = client.post("/api/v1/crops/weather-preview", json=payload)
    assert response.status_code == 200
    json_data = response.json()
    assert json_data["status"] == "success"
    assert "temperature" in json_data
    assert "humidity" in json_data
    assert "rainfall" in json_data
    assert json_data["district"] == "Pune"


# -------------------------------------------------------------------------
# Test 17: Farmer Mode with ONLY district and soil_type (Zero manual numbers)
# -------------------------------------------------------------------------
def test_farmer_mode_zero_manual_numbers():
    payload = {
        "district": "Pune",
        "soil_type": "black"
    }
    response = client.post("/api/v1/crops/recommend", json=payload)
    assert response.status_code == 200
    json_data = response.json()
    assert json_data["status"] == "success"
    data = json_data["data"]
    assert data["resolution_mode"] == "auto_resolved"
    assert "weather" in data["resolved_sources"]
    assert "soil" in data["resolved_sources"]
    assert len(data["top_3_recommendations"]) == 3
    assert data["top_crop"]["rank"] == 1
    # Check that all 7 parameters were filled
    for param in ["nitrogen", "phosphorus", "potassium", "temperature", "humidity", "ph", "rainfall"]:
        assert param in data["input_parameters"]
        assert data["input_parameters"][param] > 0


# -------------------------------------------------------------------------
# Test 18: Farmer Mode with GPS coordinates
# -------------------------------------------------------------------------
def test_farmer_mode_gps_coordinates():
    payload = {
        "latitude": 18.5204,
        "longitude": 73.8567,
        "soil_type": "black"
    }
    response = client.post("/api/v1/crops/recommend", json=payload)
    assert response.status_code == 200
    json_data = response.json()
    assert json_data["status"] == "success"
    assert json_data["data"]["resolution_mode"] == "auto_resolved"


# -------------------------------------------------------------------------
# Test 19: Partial manual override (Farmer knows pH, weather & NPK auto-filled)
# -------------------------------------------------------------------------
def test_partial_manual_override():
    payload = {
        "district": "Nashik",
        "ph": 6.8
    }
    response = client.post("/api/v1/crops/recommend", json=payload)
    assert response.status_code == 200
    json_data = response.json()
    assert json_data["status"] == "success"
    assert json_data["data"]["input_parameters"]["ph"] == 6.8
    assert json_data["data"]["resolution_mode"] == "auto_resolved"
