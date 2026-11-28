import uuid
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.security import create_access_token
from app.database.connection import SessionLocal, init_db, check_database_connection
from app.database.models.user import User
from app.database.models.equipment import Equipment, EquipmentBooking

# Ensure database tables and columns exist if database is reachable
if check_database_connection()[0]:
    init_db()

client = TestClient(app)

@pytest.fixture
def auth_farmer_headers():
    db = SessionLocal()
    user_id = uuid.uuid4()
    user = User(
        id=user_id,
        email=f"farmer_{user_id.hex[:8]}@agrimind.ai",
        full_name="Farmer Ramesh",
        hashed_password="dummy_password",
        role="FARMER",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.close()
    token = create_access_token(subject=str(user_id))
    return {"Authorization": f"Bearer {token}", "user_id": str(user_id)}

@pytest.fixture
def other_user_headers():
    db = SessionLocal()
    user_id = uuid.uuid4()
    user = User(
        id=user_id,
        email=f"other_{user_id.hex[:8]}@agrimind.ai",
        full_name="Other Farmer",
        hashed_password="dummy_password",
        role="FARMER",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.close()
    token = create_access_token(subject=str(user_id))
    return {"Authorization": f"Bearer {token}", "user_id": str(user_id)}

def test_irrigation_endpoints_require_auth():
    random_id = str(uuid.uuid4())
    res = client.get(f"/api/v1/farms/{random_id}/irrigation")
    assert res.status_code == 401

    res_plot = client.get(f"/api/v1/farms/{random_id}/plots/{random_id}/irrigation")
    assert res_plot.status_code == 401

    res_log = client.post(f"/api/v1/farms/{random_id}/plots/{random_id}/irrigation/record", json={})
    assert res_log.status_code == 401

def test_farm_irrigation_plan_lifecycle(auth_farmer_headers, other_user_headers):
    # 1. Create a test farm
    farm_payload = {
        "name": "Godavari Precision Farm",
        "location_name": "Niphad, Nashik",
        "latitude": 20.08,
        "longitude": 74.11,
        "total_acres": 8.0,
        "boundary_geojson": {
            "type": "Feature",
            "properties": {
                "latitude": 20.08,
                "longitude": 74.11,
            },
            "geometry": {
                "type": "Polygon",
                "coordinates": [[[74.1, 20.0], [74.2, 20.0], [74.2, 20.1], [74.1, 20.1], [74.1, 20.0]]],
            },
        },
    }
    farm_res = client.post("/api/v1/farms", json=farm_payload, headers=auth_farmer_headers)
    assert farm_res.status_code == 201
    farm_id = farm_res.json()["data"]["id"]

    # 2. Create plot with crop, soil, and pump discharge rate
    plot_payload = {
        "name": "Parcel A - Maize Cornfield",
        "area_acres": 3.0,
        "soil_type": "Medium Black Clay Loam",
        "crop_type": "Maize",
        "crop_variety": "Pioneer 3396",
        "planting_date": (datetime.now(timezone.utc) - timedelta(days=45)).isoformat(),
        "irrigation_type": "Drip Irrigation",
        "pump_discharge_lph": 3000.0,
        "soil_moisture_pct": 22.0,
    }
    plot_res = client.post(f"/api/v1/farms/{farm_id}/plots", json=plot_payload, headers=auth_farmer_headers)
    assert plot_res.status_code == 201
    plot_data = plot_res.json()["data"]
    plot_id = plot_data["id"]
    assert plot_data["pump_discharge_lph"] == 3000.0

    # 3. Request farm-wide smart irrigation plan
    plan_res = client.get(f"/api/v1/farms/{farm_id}/irrigation", headers=auth_farmer_headers)
    assert plan_res.status_code == 200
    plan_data = plan_res.json()["data"]
    assert plan_data["farm_id"] == farm_id
    assert "total_farm_water_req_litres" in plan_data
    assert len(plan_data["fields"]) >= 1
    field_rec = plan_data["fields"][0]
    assert field_rec["plot_id"] == plot_id
    assert field_rec["crop_type"] == "Maize"
    assert field_rec["kc"] > 0
    assert field_rec["et0_mm_day"] > 0
    assert field_rec["etc_mm_day"] > 0
    assert field_rec["raw_mm"] > 0
    assert field_rec["taw_mm"] > 0
    assert field_rec["application_efficiency_pct"] == 90.0  # Drip efficiency

    # 4. Request individual plot irrigation recommendation
    rec_res = client.get(f"/api/v1/farms/{farm_id}/plots/{plot_id}/irrigation", headers=auth_farmer_headers)
    assert rec_res.status_code == 200
    rec_data = rec_res.json()["data"]
    assert rec_data["plot_id"] == plot_id
    assert rec_data["pump_discharge_lph"] == 3000.0
    assert rec_data["status"] in [
        "IRRIGATION_REQUIRED",
        "IRRIGATION_RECOMMENDED_SOON",
        "SUFFICIENT_MOISTURE",
        "RAINFALL_EXPECTED",
    ]
    # Pump runtime should be calculated since pump_discharge_lph was provided
    if rec_data["gross_irrigation_req_litres"] > 0:
        assert rec_data["pump_duration_minutes"] is not None
        assert rec_data["pump_duration_hours"] is not None

    # 5. Access control: other user cannot view this farm's irrigation plan
    unauthorized_res = client.get(f"/api/v1/farms/{farm_id}/irrigation", headers=other_user_headers)
    assert unauthorized_res.status_code == 404

    # 6. Log completed irrigation event
    log_payload = {
        "water_applied_litres": 12500.0,
        "duration_minutes": 250,
        "irrigation_method": "Drip Irrigation",
        "source": "MANUAL",
        "notes": "Operated morning drip fertigation cycle",
        "soil_moisture_after": 32.0,
    }
    log_res = client.post(
        f"/api/v1/farms/{farm_id}/plots/{plot_id}/irrigation/record",
        json=log_payload,
        headers=auth_farmer_headers
    )
    assert log_res.status_code == 201
    log_data = log_res.json()["data"]
    assert log_data["water_applied_litres"] == 12500.0
    assert log_data["duration_minutes"] == 250
    assert log_data["soil_moisture_after"] == 32.0

    # 7. Verify irrigation history
    hist_res = client.get(f"/api/v1/farms/{farm_id}/plots/{plot_id}/irrigation/history", headers=auth_farmer_headers)
    assert hist_res.status_code == 200
    hist_list = hist_res.json()["data"]
    assert len(hist_list) >= 1
    assert hist_list[0]["water_applied_litres"] == 12500.0

    # Farm-wide history
    farm_hist_res = client.get(f"/api/v1/farms/{farm_id}/irrigation/history", headers=auth_farmer_headers)
    assert farm_hist_res.status_code == 200
    assert len(farm_hist_res.json()["data"]) >= 1

def test_active_equipment_fleet_query(auth_farmer_headers):
    # 1. Create a test farm
    farm_payload = {
        "name": "Kisan Machinery Hub Farm",
        "location_name": "Nashik",
        "total_acres": 5.0,
    }
    farm_res = client.post("/api/v1/farms", json=farm_payload, headers=auth_farmer_headers)
    farm_id = farm_res.json()["data"]["id"]

    # 2. Add equipment listing & active booking in database
    db = SessionLocal()
    farmer_uid = uuid.UUID(auth_farmer_headers["user_id"])
    farm_uuid = uuid.UUID(farm_id)

    eq = Equipment(
        id=uuid.uuid4(),
        owner_id=farmer_uid,
        name="Mahindra 575 DI Tractor",
        category="Tractor",
        brand="Mahindra",
        model_name="575 DI XP Plus",
        rental_price=800.0,
        pricing_unit="hour",
        location_name="Nashik",
        is_available=True,
    )
    db.add(eq)
    db.flush()

    now = datetime.now(timezone.utc)
    booking = EquipmentBooking(
        id=uuid.uuid4(),
        equipment_id=eq.id,
        renter_id=farmer_uid,
        farm_id=farm_uuid,
        start_date=now - timedelta(days=1),
        end_date=now + timedelta(days=3),
        duration=4.0,
        pricing_unit="day",
        total_price=3200.0,
        status="ACTIVE",
        payment_status="VERIFIED",
    )
    db.add(booking)
    db.commit()
    db.close()

    # 3. Query active equipment endpoint
    eq_res = client.get(f"/api/v1/farms/{farm_id}/equipment/active", headers=auth_farmer_headers)
    assert eq_res.status_code == 200
    eq_data = eq_res.json()["data"]
    assert eq_data["farm_id"] == farm_id
    assert len(eq_data["active_equipment"]) >= 1
    item = eq_data["active_equipment"][0]
    assert item["name"] == "Mahindra 575 DI Tractor"
    assert item["category"] == "Tractor"
    assert item["status"] == "ACTIVE"

def test_crop_stage_kc_variations(auth_farmer_headers):
    # Test that different crops & stages yield distinct FAO-56 Kc values
    farm_payload = {
        "name": "Crop Comparative Farm",
        "location_name": "Nashik",
        "total_acres": 10.0,
    }
    farm_res = client.post("/api/v1/farms", json=farm_payload, headers=auth_farmer_headers)
    farm_id = farm_res.json()["data"]["id"]

    # Create Rice plot (paddy high water demand)
    rice_plot = {
        "name": "Basmati Basin",
        "area_acres": 2.0,
        "soil_type": "Clay Loam",
        "crop_type": "Rice",
        "planting_date": (datetime.now(timezone.utc) - timedelta(days=20)).isoformat(),
        "irrigation_type": "Basin",
    }
    r_res = client.post(f"/api/v1/farms/{farm_id}/plots", json=rice_plot, headers=auth_farmer_headers)
    r_id = r_res.json()["data"]["id"]

    # Create Cotton plot
    cotton_plot = {
        "name": "Bt Cotton Plot",
        "area_acres": 2.0,
        "soil_type": "Deep Black Cotton Soil",
        "crop_type": "Cotton",
        "planting_date": (datetime.now(timezone.utc) - timedelta(days=20)).isoformat(),
        "irrigation_type": "Drip Irrigation",
    }
    c_res = client.post(f"/api/v1/farms/{farm_id}/plots", json=cotton_plot, headers=auth_farmer_headers)
    c_id = c_res.json()["data"]["id"]

    rice_rec = client.get(f"/api/v1/farms/{farm_id}/plots/{r_id}/irrigation", headers=auth_farmer_headers).json()["data"]
    cotton_rec = client.get(f"/api/v1/farms/{farm_id}/plots/{c_id}/irrigation", headers=auth_farmer_headers).json()["data"]

    # Rice initial/early Kc (~1.05) is significantly higher than Cotton early Kc (~0.35)
    assert rice_rec["kc"] > cotton_rec["kc"]
    # Cotton application efficiency with Drip (90%) is higher than Basin (55%)
    assert cotton_rec["application_efficiency_pct"] > rice_rec["application_efficiency_pct"]

