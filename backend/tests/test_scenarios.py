import uuid
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.security import create_access_token
from app.database.connection import init_db

# Ensure all database tables exist
init_db()

client = TestClient(app)

@pytest.fixture(autouse=True)
def mock_weather_calls(monkeypatch):
    from app.modules.digital_twin.weather_service import WeatherService
    def fake_live(latitude=None, longitude=None, **kwargs):
        if latitude is None or longitude is None:
            return {
                "latitude": latitude,
                "longitude": longitude,
                "is_available": False,
                "data_source": "No GPS Coordinates Configured",
                "is_fallback": True,
                "fallback_reason": "Farm GPS latitude and longitude must be configured in Farm Setup to fetch satellite weather",
                "current": {
                    "temperature": 25.0,
                    "humidity_pct": 50,
                    "precipitation_mm": 0.0,
                    "wind_speed_kmh": 0.0,
                    "condition": "Coordinates Not Set",
                },
                "forecast_days": [],
                "last_updated": "2026-11-22T12:00:00Z",
            }
        return {
            "latitude": latitude,
            "longitude": longitude,
            "is_available": True,
            "data_source": "Mock Open-Meteo Forecast",
            "is_fallback": False,
            "current": {
                "temperature": 28.0,
                "humidity_pct": 55,
                "precipitation_mm": 0.0,
                "wind_speed_kmh": 12.0,
                "condition": "Partly Cloudy",
            },
            "forecast_days": [
                {
                    "date": "2026-11-23",
                    "temperature_max": 31.0,
                    "temperature_min": 19.0,
                    "precipitation_mm": 0.0,
                    "rain_probability_pct": 10,
                    "weather_condition": "Sunny",
                }
                for _ in range(7)
            ],
            "last_updated": "2026-11-22T12:00:00Z",
        }

    def fake_hist(latitude=None, longitude=None, start_date=None, end_date=None, **kwargs):
        if latitude is None or longitude is None:
            return {
                "latitude": latitude,
                "longitude": longitude,
                "data_source": "No GPS Coordinates Configured",
                "is_fallback": True,
                "records": [],
            }
        return {
            "latitude": latitude,
            "longitude": longitude,
            "data_source": "Mock Open-Meteo Historical Archive",
            "is_fallback": False,
            "records": [
                {
                    "date": "2026-10-20",
                    "temperature_max": 30.5,
                    "temperature_min": 18.5,
                    "precipitation_sum": 0.0,
                }
                for _ in range(30)
            ],
        }

    monkeypatch.setattr(WeatherService, "get_farm_weather", fake_live)
    monkeypatch.setattr(WeatherService, "get_historical_weather", fake_hist)

@pytest.fixture
def user_a_headers():
    user_id = uuid.uuid4()
    token = create_access_token(subject=str(user_id))
    return {"Authorization": f"Bearer {token}"}

@pytest.fixture
def user_b_headers():
    user_id = uuid.uuid4()
    token = create_access_token(subject=str(user_id))
    return {"Authorization": f"Bearer {token}"}

def test_unauthorized_scenario_access_rejected():
    # Requests without Authorization header must return 401
    res = client.get("/api/v1/scenarios")
    assert res.status_code == 401
    assert "detail" in res.json()

    res_post = client.post("/api/v1/scenarios", json={"name": "Test", "crop_type": "Maize", "area_acres": 2.0})
    assert res_post.status_code == 401

def test_scenario_creation_validation(user_a_headers):
    # Missing farm_id must return 422
    res_no_farm = client.post(
        "/api/v1/scenarios",
        json={"name": "No Farm Scenario", "crop_type": "Maize", "area_acres": 2.5},
        headers=user_a_headers,
    )
    assert res_no_farm.status_code == 422

    # Area <= 0 must return 422
    farm_id = str(uuid.uuid4())
    res_neg_area = client.post(
        "/api/v1/scenarios",
        json={
            "farm_id": farm_id,
            "name": "Invalid Area",
            "crop_type": "Maize",
            "area_acres": -1.0,
        },
        headers=user_a_headers,
    )
    assert res_neg_area.status_code == 422

def test_scenario_crud_lifecycle_and_non_mutation(user_a_headers, user_b_headers):
    # 1. Create a Farm for User A
    farm_res = client.post(
        "/api/v1/farms",
        json={
            "name": "Pratapgad Agro Estate",
            "location_name": "Satara, Maharashtra",
            "total_acres": 12.0,
        },
        headers=user_a_headers,
    )
    assert farm_res.status_code == 201
    farm_data = farm_res.json()["data"]
    farm_id = farm_data["id"]

    # 2. Create a Field Plot on the Farm
    plot_res = client.post(
        f"/api/v1/farms/{farm_id}/plots",
        json={
            "name": "North Slope Plot",
            "area_acres": 4.0,
            "soil_type": "Black Cotton Soil",
            "crop_type": "Maize",
            "irrigation_type": "Flood Irrigation",
        },
        headers=user_a_headers,
    )
    assert plot_res.status_code == 201
    plot_data = plot_res.json()["data"]
    plot_id = plot_data["id"]

    # 3. Fetch Farm Baseline
    base_res = client.get(
        f"/api/v1/scenarios/baseline?farm_id={farm_id}&plot_id={plot_id}",
        headers=user_a_headers,
    )
    assert base_res.status_code == 200
    base_data = base_res.json()
    assert base_data["farm_name"] == "Pratapgad Agro Estate"
    assert base_data["plot_name"] == "North Slope Plot"
    assert base_data["current_crop"] == "Maize"
    assert "financial_baseline" in base_data
    assert "agronomic_baseline" in base_data
    assert "ml_predictions" in base_data
    assert base_data["ml_predictions"]["crop_yield_prediction"]["status"] == "pending"

    # 4. Create Hypothetical What-If Scenario (Shifting to Soybean with Drip)
    scenario_payload = {
        "farm_id": farm_id,
        "plot_id": plot_id,
        "name": "Shift to Soybean JS-335 with Drip",
        "crop_type": "Soybean",
        "crop_variety": "JS-335",
        "area_acres": 4.0,
        "irrigation_type": "Drip Irrigation",
        "soil_type": "Black Cotton Soil",
        "is_cost_per_acre": True,
        "costs": {
            "seed_cost": 3800.0,
            "fertilizer_cost": 4200.0,
            "pesticide_cost": 2800.0,
            "labour_cost": 5800.0,
            "irrigation_cost": 1500.0,
            "machinery_cost": 3900.0,
            "other_cost": 1200.0,
        },
        "expected_yield_per_acre": 12.0,
        "expected_selling_price_per_qtl": 4892.0,
    }
    scen_res = client.post(
        "/api/v1/scenarios",
        json=scenario_payload,
        headers=user_a_headers,
    )
    assert scen_res.status_code == 201
    scen_data = scen_res.json()
    scenario_id = scen_data["id"]
    assert scen_data["name"] == "Shift to Soybean JS-335 with Drip"
    assert scen_data["crop_type"] == "Soybean"
    assert scen_data["calculated_metrics"]["total_expenses"] == (3800 + 4200 + 2800 + 5800 + 1500 + 3900 + 1200) * 4.0
    assert scen_data["calculated_metrics"]["is_profitable"] is True
    assert scen_data["ml_predictions"]["crop_yield_prediction"]["status"] == "pending"

    # 5. VERIFY ORIGINAL FARM & PLOT WERE NOT MODIFIED (CRITICAL NON-MUTATION CHECK)
    plot_check = client.get(f"/api/v1/plots/{plot_id}", headers=user_a_headers)
    assert plot_check.status_code == 200
    current_plot = plot_check.json()["data"]
    assert current_plot["crop_type"] == "Maize"  # Still Maize!
    assert current_plot["irrigation_type"] == "Flood Irrigation"  # Still Flood!

    # 6. Retrieve Scenarios for User A
    list_res = client.get(f"/api/v1/scenarios?farm_id={farm_id}", headers=user_a_headers)
    assert list_res.status_code == 200
    scenarios_list = list_res.json()
    assert len(scenarios_list) >= 1
    assert any(s["id"] == scenario_id for s in scenarios_list)

    # 7. Duplicate Scenario
    dup_res = client.post(f"/api/v1/scenarios/{scenario_id}/duplicate", headers=user_a_headers)
    assert dup_res.status_code == 201
    dup_data = dup_res.json()
    dup_id = dup_data["id"]
    assert dup_id != scenario_id
    assert "(Copy)" in dup_data["name"]

    # 8. Update Scenario
    upd_res = client.put(
        f"/api/v1/scenarios/{scenario_id}",
        json={"name": "Revised Soybean Scenario", "irrigation_type": "Sprinkler Irrigation"},
        headers=user_a_headers,
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["name"] == "Revised Soybean Scenario"
    assert upd_res.json()["irrigation_type"] == "Sprinkler Irrigation"

    # 9. Compare Scenarios vs Baseline
    comp_res = client.post(
        "/api/v1/scenarios/compare",
        json={
            "farm_id": farm_id,
            "plot_id": plot_id,
            "scenario_ids": [scenario_id, dup_id],
        },
        headers=user_a_headers,
    )
    assert comp_res.status_code == 200
    comp_data = comp_res.json()
    assert comp_data["baseline"]["farm_name"] == "Pratapgad Agro Estate"
    assert len(comp_data["scenarios"]) == 2
    assert len(comp_data["differences"]) == 2
    assert "transparency_notes" in comp_data

    # 10. TENANT ISOLATION: User B CANNOT access, update, or delete User A's scenario
    unauth_get = client.get(f"/api/v1/scenarios/{scenario_id}", headers=user_b_headers)
    assert unauth_get.status_code == 404

    unauth_upd = client.put(
        f"/api/v1/scenarios/{scenario_id}",
        json={"name": "Hacked Scenario"},
        headers=user_b_headers,
    )
    assert unauth_upd.status_code == 404

    unauth_del = client.delete(f"/api/v1/scenarios/{scenario_id}", headers=user_b_headers)
    assert unauth_del.status_code == 404

    # 11. Clean up (Delete scenario)
    del_res = client.delete(f"/api/v1/scenarios/{scenario_id}", headers=user_a_headers)
    assert del_res.status_code == 204

    # Verify deleted
    get_del = client.get(f"/api/v1/scenarios/{scenario_id}", headers=user_a_headers)
    assert get_del.status_code == 404

def test_scenario_financial_proportional_allocation(user_a_headers):
    # Create farm with 10 acres
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Kaveri River Valley Farm", "location_name": "Tanjavur, TN", "total_acres": 10.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    # Create plot with 3 acres
    plot_res = client.post(
        f"/api/v1/farms/{farm_id}/plots",
        json={"name": "Paddy Field Alpha", "area_acres": 3.0, "crop_type": "Rice"},
        headers=user_a_headers,
    )
    plot_id = plot_res.json()["data"]["id"]

    # Baseline query
    base_res = client.get(
        f"/api/v1/scenarios/baseline?farm_id={farm_id}&plot_id={plot_id}",
        headers=user_a_headers,
    )
    assert base_res.status_code == 200
    base = base_res.json()
    assert base["plot_area_acres"] == 3.0
    assert "allocated_expenses" in base["financial_baseline"]
    assert "allocation_method" in base["financial_baseline"]
    assert "Proportionally estimated:" in base["financial_baseline"]["allocation_method"]
    assert "total farm expenses" in base["financial_baseline"]["allocation_method"]

def test_scenario_comparison_economic_ranking(user_a_headers):
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Malwa Wheat Belt", "location_name": "Indore, MP", "total_acres": 5.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    # Create Scenario 1: Sharbati Wheat
    scen1_res = client.post(
        "/api/v1/scenarios",
        json={
            "farm_id": farm_id,
            "name": "High Yield Wheat Plan",
            "crop_type": "Wheat",
            "area_acres": 5.0,
            "is_cost_per_acre": True,
            "costs": {
                "seed_cost": 2500, "fertilizer_cost": 4500, "pesticide_cost": 1500,
                "labour_cost": 5000, "irrigation_cost": 2500, "machinery_cost": 4000, "other_cost": 1000
            },
            "expected_yield_per_acre": 22.0,
            "expected_selling_price_per_qtl": 2425.0,
        },
        headers=user_a_headers,
    )
    assert scen1_res.status_code == 201
    scen1_id = scen1_res.json()["id"]

    # Create Scenario 2: Mustard / Oilseed
    scen2_res = client.post(
        "/api/v1/scenarios",
        json={
            "farm_id": farm_id,
            "name": "Alternative Mustard Plan",
            "crop_type": "Mustard",
            "area_acres": 5.0,
            "is_cost_per_acre": True,
            "costs": {
                "seed_cost": 1800, "fertilizer_cost": 3200, "pesticide_cost": 1200,
                "labour_cost": 4000, "irrigation_cost": 1500, "machinery_cost": 3500, "other_cost": 800
            },
            "expected_yield_per_acre": 10.0,
            "expected_selling_price_per_qtl": 5650.0,
        },
        headers=user_a_headers,
    )
    assert scen2_res.status_code == 201
    scen2_id = scen2_res.json()["id"]

    # Compare
    comp_res = client.post(
        "/api/v1/scenarios/compare",
        json={"farm_id": farm_id, "scenario_ids": [scen1_id, scen2_id]},
        headers=user_a_headers,
    )
    assert comp_res.status_code == 200
    comp = comp_res.json()
    assert len(comp["scenarios"]) == 2
    assert len(comp["differences"]) == 2
    assert comp["economic_summary"] is not None
    assert comp["economic_summary"]["highest_profit_crop"] in ["Wheat", "Mustard"]

# -----------------------------------------------------------------------------
# STAGE 2 TESTS: Agricultural Simulation Engine & Crop Growth Timeline
# -----------------------------------------------------------------------------

def test_growth_simulation_saved_scenario(user_a_headers):
    # 1. Create farm with GPS coordinates
    farm_res = client.post(
        "/api/v1/farms",
        json={
            "name": "Baramati Model Farm",
            "location_name": "Baramati, Maharashtra",
            "latitude": 18.1517,
            "longitude": 74.5772,
            "total_acres": 8.0,
        },
        headers=user_a_headers,
    )
    assert farm_res.status_code == 201
    farm_id = farm_res.json()["data"]["id"]

    # 2. Create scenario with past planting date (30 days ago)
    from datetime import date, timedelta
    past_date = (date.today() - timedelta(days=30)).isoformat()

    scen_res = client.post(
        "/api/v1/scenarios",
        json={
            "farm_id": farm_id,
            "name": "Soybean Early Kharif Sowing",
            "crop_type": "Soybean",
            "crop_variety": "JS-335",
            "area_acres": 4.0,
            "planting_date": past_date,
            "irrigation_type": "Drip Irrigation",
            "soil_type": "Deep Black Cotton Soil",
            "is_cost_per_acre": True,
            "costs": {"seed_cost": 3500, "fertilizer_cost": 4000},
        },
        headers=user_a_headers,
    )
    assert scen_res.status_code == 201
    scen_id = scen_res.json()["id"]

    # 3. Simulate saved scenario
    sim_res = client.post(
        f"/api/v1/scenarios/{scen_id}/simulate",
        headers=user_a_headers,
    )
    assert sim_res.status_code == 200
    sim = sim_res.json()

    # Verify scenario identity & scientific properties
    assert sim["scenario_id"] == scen_id
    assert sim["crop_type"] == "Soybean"
    assert sim["scientific_name"] == "Glycine max (L.) Merr."
    assert sim["days_after_planting"] == 30
    assert sim["growth_status"] in ["ACTIVE_GROWTH", "HARVEST_READY"]
    assert sim["thermal_parameters"]["base_temperature_c"] == 10.0
    assert sim["thermal_parameters"]["required_maturity_gdd"] == 1400.0
    assert sim["thermal_parameters"]["accumulated_gdd"] > 0
    assert sim["growth_progress_pct"] > 0

    # Verify harvest window
    assert "harvest_window" in sim
    assert sim["harvest_window"]["total_crop_duration_days"] > 0
    assert "start_date" in sim["harvest_window"]
    assert "end_date" in sim["harvest_window"]

    # Verify milestones timeline
    assert len(sim["timeline_milestones"]) >= 5
    first_stg = sim["timeline_milestones"][0]
    assert "Germination" in first_stg["stage_name"] or "VE" in first_stg["stage_name"]
    assert first_stg["is_completed"] is True
    assert first_stg["timing_tier"] == "HISTORICAL_OBSERVED"

    # Verify 3D digital twin preview payload
    assert "three_d_preview_payload" in sim
    assert sim["three_d_preview_payload"]["crop_type"] == "Soybean"
    assert sim["three_d_preview_payload"]["visual_3d_stage"] in ["Seedling", "Vegetative", "Flowering", "Maturity", "Harvested"]

    # Verify Member 2 pending ML integrity
    assert sim["ml_predictions"]["crop_yield_prediction"]["status"] == "pending"
    assert sim["ml_predictions"]["water_requirement_prediction"]["status"] == "pending"
    assert sim["ml_predictions"]["crop_risk_assessment"]["status"] == "pending"

def test_growth_simulation_adhoc_scenario(user_a_headers):
    # 1. Create farm
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Godavari Basin Farm", "location_name": "Nashik, MH", "latitude": 19.9975, "longitude": 73.7898, "total_acres": 5.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    # 2. Simulate without saving first
    adhoc_res = client.post(
        "/api/v1/scenarios/simulate",
        json={
            "farm_id": farm_id,
            "crop_type": "Tomato",
            "crop_variety": "Abhinav F1",
            "irrigation_type": "Drip Irrigation",
            "soil_type": "Alluvial Silt Loam",
        },
        headers=user_a_headers,
    )
    assert adhoc_res.status_code == 200
    adhoc = adhoc_res.json()
    assert adhoc["crop_type"] == "Tomato"
    assert adhoc["scientific_name"] == "Solanum lycopersicum L."
    assert adhoc["thermal_parameters"]["base_temperature_c"] == 10.0
    assert adhoc["thermal_parameters"]["required_maturity_gdd"] == 1350.0
    assert adhoc["has_real_planting_date"] is False
    assert any("No explicit sowing date" in w for w in adhoc["warnings"])

def test_growth_simulation_planting_date_variations(user_a_headers):
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Konkan Horticultural Unit", "location_name": "Ratnagiri, MH", "total_acres": 5.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    from datetime import date, timedelta
    today = date.today()

    # Case A: Future planting (20 days ahead)
    future_date = (today + timedelta(days=20)).isoformat()
    fut_res = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Cotton", "planting_date": future_date},
        headers=user_a_headers,
    )
    assert fut_res.status_code == 200
    fut_data = fut_res.json()
    assert fut_data["days_until_planting"] == 20
    assert fut_data["days_after_planting"] == 0
    assert fut_data["growth_status"] == "PLANNED_PRE_SOWING"
    assert fut_data["visual_3d_stage"] == "Preparation"
    assert fut_data["thermal_parameters"]["accumulated_gdd"] == 0.0

    # Case B: Today's planting
    today_date = today.isoformat()
    today_res = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Maize", "planting_date": today_date},
        headers=user_a_headers,
    )
    assert today_res.status_code == 200
    today_data = today_res.json()
    assert today_data["days_after_planting"] == 0
    assert today_data["days_until_planting"] == 0
    assert today_data["growth_status"] in ["ACTIVE_GROWTH", "SOWING_TODAY"]

def test_crop_specific_models_and_provisional_fallbacks(user_a_headers):
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Experimental Field Station", "location_name": "Pune, MH", "total_acres": 5.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    # Test Chickpea (t_base: 5.0)
    chickpea_res = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Chickpea"},
        headers=user_a_headers,
    )
    assert chickpea_res.status_code == 200
    assert chickpea_res.json()["thermal_parameters"]["base_temperature_c"] == 5.0
    assert chickpea_res.json()["crop_type"] == "Chickpea"

    # Test Mustard (t_base: 5.0, maturity: 1350)
    mustard_res = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Mustard"},
        headers=user_a_headers,
    )
    assert mustard_res.status_code == 200
    assert mustard_res.json()["thermal_parameters"]["base_temperature_c"] == 5.0

    # Test uncatalogued crop fallback (e.g. Dragonfruit)
    df_res = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Dragonfruit"},
        headers=user_a_headers,
    )
    assert df_res.status_code == 200
    df_data = df_res.json()
    assert df_data["data_sources"]["is_provisional"] is True
    assert any("Provisional" in w for w in df_data["warnings"])

def test_missing_weather_and_invalid_coordinates(user_a_headers):
    # Farm without GPS coordinates
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Unsurveyed Plot Farm", "location_name": "No GPS Village", "total_acres": 5.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    res = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Rice"},
        headers=user_a_headers,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["weather_coverage"]["is_fallback"] is True
    assert any("telemetry unavailable" in w for w in data["warnings"])

def test_simulation_tenant_isolation_and_security(user_a_headers, user_b_headers):
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "User A Private Farm", "location_name": "Satara", "total_acres": 5.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    scen_res = client.post(
        "/api/v1/scenarios",
        json={"farm_id": farm_id, "name": "User A Plan", "crop_type": "Wheat", "area_acres": 3.0},
        headers=user_a_headers,
    )
    scen_id = scen_res.json()["id"]

    # User B cannot simulate User A's scenario
    unauth_sim = client.post(f"/api/v1/scenarios/{scen_id}/simulate", headers=user_b_headers)
    assert unauth_sim.status_code == 404

    # User B cannot run ad-hoc simulation against User A's farm
    unauth_adhoc = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Maize"},
        headers=user_b_headers,
    )
    assert unauth_adhoc.status_code == 404

def test_scenario_growth_comparison(user_a_headers):
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Marathwada Agricultural Hub", "location_name": "Aurangabad, MH", "total_acres": 15.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    # Scenario 1: Cotton
    s1 = client.post(
        "/api/v1/scenarios",
        json={"farm_id": farm_id, "name": "Option 1: BT Cotton", "crop_type": "Cotton", "area_acres": 5.0},
        headers=user_a_headers,
    ).json()

    # Scenario 2: Soybean
    s2 = client.post(
        "/api/v1/scenarios",
        json={"farm_id": farm_id, "name": "Option 2: Soybean", "crop_type": "Soybean", "area_acres": 5.0},
        headers=user_a_headers,
    ).json()

    # Compare growth timelines
    comp_res = client.post(
        "/api/v1/scenarios/compare-growth",
        json={"farm_id": farm_id, "scenario_ids": [s1["id"], s2["id"]]},
        headers=user_a_headers,
    )
    assert comp_res.status_code == 200
    comp = comp_res.json()
    assert len(comp["scenario_simulations"]) == 2
    assert len(comp["timeline_comparison"]) == 2
    assert len(comp["harvest_comparison"]) == 2
    assert "transparency_notes" in comp


def test_gdd_calculation_scientific_cases():
    """
    Unit tests for the Standard Agronomic Mean Temperature Method with Upper Cutoff
    (McMaster & Wilhelm 1997 Method 1).
    Tests all 6 required scientific edge-cases:
    1. Tmax and Tmin both below Tbase.
    2. Tmin below Tbase while Tmax is above Tbase (no sub-base inflation).
    3. Both temperatures within valid range.
    4. Tmax above Tupper (upper ceiling cutoff).
    5. Missing temperature values (None or invalid).
    6. Invalid Tmax/Tmin ordering (inverted values swapped).
    """
    from app.modules.digital_twin.growth_service import GrowthPredictionService

    t_base = 10.0
    t_upper = 30.0

    # 1. Tmax and Tmin both below Tbase
    # Maize t_base=10.0. Day with Tmax=8.0, Tmin=2.0 -> no growth possible
    res1 = GrowthPredictionService.calculate_daily_gdd(t_max=8.0, t_min=2.0, t_base=t_base, t_upper=t_upper)
    assert res1 == 0.0

    # 2. Tmin below Tbase while Tmax is above Tbase
    # Tmax=20.0, Tmin=4.0.
    # McMaster Method 1: Tmean = (20 + 4) / 2 = 12.0. GDD = 12.0 - 10.0 = 2.0.
    # Note: Tmin is NOT artificially clamped to 10.0 (which would falsely produce (20+10)/2 - 10 = 5.0).
    res2 = GrowthPredictionService.calculate_daily_gdd(t_max=20.0, t_min=4.0, t_base=t_base, t_upper=t_upper)
    assert res2 == 2.0

    # Another case where Tmax > Tbase but Tmean <= Tbase
    # Tmax=14.0, Tmin=2.0 -> Tmean = 8.0 < 10.0 -> GDD = 0.0
    res2b = GrowthPredictionService.calculate_daily_gdd(t_max=14.0, t_min=2.0, t_base=t_base, t_upper=t_upper)
    assert res2b == 0.0

    # 3. Both temperatures within valid range
    # Tmax=28.0, Tmin=16.0 -> Tmean = 22.0. GDD = 22.0 - 10.0 = 12.0.
    res3 = GrowthPredictionService.calculate_daily_gdd(t_max=28.0, t_min=16.0, t_base=t_base, t_upper=t_upper)
    assert res3 == 12.0

    # 4. Tmax above Tupper
    # Tmax=38.0, Tmin=20.0. Tupper=30.0 -> Tmax capped at 30.0.
    # Tmean = (30.0 + 20.0) / 2 = 25.0. GDD = 25.0 - 10.0 = 15.0.
    res4 = GrowthPredictionService.calculate_daily_gdd(t_max=38.0, t_min=20.0, t_base=t_base, t_upper=t_upper)
    assert res4 == 15.0

    # 5. Missing temperature values
    assert GrowthPredictionService.calculate_daily_gdd(t_max=None, t_min=18.0, t_base=t_base, t_upper=t_upper) is None
    assert GrowthPredictionService.calculate_daily_gdd(t_max=30.0, t_min=None, t_base=t_base, t_upper=t_upper) is None
    assert GrowthPredictionService.calculate_daily_gdd(t_max="invalid", t_min=18.0, t_base=t_base, t_upper=t_upper) is None
    # Extreme impossible temperatures outside physical bounds
    assert GrowthPredictionService.calculate_daily_gdd(t_max=120.0, t_min=18.0, t_base=t_base, t_upper=t_upper) is None

    # 6. Invalid Tmax/Tmin ordering (inverted)
    # Tmax=14.0, Tmin=26.0 -> swapped to Tmax=26.0, Tmin=14.0 -> Tmean = 20.0 -> GDD = 10.0.
    res6 = GrowthPredictionService.calculate_daily_gdd(t_max=14.0, t_min=26.0, t_base=t_base, t_upper=t_upper)
    assert res6 == 10.0


def test_pure_thermal_gdd_independent_of_irrigation_and_soil(user_a_headers):
    """
    Verifies that thermal GDD is strictly independent of irrigation and soil settings.
    A scenario with 'Drip Irrigation' and one with 'Rainfed' on 'Sandy' soil must produce
    identical pure thermal GDD accumulation and identical phenological milestones.
    """
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Thermal Validation Station", "location_name": "Nashik, MH", "total_acres": 10.0},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    from datetime import date, timedelta
    planting_str = (date.today() - timedelta(days=20)).isoformat()

    # Scenario A: Optimal drip irrigation on deep black soil
    sim_a = client.post(
        "/api/v1/scenarios/simulate",
        json={
            "farm_id": farm_id,
            "crop_type": "Maize",
            "planting_date": planting_str,
            "irrigation_type": "Drip Irrigation",
            "soil_type": "Deep Black Clay",
        },
        headers=user_a_headers,
    ).json()

    # Scenario B: Rainfed dryland on light sandy soil
    sim_b = client.post(
        "/api/v1/scenarios/simulate",
        json={
            "farm_id": farm_id,
            "crop_type": "Maize",
            "planting_date": planting_str,
            "irrigation_type": "Rainfed Dryland",
            "soil_type": "Sandy Loam",
        },
        headers=user_a_headers,
    ).json()

    # Pure thermal GDD must be exactly identical
    assert sim_a["thermal_parameters"]["accumulated_gdd"] == sim_b["thermal_parameters"]["accumulated_gdd"]
    assert sim_a["thermal_parameters"]["historical_gdd"] == sim_b["thermal_parameters"]["historical_gdd"]
    assert sim_a["thermal_parameters"]["daily_gdd_rate"] == sim_b["thermal_parameters"]["daily_gdd_rate"]
    assert sim_a["growth_progress_pct"] == sim_b["growth_progress_pct"]
    assert sim_a["current_growth_stage"] == sim_b["current_growth_stage"]

    # Milestone timelines must be identical in day spans and dates
    for m_a, m_b in zip(sim_a["timeline_milestones"], sim_b["timeline_milestones"]):
        assert m_a["start_day"] == m_b["start_day"]
        assert m_a["end_day"] == m_b["end_day"]
        assert m_a["estimated_start_date"] == m_b["estimated_start_date"]


def test_crop_specific_milestones_and_forecast_handling(user_a_headers):
    """
    Verifies that:
    1. Different crops have distinct milestone start/end day durations based on
       their individual thermal needs (not generic fractions).
    2. Today's estimated GDD is calculated from forecast Tmax/Tmin and stored with status.
    3. Milestone responses include start_day and end_day fields.
    """
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Multi-Crop Test Field", "location_name": "Nagpur, MH", "total_acres": 20.0, "latitude": 21.1458, "longitude": 79.0882},
        headers=user_a_headers,
    )
    farm_id = farm_res.json()["data"]["id"]

    # Maize simulation
    maize_res = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Maize"},
        headers=user_a_headers,
    ).json()

    # Cotton simulation
    cotton_res = client.post(
        "/api/v1/scenarios/simulate",
        json={"farm_id": farm_id, "crop_type": "Cotton"},
        headers=user_a_headers,
    ).json()

    # 1. Milestone start_day and end_day exist
    maize_milestones = maize_res["timeline_milestones"]
    cotton_milestones = cotton_res["timeline_milestones"]

    assert all("start_day" in m and "end_day" in m for m in maize_milestones)
    assert all("start_day" in m and "end_day" in m for m in cotton_milestones)

    # 2. Crops have distinct phenological stage days
    maize_maturity_day = maize_res["harvest_window"]["total_crop_duration_days"]
    cotton_maturity_day = cotton_res["harvest_window"]["total_crop_duration_days"]
    assert maize_maturity_day != cotton_maturity_day

    # 3. Today's estimated GDD is populated and labeled
    assert "today_estimated_gdd" in maize_res["thermal_parameters"]
    assert "today_gdd_status" in maize_res["thermal_parameters"]
    assert "Forecast" in maize_res["thermal_parameters"]["today_gdd_status"]




