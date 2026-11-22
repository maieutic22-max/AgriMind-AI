import uuid
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.security import create_access_token

client = TestClient(app)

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

def test_unauthorized_access_rejected():
    # Requests without Authorization header must return 401
    res = client.get("/api/v1/farms")
    assert res.status_code == 401
    assert "detail" in res.json()

    res_post = client.post("/api/v1/farms", json={"name": "Test Farm", "location_name": "Nashik", "total_acres": 10.0})
    assert res_post.status_code == 401

def test_invalid_input_validation(user_a_headers):
    # Total acres <= 0 must fail validation with 422
    res = client.post(
        "/api/v1/farms",
        json={"name": "Invalid Farm", "location_name": "Nashik", "total_acres": -2.5},
        headers=user_a_headers
    )
    assert res.status_code == 422

    # Empty name must fail validation
    res_empty_name = client.post(
        "/api/v1/farms",
        json={"name": "   ", "location_name": "Nashik", "total_acres": 5.0},
        headers=user_a_headers
    )
    assert res_empty_name.status_code == 422

def test_farm_lifecycle(user_a_headers):
    # 1. Create farm
    farm_payload = {
        "name": "Sahyadri Bio Farm",
        "location_name": "Igatpuri, Nashik",
        "total_acres": 12.5,
        "boundary_geojson": {
            "type": "Polygon",
            "coordinates": [[[73.5, 19.5], [73.6, 19.5], [73.6, 19.6], [73.5, 19.6], [73.5, 19.5]]]
        }
    }
    create_res = client.post("/api/v1/farms", json=farm_payload, headers=user_a_headers)
    assert create_res.status_code == 201
    created_data = create_res.json()
    assert created_data["success"] is True
    farm = created_data["data"]
    farm_id = farm["id"]
    assert farm["name"] == "Sahyadri Bio Farm"
    assert farm["total_acres"] == 12.5

    # 2. List farms
    list_res = client.get("/api/v1/farms", headers=user_a_headers)
    assert list_res.status_code == 200
    farms_list = list_res.json()["data"]
    assert any(f["id"] == farm_id for f in farms_list)

    # 3. Retrieve farm details
    get_res = client.get(f"/api/v1/farms/{farm_id}", headers=user_a_headers)
    assert get_res.status_code == 200
    assert get_res.json()["data"]["id"] == farm_id

    # 4. Update farm
    update_payload = {"name": "Sahyadri Agro Ecosystem", "total_acres": 14.0}
    put_res = client.put(f"/api/v1/farms/{farm_id}", json=update_payload, headers=user_a_headers)
    assert put_res.status_code == 200
    assert put_res.json()["data"]["name"] == "Sahyadri Agro Ecosystem"
    assert put_res.json()["data"]["total_acres"] == 14.0

    # 5. Delete farm
    del_res = client.delete(f"/api/v1/farms/{farm_id}", headers=user_a_headers)
    assert del_res.status_code == 200

    # 6. Verify 404 after deletion
    get_after_del = client.get(f"/api/v1/farms/{farm_id}", headers=user_a_headers)
    assert get_after_del.status_code == 404

def test_plot_lifecycle_and_nesting(user_a_headers):
    # Setup parent farm
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "Krishna Valley Farm", "location_name": "Satara", "total_acres": 20.0},
        headers=user_a_headers
    )
    farm_id = farm_res.json()["data"]["id"]

    # 1. Create Plot 1
    plot_payload = {
        "name": "North Sugarcane Parcel",
        "area_acres": 6.5,
        "soil_type": "Deep Black Clay",
        "polygon_coords": [[0, 0], [10, 0], [10, 8], [0, 8]],
        "status": "ACTIVE"
    }
    plot_res = client.post(f"/api/v1/farms/{farm_id}/plots", json=plot_payload, headers=user_a_headers)
    assert plot_res.status_code == 201
    plot = plot_res.json()["data"]
    plot_id = plot["id"]
    assert plot["name"] == "North Sugarcane Parcel"
    assert plot["area_acres"] == 6.5

    # 2. List plots under farm
    plots_list_res = client.get(f"/api/v1/farms/{farm_id}/plots", headers=user_a_headers)
    assert plots_list_res.status_code == 200
    assert len(plots_list_res.json()["data"]) >= 1

    # 3. Retrieve individual plot
    get_plot_res = client.get(f"/api/v1/plots/{plot_id}", headers=user_a_headers)
    assert get_plot_res.status_code == 200
    assert get_plot_res.json()["data"]["id"] == plot_id

    # 4. Update plot
    update_plot_res = client.put(
        f"/api/v1/plots/{plot_id}",
        json={"name": "North Plot (Ratoon Crop)", "soil_type": "Clay Loam"},
        headers=user_a_headers
    )
    assert update_plot_res.status_code == 200
    assert update_plot_res.json()["data"]["name"] == "North Plot (Ratoon Crop)"
    assert update_plot_res.json()["data"]["soil_type"] == "Clay Loam"

    # 5. Delete plot
    del_plot_res = client.delete(f"/api/v1/plots/{plot_id}", headers=user_a_headers)
    assert del_plot_res.status_code == 200

    # 6. Verify plot is gone
    assert client.get(f"/api/v1/plots/{plot_id}", headers=user_a_headers).status_code == 404

def test_cross_user_tenant_isolation(user_a_headers, user_b_headers):
    # User A creates a private farm
    farm_res = client.post(
        "/api/v1/farms",
        json={"name": "User A Private Farm", "location_name": "Private Valley", "total_acres": 5.0},
        headers=user_a_headers
    )
    farm_id = farm_res.json()["data"]["id"]

    # User A adds a plot
    plot_res = client.post(
        f"/api/v1/farms/{farm_id}/plots",
        json={"name": "User A Secret Plot", "area_acres": 2.0},
        headers=user_a_headers
    )
    plot_id = plot_res.json()["data"]["id"]

    # User B tries to read User A's farm -> 403 Forbidden
    res_b_get_farm = client.get(f"/api/v1/farms/{farm_id}", headers=user_b_headers)
    assert res_b_get_farm.status_code == 403

    # User B tries to update User A's farm -> 403 Forbidden
    res_b_put_farm = client.put(f"/api/v1/farms/{farm_id}", json={"name": "Hacked Farm"}, headers=user_b_headers)
    assert res_b_put_farm.status_code == 403

    # User B tries to delete User A's farm -> 403 Forbidden
    res_b_del_farm = client.delete(f"/api/v1/farms/{farm_id}", headers=user_b_headers)
    assert res_b_del_farm.status_code == 403

    # User B tries to list plots of User A's farm -> 403 Forbidden
    res_b_list_plots = client.get(f"/api/v1/farms/{farm_id}/plots", headers=user_b_headers)
    assert res_b_list_plots.status_code == 403

    # User B tries to create plot on User A's farm -> 403 Forbidden
    res_b_add_plot = client.post(
        f"/api/v1/farms/{farm_id}/plots",
        json={"name": "Unauthorized Plot", "area_acres": 1.0},
        headers=user_b_headers
    )
    assert res_b_add_plot.status_code == 403

    # User B tries to access User A's plot -> 403 Forbidden
    res_b_get_plot = client.get(f"/api/v1/plots/{plot_id}", headers=user_b_headers)
    assert res_b_get_plot.status_code == 403

    # User B tries to delete User A's plot -> 403 Forbidden
    res_b_del_plot = client.delete(f"/api/v1/plots/{plot_id}", headers=user_b_headers)
    assert res_b_del_plot.status_code == 403

def test_nonexistent_entity_404(user_a_headers):
    random_uuid = uuid.uuid4()
    assert client.get(f"/api/v1/farms/{random_uuid}", headers=user_a_headers).status_code == 404
    assert client.get(f"/api/v1/plots/{random_uuid}", headers=user_a_headers).status_code == 404

def test_farm_structured_location_and_gps(user_a_headers):
    # Test creation with structured location fields and GPS coordinates
    payload = {
        "name": "Sahyadri High-Tech Agro",
        "state": "Maharashtra",
        "district": "Nashik",
        "village": "Dindori",
        "address": "Survey No 142/B, Dindori Road",
        "description": "Smart viticulture & pomegranate demonstration orchard",
        "latitude": 20.1985,
        "longitude": 73.8324,
        "total_area": 15.0,
        "area_unit": "acres"
    }
    res = client.post("/api/v1/farms", json=payload, headers=user_a_headers)
    assert res.status_code == 201
    data = res.json()["data"]
    farm_id = data["id"]
    assert data["name"] == "Sahyadri High-Tech Agro"
    assert data["state"] == "Maharashtra"
    assert data["district"] == "Nashik"
    assert data["village"] == "Dindori"
    assert data["latitude"] == 20.1985
    assert data["longitude"] == 73.8324
    assert data["total_acres"] == 15.0
    assert "Dindori, Nashik, Maharashtra" in data["location_name"]

    # Verify retrieval preserves all structured fields
    get_res = client.get(f"/api/v1/farms/{farm_id}", headers=user_a_headers)
    assert get_res.status_code == 200
    retrieved = get_res.json()["data"]
    assert retrieved["village"] == "Dindori"
    assert retrieved["district"] == "Nashik"
    assert retrieved["state"] == "Maharashtra"
    assert retrieved["address"] == "Survey No 142/B, Dindori Road"
    assert retrieved["description"] == "Smart viticulture & pomegranate demonstration orchard"
    assert retrieved["latitude"] == 20.1985
    assert retrieved["longitude"] == 73.8324

    # Cleanup
    client.delete(f"/api/v1/farms/{farm_id}", headers=user_a_headers)

def test_farm_area_unit_hectare_conversion(user_a_headers):
    # 10 hectares should convert to approx 24.71 acres
    payload = {
        "name": "Punjab Golden Fields",
        "state": "Punjab",
        "district": "Ludhiana",
        "village": "Jagraon",
        "total_area": 10.0,
        "area_unit": "hectares"
    }
    res = client.post("/api/v1/farms", json=payload, headers=user_a_headers)
    assert res.status_code == 201
    data = res.json()["data"]
    farm_id = data["id"]
    assert data["area_unit"] == "hectares"
    assert data["total_area"] == 10.0
    assert abs(data["total_acres"] - 24.71) < 0.1

    # Update to 12 hectares
    update_res = client.put(
        f"/api/v1/farms/{farm_id}",
        json={"total_area": 12.0, "area_unit": "hectares"},
        headers=user_a_headers
    )
    assert update_res.status_code == 200
    updated = update_res.json()["data"]
    assert updated["total_area"] == 12.0
    assert abs(updated["total_acres"] - 29.65) < 0.1

    # Cleanup
    client.delete(f"/api/v1/farms/{farm_id}", headers=user_a_headers)

def test_farm_cascade_deletion(user_a_headers):
    # Create farm with 2 nested plots
    payload = {
        "name": "Cascade Test Farm",
        "location_name": "Solapur, Maharashtra",
        "total_acres": 8.0,
        "plots": [
            {"name": "Sub-Plot A", "area_acres": 4.0, "soil_type": "Black Loam"},
            {"name": "Sub-Plot B", "area_acres": 4.0, "soil_type": "Red Sandy"}
        ]
    }
    res = client.post("/api/v1/farms", json=payload, headers=user_a_headers)
    assert res.status_code == 201
    data = res.json()["data"]
    farm_id = data["id"]
    plots = data["plots"]
    assert len(plots) == 2
    plot_a_id = plots[0]["id"]
    plot_b_id = plots[1]["id"]

    # Verify plots exist
    assert client.get(f"/api/v1/plots/{plot_a_id}", headers=user_a_headers).status_code == 200
    assert client.get(f"/api/v1/plots/{plot_b_id}", headers=user_a_headers).status_code == 200

    # Delete the parent farm
    del_res = client.delete(f"/api/v1/farms/{farm_id}", headers=user_a_headers)
    assert del_res.status_code == 200

    # Both child plots must be cascaded and return 404
    assert client.get(f"/api/v1/plots/{plot_a_id}", headers=user_a_headers).status_code == 404
    assert client.get(f"/api/v1/plots/{plot_b_id}", headers=user_a_headers).status_code == 404

def test_farm_weather_integration(user_a_headers, user_b_headers):
    # Create farm with coordinates (Nashik, MH)
    farm_res = client.post(
        "/api/v1/farms",
        json={
            "name": "Weather Test Farm",
            "state": "Maharashtra",
            "district": "Nashik",
            "latitude": 19.9975,
            "longitude": 73.7898,
            "total_area": 5.0
        },
        headers=user_a_headers
    )
    farm_id = farm_res.json()["data"]["id"]

    # 1. Fetch weather
    weather_res = client.get(f"/api/v1/farms/{farm_id}/weather", headers=user_a_headers)
    assert weather_res.status_code == 200
    w_data = weather_res.json()["data"]
    assert "current" in w_data
    assert "forecast_days" in w_data
    assert "data_source" in w_data
    assert isinstance(w_data["current"]["temperature"], (int, float))
    assert isinstance(w_data["current"]["humidity_pct"], (int, float))
    assert len(w_data["forecast_days"]) >= 5

    # 2. User B cannot access User A's weather -> 403
    res_b = client.get(f"/api/v1/farms/{farm_id}/weather", headers=user_b_headers)
    assert res_b.status_code == 403

    # Cleanup
    client.delete(f"/api/v1/farms/{farm_id}", headers=user_a_headers)

def test_plot_agriculture_update_and_growth_prediction(user_a_headers, user_b_headers):
    # Create farm and plot
    farm_res = client.post(
        "/api/v1/farms",
        json={
            "name": "Agronomy Test Farm",
            "state": "Punjab",
            "district": "Ludhiana",
            "latitude": 30.9010,
            "longitude": 75.8573,
            "total_area": 8.0
        },
        headers=user_a_headers
    )
    farm_id = farm_res.json()["data"]["id"]

    plot_res = client.post(
        f"/api/v1/farms/{farm_id}/plots",
        json={
            "name": "Wheat Field 1",
            "area_acres": 4.0,
            "soil_type": "Alluvial Silt Loam"
        },
        headers=user_a_headers
    )
    plot_id = plot_res.json()["data"]["id"]

    # 1. Update plot agricultural parameters (Planting date: 45 days ago)
    from datetime import date, timedelta
    planting_date_str = (date.today() - timedelta(days=45)).isoformat()

    agri_payload = {
        "crop_type": "Wheat",
        "crop_variety": "HD-2967 (High Yield)",
        "planting_date": planting_date_str,
        "soil_ph": 6.8,
        "nitrogen_ratio": 120.0,
        "phosphorus_ratio": 60.0,
        "potassium_ratio": 40.0,
        "irrigation_type": "Sprinkler",
        "soil_moisture_pct": 65.0
    }

    update_agri_res = client.put(
        f"/api/v1/plots/{plot_id}/agriculture",
        json=agri_payload,
        headers=user_a_headers
    )
    assert update_agri_res.status_code == 200
    updated_plot = update_agri_res.json()["data"]
    assert updated_plot["crop_type"] == "Wheat"
    assert updated_plot["crop_variety"] == "HD-2967 (High Yield)"
    assert updated_plot["soil_ph"] == 6.8
    assert updated_plot["irrigation_type"] == "Sprinkler"

    # 2. Get Plot Growth GDD Prediction
    growth_res = client.get(f"/api/v1/plots/{plot_id}/growth", headers=user_a_headers)
    assert growth_res.status_code == 200
    g_data = growth_res.json()["data"]
    assert g_data["crop_type"] == "Wheat"
    assert g_data["days_after_planting"] == 45
    assert g_data["thermal_parameters"]["accumulated_gdd"] > 0
    assert g_data["visual_3d_stage"] in ["Seedling", "Vegetative", "Flowering", "Maturity", "Harvested"]
    assert len(g_data["timeline_milestones"]) >= 4
    assert "harvest_window" in g_data

    # 3. Get Farm Batch Growth Predictions
    farm_growth_res = client.get(f"/api/v1/farms/{farm_id}/growth", headers=user_a_headers)
    assert farm_growth_res.status_code == 200
    farm_g_data = farm_growth_res.json()["data"]
    assert any(p["plot_id"] == plot_id for p in farm_g_data)
    target_p = next(p for p in farm_g_data if p["plot_id"] == plot_id)
    assert target_p["crop_type"] == "Wheat"

    # 4. User B cannot access or update User A's plot agriculture/growth
    assert client.put(f"/api/v1/plots/{plot_id}/agriculture", json=agri_payload, headers=user_b_headers).status_code == 403
    assert client.get(f"/api/v1/plots/{plot_id}/growth", headers=user_b_headers).status_code == 403
    assert client.get(f"/api/v1/farms/{farm_id}/growth", headers=user_b_headers).status_code == 403

    # Cleanup
    client.delete(f"/api/v1/farms/{farm_id}", headers=user_a_headers)

def test_gdd_growth_determinism():
    from app.modules.digital_twin.growth_service import GrowthPredictionService
    from datetime import date, timedelta

    p_date = date.today() - timedelta(days=30)

    # Two calculations with identical inputs must produce identical GDD and stage
    result_1 = GrowthPredictionService.calculate_plot_growth(
        plot_id="test-1",
        plot_name="Parcel A",
        crop_type="Maize",
        crop_variety="Pioneer 3396",
        planting_date=p_date,
        latitude=19.99,
        longitude=73.78,
        soil_type="Medium Black Clay Loam",
        irrigation_type="Drip Irrigation"
    )

    result_2 = GrowthPredictionService.calculate_plot_growth(
        plot_id="test-1",
        plot_name="Parcel A",
        crop_type="Maize",
        crop_variety="Pioneer 3396",
        planting_date=p_date,
        latitude=19.99,
        longitude=73.78,
        soil_type="Medium Black Clay Loam",
        irrigation_type="Drip Irrigation"
    )

    assert result_1["thermal_parameters"]["accumulated_gdd"] == result_2["thermal_parameters"]["accumulated_gdd"]
    assert result_1["current_growth_stage"] == result_2["current_growth_stage"]
    assert result_1["growth_progress_pct"] == result_2["growth_progress_pct"]
    assert result_1["harvest_window"]["start_date"] == result_2["harvest_window"]["start_date"]

def test_farm_weather_missing_coordinates(user_a_headers):
    # Farm without GPS coordinates must NOT receive fake Nashik data
    farm_res = client.post(
        "/api/v1/farms",
        json={
            "name": "Uncoordinated Farm",
            "state": "Bihar",
            "district": "Patna",
            "total_area": 3.0
        },
        headers=user_a_headers
    )
    farm_id = farm_res.json()["data"]["id"]

    res = client.get(f"/api/v1/farms/{farm_id}/weather", headers=user_a_headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["latitude"] is None
    assert data["longitude"] is None
    assert data["data_source"] == "No GPS Coordinates Configured"
    assert data["is_fallback"] is True
    assert data["current"]["condition"] == "Coordinates Not Set"

    # Cleanup
    client.delete(f"/api/v1/farms/{farm_id}", headers=user_a_headers)

def test_historical_weather_and_multi_tier_gdd():
    from app.modules.digital_twin.weather_service import WeatherService
    from app.modules.digital_twin.growth_service import GrowthPredictionService
    from datetime import date, timedelta

    today = date.today()
    start_date = (today - timedelta(days=20)).isoformat()
    end_date = (today - timedelta(days=2)).isoformat()

    # 1. Test Historical Weather Retrieval
    hist = WeatherService.get_historical_weather(
        latitude=19.9975,
        longitude=73.7898,
        start_date=start_date,
        end_date=end_date
    )
    assert "records" in hist
    assert len(hist["records"]) >= 15
    first_rec = hist["records"][0]
    assert "temperature_max" in first_rec
    assert "temperature_min" in first_rec
    assert "source" in first_rec

    # 2. Test Multi-Tier GDD with Real Planting Date in the past
    p_date = today - timedelta(days=40)
    growth = GrowthPredictionService.calculate_plot_growth(
        plot_id="hist-plot-1",
        plot_name="Historical Parcel",
        crop_type="Maize",
        crop_variety="Pioneer 3396",
        planting_date=p_date,
        latitude=19.9975,
        longitude=73.7898,
        irrigation_type="Drip Irrigation"
    )
    assert growth["days_after_planting"] == 40
    assert growth["thermal_parameters"]["historical_days_analyzed"] > 0
    assert growth["thermal_parameters"]["historical_gdd"] > 0
    assert "data_sources" in growth
    assert "confidence_tier" in growth["data_sources"]

def test_crop_specific_base_temperatures_and_water_stress():
    from app.modules.digital_twin.growth_service import GrowthPredictionService
    from datetime import date, timedelta

    p_date = date.today() - timedelta(days=25)

    # Wheat (Tbase=4.5) should accumulate significantly more GDD than Cotton (Tbase=15.0) in same weather
    wheat_growth = GrowthPredictionService.calculate_plot_growth(
        plot_id="w-1", plot_name="Wheat", crop_type="Wheat", crop_variety="HD-2967",
        planting_date=p_date, latitude=20.0, longitude=74.0, irrigation_type="Drip Irrigation"
    )
    cotton_growth = GrowthPredictionService.calculate_plot_growth(
        plot_id="c-1", plot_name="Cotton", crop_type="Cotton", crop_variety="Bt Cotton",
        planting_date=p_date, latitude=20.0, longitude=74.0, irrigation_type="Drip Irrigation"
    )

    assert wheat_growth["thermal_parameters"]["base_temperature_c"] == 4.5
    assert cotton_growth["thermal_parameters"]["base_temperature_c"] == 15.0
    assert wheat_growth["thermal_parameters"]["accumulated_gdd"] > cotton_growth["thermal_parameters"]["accumulated_gdd"]

    # Pure thermal GDD principle: accumulation is independent of irrigation water factor
    drip_growth = GrowthPredictionService.calculate_plot_growth(
        plot_id="m-1", plot_name="Maize Drip", crop_type="Maize", crop_variety="Standard",
        planting_date=p_date, latitude=20.0, longitude=74.0, irrigation_type="Drip Irrigation"
    )
    rainfed_growth = GrowthPredictionService.calculate_plot_growth(
        plot_id="m-2", plot_name="Maize Rainfed", crop_type="Maize", crop_variety="Standard",
        planting_date=p_date, latitude=20.0, longitude=74.0, irrigation_type="Rainfed (Dryland)"
    )

    assert drip_growth["thermal_parameters"]["accumulated_gdd"] == rainfed_growth["thermal_parameters"]["accumulated_gdd"]



