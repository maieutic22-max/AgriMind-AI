"""
Stage 14: Live API QA Verification Script
Tests all requirements for Crop Recommendation and Crop Yield Prediction against the live server.
"""

import urllib.request
import urllib.error
import json
import time

BASE_URL = "http://127.0.0.1:8000/api/v1"

def post(endpoint, data):
    req = urllib.request.Request(
        f"{BASE_URL}{endpoint}",
        data=json.dumps(data).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())

def get(endpoint):
    req = urllib.request.Request(f"{BASE_URL}{endpoint}")
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())

print("=" * 80)
print("STAGE 14: CROP INTELLIGENCE LIVE API QA AUDIT")
print("=" * 80)

# TEST 1: Supported Features
status, res = get("/yield/supported-features")
assert status == 200, f"Expected 200, got {status}"
print(f"[PASS] GET /yield/supported-features (Status {status}): {res['total_crops']} crops, {res['total_states']} states, {len(res['seasons'])} seasons")

# TEST 2: Crop Recommendation - Valid Input (Rice)
status, res = post("/crops/recommend", {
    "nitrogen": 90.0, "phosphorus": 42.0, "potassium": 43.0,
    "temperature": 20.8, "humidity": 82.0, "ph": 6.5, "rainfall": 202.9
})
assert status == 200
data = res["data"]
print(f"[PASS] POST /crops/recommend (Valid Rice): Top crop = '{data['top_crop']['crop_name']}' (Score: {data['top_crop']['model_score']:.2f}, Suitability: {data['top_crop']['suitability']})")
print(f"       Model Score Note: {data['top_crop']['model_score_note']}")
assert data["top_crop"]["crop_id"] == "rice"
assert len(data["top_3_recommendations"]) == 3
assert len(data["top_5_recommendations"]) == 5

# TEST 3: Crop Recommendation - Alternative Crops & Explanation
print(f"       Top 3 Alternatives: {[c['crop_name'] for c in data['top_3_recommendations']]}")
print(f"       Grounded Agronomic Reason: {data['top_crop']['agronomic_reason'][:120]}...")

# TEST 4: Crop Recommendation - Zero Score Non-Contradiction
# Look for a zero-score crop in top 5
for c in data["top_5_recommendations"]:
    if c["model_score"] < 0.01:
        print(f"[PASS] Zero-Score Non-Contradiction for '{c['crop_name']}': Suitability='{c['suitability']}', Reason='{c['agronomic_reason'][:80]}...'")
        assert c["suitability"] == "Not Recommended"

# TEST 5: Crop Recommendation - Invalid Input (Negative Rainfall)
status, res = post("/crops/recommend", {
    "nitrogen": 90.0, "phosphorus": 42.0, "potassium": 43.0,
    "temperature": 20.8, "humidity": 82.0, "ph": 6.5, "rainfall": -50.0
})
assert status == 422
print(f"[PASS] POST /crops/recommend (Negative Rainfall): Rejected with HTTP {status}")

# TEST 6: Crop Yield - Valid In-Domain Prediction (Rice)
status, res = post("/yield/predict", {
    "crop": "Rice",
    "state": "West Bengal",
    "season": "Kharif",
    "crop_year": 2024,
    "annual_rainfall": 1750.0,
    "fertilizer_rate_kg_ha": 145.0,
    "pesticide_rate_kg_ha": 0.28
})
assert status == 200
y_data = res["data"]
print(f"[PASS] POST /yield/predict (In-Domain Rice): {y_data['predicted_yield']} {y_data['unit']} (Domain: {y_data['domain_status']}, Warnings: {len(y_data['warnings'])})")
assert y_data["predicted_yield"] > 0.0
assert y_data["domain_status"] == "in_domain"
assert y_data["model_name"] == "XGBoost Regressor"

# TEST 7: Crop Yield - Cash Crop Scale (Sugarcane)
status, res = post("/yield/predict", {
    "crop": "Sugarcane",
    "state": "Uttar Pradesh",
    "season": "Whole Year",
    "crop_year": 2024,
    "annual_rainfall": 1100.0,
    "fertilizer_rate_kg_ha": 190.0,
    "pesticide_rate_kg_ha": 0.32
})
assert status == 200
sc_data = res["data"]
print(f"[PASS] POST /yield/predict (Sugarcane Scale): {sc_data['predicted_yield']} {sc_data['unit']} (High fresh biomass)")
assert sc_data["predicted_yield"] > 25.0

# TEST 8: Crop Yield - Out-of-Domain Boundaries & Warnings
status, res = post("/yield/predict", {
    "crop": "Rice",
    "state": "West Bengal",
    "season": "Kharif",
    "crop_year": 2028,
    "annual_rainfall": 5200.0,      # Extreme rainfall > 4500 mm
    "fertilizer_rate_kg_ha": 450.0, # High fertilizer > 300 kg/ha
    "pesticide_rate_kg_ha": 2.5     # High pesticide > 1.5 kg/ha
})
assert status == 200
out_data = res["data"]
print(f"[PASS] POST /yield/predict (Out-of-Domain): Domain='{out_data['domain_status']}', Warnings count={len(out_data['warnings'])}")
for w in out_data["warnings"]:
    print(f"       -> Warning: {w[:80]}...")
assert out_data["domain_status"] == "out_of_domain"
assert len(out_data["warnings"]) >= 3

# TEST 9: Crop Yield - Anti-Leakage Guard ('production' forbidden)
status, res = post("/yield/predict", {
    "crop": "Rice",
    "state": "West Bengal",
    "season": "Kharif",
    "crop_year": 2024,
    "annual_rainfall": 1750.0,
    "fertilizer_rate_kg_ha": 145.0,
    "pesticide_rate_kg_ha": 0.28,
    "production": 5000.0            # Strict target leakage attempt
})
assert status == 422
print(f"[PASS] POST /yield/predict (Anti-Leakage Guard): Supplying 'production' rejected with HTTP {status}")

# TEST 10: Crop Yield - Unsupported Crop Name Rejection
status, res = post("/yield/predict", {
    "crop": "FictionalCrop_X",
    "state": "West Bengal",
    "season": "Kharif",
    "crop_year": 2024,
    "annual_rainfall": 1750.0,
    "fertilizer_rate_kg_ha": 145.0,
    "pesticide_rate_kg_ha": 0.28
})
assert status == 422
print(f"[PASS] POST /yield/predict (Unsupported Crop): Rejected with HTTP {status} ('{res['detail']['code']}')")

print("=" * 80)
print("ALL LIVE API QA SCENARIOS PASSED WITH ZERO REGRESSIONS.")
print("=" * 80)
