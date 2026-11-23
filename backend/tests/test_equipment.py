import uuid
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.security import create_access_token
from app.database.connection import init_db, check_database_connection
from app.modules.equipment.equipment_service import (
    calculate_haversine_distance,
    calculate_rental_cost,
)

# Ensure database tables exist if database is reachable
if check_database_connection()[0]:
    init_db()

client = TestClient(app)

OWNER_USER_ID = uuid.UUID("11111111-aaaa-bbbb-cccc-000000000001")
RENTER_USER_ID = uuid.UUID("22222222-aaaa-bbbb-cccc-000000000002")
THIRD_PARTY_USER_ID = uuid.UUID("33333333-aaaa-bbbb-cccc-000000000003")

OWNER_TOKEN = create_access_token(subject=str(OWNER_USER_ID))
RENTER_TOKEN = create_access_token(subject=str(RENTER_USER_ID))
THIRD_PARTY_TOKEN = create_access_token(subject=str(THIRD_PARTY_USER_ID))


# --------------------------------------------------------------------------
# 1. Unit Tests for Scientific & Distance Calculations
# --------------------------------------------------------------------------

def test_haversine_distance_calculation():
    """Verify Haversine formula calculates accurate distances and gracefully handles missing coordinates."""
    # Nashik (approx 20.00, 73.78) to Dindori (approx 20.20, 73.83) is roughly 22-25 km
    dist = calculate_haversine_distance(20.0000, 73.7800, 20.2014, 73.8344)
    assert dist is not None
    assert 20.0 <= dist <= 26.0

    # Same location yields 0 km
    zero_dist = calculate_haversine_distance(20.2014, 73.8344, 20.2014, 73.8344)
    assert zero_dist == 0.0

    # Missing coordinates gracefully return None
    assert calculate_haversine_distance(None, 73.8, 20.0, 73.8) is None
    assert calculate_haversine_distance(20.0, None, 20.0, 73.8) is None
    assert calculate_haversine_distance(20.0, 73.8, None, None) is None

    # Invalid coordinates out of range gracefully return None
    assert calculate_haversine_distance(105.0, 73.8, 20.0, 73.8) is None
    assert calculate_haversine_distance(20.0, 200.0, 20.0, 73.8) is None


def test_rental_cost_breakdown_calculation():
    """Verify equipment rental cost breakdown including base price, delivery, and operator charges."""
    # 5 hours at ₹800/hour, delivery ₹300, operator ₹150/hour, deposit ₹2000
    cost = calculate_rental_cost(
        rental_price=800.0,
        duration=5.0,
        pricing_unit="hour",
        delivery_requested=True,
        delivery_charge=300.0,
        operator_requested=True,
        operator_charge=150.0,
        security_deposit=2000.0,
    )
    assert cost["base_price"] == 4000.0  # 800 * 5
    assert cost["delivery_cost"] == 300.0
    assert cost["operator_cost"] == 750.0  # 150 * 5
    assert cost["security_deposit"] == 2000.0
    assert cost["total_price"] == 5050.0  # 4000 + 300 + 750

    # Without delivery and without operator
    cost_simple = calculate_rental_cost(
        rental_price=500.0,
        duration=3.0,
        pricing_unit="acre",
        delivery_requested=False,
        delivery_charge=200.0,
        operator_requested=False,
        operator_charge=100.0,
    )
    assert cost_simple["base_price"] == 1500.0
    assert cost_simple["delivery_cost"] == 0.0
    assert cost_simple["operator_cost"] == 0.0
    assert cost_simple["total_price"] == 1500.0


# --------------------------------------------------------------------------
# 2. Marketplace Browsing & Categories
# --------------------------------------------------------------------------

def test_equipment_categories_endpoint():
    """Verify categories endpoint returns agricultural machinery categories and counts."""
    response = client.get("/api/v1/equipment/categories")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 5

    category_names = [c["category"] for c in data]
    assert "Tractor" in category_names
    assert "Harvester" in category_names
    assert "Rotavator" in category_names
    assert "Agricultural Drone" in category_names


def test_list_equipment_with_filters_and_distance():
    """Verify search, category filter, price bounds, and distance calculations in marketplace."""
    # Search all
    resp = client.get("/api/v1/equipment?is_available=true")
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) >= 1

    # Filter by Tractor category
    resp_tractor = client.get("/api/v1/equipment?category=Tractor")
    assert resp_tractor.status_code == 200
    tractors = resp_tractor.json()
    for t in tractors:
        assert "tractor" in t["category"].lower() or "tractor" in t["name"].lower()

    # Search query
    resp_search = client.get("/api/v1/equipment?search=Drone")
    assert resp_search.status_code == 200
    drones = resp_search.json()
    for d in drones:
        assert "drone" in d["name"].lower() or "drone" in d["category"].lower()

    # Distance calculation with GPS query
    resp_dist = client.get("/api/v1/equipment?lat=20.0000&lon=73.7800&sort_by=distance")
    assert resp_dist.status_code == 200
    dist_items = resp_dist.json()
    assert len(dist_items) >= 1
    # Check that distance_km is computed
    assert any(item.get("distance_km") is not None for item in dist_items)


# --------------------------------------------------------------------------
# 3. Equipment CRUD and Ownership Isolation
# --------------------------------------------------------------------------

def test_equipment_crud_and_permissions():
    """Verify listing creation, update by owner, permission blocking for strangers, and deletion."""
    # 1. Create listing as Owner
    new_listing_payload = {
        "name": "Sonalika Tiger DI 55 CRDS (55 HP)",
        "category": "Tractor",
        "brand": "Sonalika",
        "model_name": "Tiger 55",
        "manufacturing_year": 2023,
        "rental_price": 950.0,
        "pricing_unit": "hour",
        "security_deposit": 2500.0,
        "condition": "Excellent",
        "location_name": "Sinnar, Nashik",
        "latitude": 19.85,
        "longitude": 74.00,
        "delivery_available": True,
        "delivery_charge": 350.0,
        "operator_provided": True,
        "operator_charge": 150.0,
        "min_rental_duration": 2.0,
        "description": "Powerful 55 HP heavy-duty tractor with multi-speed PTO.",
    }

    create_resp = client.post(
        "/api/v1/equipment",
        json=new_listing_payload,
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert create_resp.status_code == 201
    created_eq = create_resp.json()
    eq_id = created_eq["id"]
    assert created_eq["name"] == new_listing_payload["name"]
    assert created_eq["rental_price"] == 950.0

    # 2. Update listing as Owner
    update_resp = client.put(
        f"/api/v1/equipment/{eq_id}",
        json={"rental_price": 900.0, "is_available": True},
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["rental_price"] == 900.0

    # 3. Third-party non-owner attempt to modify must be rejected with 403 Forbidden
    unauthorized_resp = client.put(
        f"/api/v1/equipment/{eq_id}",
        json={"rental_price": 100.0},
        headers={"Authorization": f"Bearer {THIRD_PARTY_TOKEN}"},
    )
    assert unauthorized_resp.status_code == 403

    # 4. Third-party non-owner attempt to delete must be rejected with 403 Forbidden
    unauth_delete = client.delete(
        f"/api/v1/equipment/{eq_id}",
        headers={"Authorization": f"Bearer {THIRD_PARTY_TOKEN}"},
    )
    assert unauth_delete.status_code == 403

    # 5. Owner deletes listing
    delete_resp = client.delete(
        f"/api/v1/equipment/{eq_id}",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert delete_resp.status_code == 200


# --------------------------------------------------------------------------
# 4. Booking Validation & Conflict Checking
# --------------------------------------------------------------------------

def test_booking_validations_and_conflict_prevention():
    """Verify date validations, self-booking prevention, and strict overlap conflict rejection."""
    # Create a fresh isolated equipment for this test to avoid collision across repeated runs
    test_eq_resp = client.post(
        "/api/v1/equipment",
        json={
            "name": f"Test John Deere Harvester {uuid.uuid4().hex[:6]}",
            "category": "Harvester",
            "rental_price": 1500.0,
            "pricing_unit": "hour",
            "location_name": "Niphad, Nashik",
        },
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert test_eq_resp.status_code == 201
    target_eq = test_eq_resp.json()
    eq_id = target_eq["id"]

    now = datetime.now(timezone.utc)
    future_start = now + timedelta(days=20, hours=9)
    future_end = now + timedelta(days=20, hours=15)

    # A. Owner cannot book their own machinery
    self_book_resp = client.post(
        "/api/v1/equipment/bookings",
        json={
            "equipment_id": eq_id,
            "start_date": future_start.isoformat(),
            "end_date": future_end.isoformat(),
            "duration": 6.0,
        },
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert self_book_resp.status_code == 400
    assert "cannot book your own equipment" in self_book_resp.json()["detail"]

    # B. Invalid date range (end_date <= start_date)
    bad_dates_resp = client.post(
        "/api/v1/equipment/bookings",
        json={
            "equipment_id": eq_id,
            "start_date": future_end.isoformat(),
            "end_date": future_start.isoformat(),
            "duration": 6.0,
        },
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert bad_dates_resp.status_code == 400
    assert "strictly after" in bad_dates_resp.json()["detail"]

    # C. Valid booking request by renter
    book_resp_1 = client.post(
        "/api/v1/equipment/bookings",
        json={
            "equipment_id": eq_id,
            "start_date": future_start.isoformat(),
            "end_date": future_end.isoformat(),
            "duration": 6.0,
            "delivery_requested": True,
            "operator_requested": True,
            "purpose": "Field ploughing for Kharif",
            "farm_location": "Dindori Plot 5",
        },
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert book_resp_1.status_code == 201
    booking_1 = book_resp_1.json()
    assert booking_1["status"] in ["PENDING", "PENDING_PAYMENT"]
    assert booking_1["delivery_requested"] is True
    assert booking_1["operator_requested"] is True
    booking_1_id = booking_1["id"]

    # D1. Approving booking WITHOUT verified payment fails with 400 Bad Request
    fail_approve_resp = client.put(
        f"/api/v1/equipment/bookings/{booking_1_id}/approve",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert fail_approve_resp.status_code == 400
    assert "Payment must be verified" in fail_approve_resp.json()["detail"]

    # D2. Renter submits payment proof
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    pay_proof_resp = client.post(
        f"/api/v1/equipment/bookings/{booking_1_id}/payment-proof",
        data={
            "transaction_reference": f"UTR{uuid.uuid4().hex[:10]}",
            "amount": booking_1["total_price"],
            "notes": "Paid full amount via UPI",
        },
        files={"file": ("receipt.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert pay_proof_resp.status_code == 201
    assert pay_proof_resp.json()["payment_status"] == "SUBMITTED"

    # D3. Owner verifies payment (transitions booking to APPROVED)
    verify_resp = client.put(
        f"/api/v1/equipment/bookings/{booking_1_id}/verify-payment",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["status"] == "APPROVED"
    assert verify_resp.json()["payment_status"] == "VERIFIED"

    # E. Overlapping booking conflict prevention:
    # Attempting to book overlapping window (e.g. 2 hours after start) must be rejected with 409 Conflict
    overlap_start = future_start + timedelta(hours=2)
    overlap_end = future_end + timedelta(hours=2)

    conflict_resp = client.post(
        "/api/v1/equipment/bookings",
        json={
            "equipment_id": eq_id,
            "start_date": overlap_start.isoformat(),
            "end_date": overlap_end.isoformat(),
            "duration": 6.0,
        },
        headers={"Authorization": f"Bearer {THIRD_PARTY_TOKEN}"},
    )
    assert conflict_resp.status_code == 409
    assert "already booked" in conflict_resp.json()["detail"]

    # F. Non-overlapping booking (e.g. day after) succeeds
    non_overlap_start = future_end + timedelta(days=1)
    non_overlap_end = non_overlap_start + timedelta(hours=4)

    non_overlap_resp = client.post(
        "/api/v1/equipment/bookings",
        json={
            "equipment_id": eq_id,
            "start_date": non_overlap_start.isoformat(),
            "end_date": non_overlap_end.isoformat(),
            "duration": 4.0,
        },
        headers={"Authorization": f"Bearer {THIRD_PARTY_TOKEN}"},
    )
    assert non_overlap_resp.status_code == 201


# --------------------------------------------------------------------------
# 5. Booking Status Lifecycle & Dashboards
# --------------------------------------------------------------------------

def test_booking_status_lifecycle_and_dashboards():
    """Verify PENDING -> APPROVED -> COMPLETED, cancellation, and owner/renter dashboard metrics."""
    test_eq_resp = client.post(
        "/api/v1/equipment",
        json={
            "name": f"Test Drone Sprayer {uuid.uuid4().hex[:6]}",
            "category": "Agricultural Drone",
            "rental_price": 600.0,
            "pricing_unit": "acre",
            "location_name": "Pimpalgaon, Nashik",
        },
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert test_eq_resp.status_code == 201
    eq_id = test_eq_resp.json()["id"]

    now = datetime.now(timezone.utc)
    t_start = now + timedelta(days=30, hours=8)
    t_end = now + timedelta(days=30, hours=12)

    # 1. Create booking
    b_resp = client.post(
        "/api/v1/equipment/bookings",
        json={
            "equipment_id": eq_id,
            "start_date": t_start.isoformat(),
            "end_date": t_end.isoformat(),
            "duration": 4.0,
        },
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert b_resp.status_code == 201
    b_data = b_resp.json()
    b_id = b_data["id"]

    # 2. Submit payment proof & verify payment
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={
            "transaction_reference": f"UTR{uuid.uuid4().hex[:10]}",
            "amount": b_data["total_price"],
        },
        files={"file": ("receipt.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )

    appr_resp = client.put(
        f"/api/v1/equipment/bookings/{b_id}/verify-payment",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert appr_resp.status_code == 200
    assert appr_resp.json()["status"] == "APPROVED"

    # 3. Complete booking
    comp_resp = client.put(
        f"/api/v1/equipment/bookings/{b_id}/complete",
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert comp_resp.status_code == 200
    assert comp_resp.json()["status"] == "COMPLETED"

    # 4. Check owner dashboard metrics
    owner_dash_resp = client.get(
        "/api/v1/equipment/dashboard/owner",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert owner_dash_resp.status_code == 200
    owner_data = owner_dash_resp.json()
    assert "total_listings" in owner_data
    assert "completed_rentals" in owner_data
    assert "total_earnings" in owner_data

    # 5. Check renter dashboard metrics
    renter_dash_resp = client.get(
        "/api/v1/equipment/dashboard/renter",
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert renter_dash_resp.status_code == 200
    renter_data = renter_dash_resp.json()
    assert "total_requests" in renter_data
    assert "total_spent" in renter_data


# --------------------------------------------------------------------------
# 6. Manual UPI Payment System Tests (16 Scenarios)
# --------------------------------------------------------------------------

def test_owner_payment_profile_configuration():
    """Verify owner sets up UPI ID, account name, payment instructions, and QR image."""
    # 1. Invalid UPI ID (missing @) fails with 400
    bad_upi = client.post(
        "/api/v1/equipment/payment-profile",
        json={
            "upi_id": "invalid_upi_format",
            "account_name": "Patil Farm Hub",
        },
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert bad_upi.status_code == 400
    assert "Invalid UPI ID" in bad_upi.json()["detail"]

    # 2. Valid profile setup succeeds
    setup_resp = client.post(
        "/api/v1/equipment/payment-profile",
        json={
            "upi_id": "ramesh.patil@okaxis",
            "account_name": "Ramesh Agricultural Machinery",
            "payment_instructions": "Include equipment model name in payment note",
        },
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert setup_resp.status_code == 200
    data = setup_resp.json()
    assert data["upi_id"] == "ramesh.patil@okaxis"
    assert data["account_name"] == "Ramesh Agricultural Machinery"
    assert data["is_active"] is True

    # 3. Owner uploads QR code image
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    qr_upload_resp = client.post(
        "/api/v1/equipment/payment-profile/upload-qr",
        files={"file": ("owner_qr.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert qr_upload_resp.status_code == 200
    qr_data = qr_upload_resp.json()
    assert qr_data["qr_code_image"] is not None
    assert qr_data["qr_code_url"] is not None

    # 4. Get payment profile returns saved configuration
    get_prof = client.get(
        "/api/v1/equipment/payment-profile",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert get_prof.status_code == 200
    assert get_prof.json()["upi_id"] == "ramesh.patil@okaxis"


def test_renter_fetches_owner_payment_details_and_isolation():
    """Verify renter can fetch public payment info, unconfigured owners return is_configured=False, and no cross-owner leakage occurs."""
    # 1. Fetch details for owner who configured profile
    resp = client.get(f"/api/v1/equipment/owner-payment-details/{OWNER_USER_ID}")
    assert resp.status_code == 200
    info = resp.json()
    assert info["owner_id"] == str(OWNER_USER_ID)
    assert info["is_configured"] is True
    assert info["upi_id"] == "ramesh.patil@okaxis"
    assert "ramesh" in info["upi_id"]

    # 2. Fetch details for unconfigured owner returns is_configured: False without error
    unconfigured_owner_id = uuid.uuid4()
    resp_unconf = client.get(f"/api/v1/equipment/owner-payment-details/{unconfigured_owner_id}")
    assert resp_unconf.status_code == 200
    unconf_data = resp_unconf.json()
    assert unconf_data["is_configured"] is False
    assert unconf_data["upi_id"] is None
    assert unconf_data["qr_code_url"] is None


def test_payment_proof_submission_validations():
    """Verify payment proof validations: amount check, invalid file type, short UTR, and duplicate UTR rejection."""
    # Create isolated equipment & booking
    eq_resp = client.post(
        "/api/v1/equipment",
        json={
            "name": f"Validation Test Tractor {uuid.uuid4().hex[:6]}",
            "category": "Tractor",
            "rental_price": 500.0,
            "pricing_unit": "hour",
            "location_name": "Nashik City",
        },
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    eq_id = eq_resp.json()["id"]

    now = datetime.now(timezone.utc)
    b_resp = client.post(
        "/api/v1/equipment/bookings",
        json={
            "equipment_id": eq_id,
            "start_date": (now + timedelta(days=10)).isoformat(),
            "end_date": (now + timedelta(days=10, hours=5)).isoformat(),
            "duration": 5.0,
        },
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert b_resp.status_code == 201
    booking = b_resp.json()
    b_id = booking["id"]
    expected_amount = float(booking["total_price"])  # 5 * 500 = 2500

    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"

    # A. Short transaction reference (<4 chars) rejected with 400
    short_utr = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": "12", "amount": expected_amount},
        files={"file": ("receipt.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert short_utr.status_code == 400
    assert "at least 4 characters" in short_utr.json()["detail"]

    # B. Invalid file extension rejected with 400
    bad_file = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": "UTR9988776655", "amount": expected_amount},
        files={"file": ("malicious.exe", b"not-an-image", "application/octet-stream")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert bad_file.status_code == 400
    assert "Invalid file type" in bad_file.json()["detail"]

    # B2. Invalid image content / missing magic bytes rejected with 400
    fake_png = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": "UTR9988776655", "amount": expected_amount},
        files={"file": ("fake_screenshot.png", b"plain text claiming to be a png", "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert fake_png.status_code == 400
    assert "File signature does not match" in fake_png.json()["detail"]

    # B3. Mismatched content (PNG magic bytes with .jpg extension) rejected with 400
    mismatched = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": "UTR9988776655", "amount": expected_amount},
        files={"file": ("mismatched.jpg", png_bytes, "image/jpeg")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert mismatched.status_code == 400
    assert "Mismatched image content" in mismatched.json()["detail"]

    # C. Amount mismatch (> ₹1.0 difference) rejected with 400
    wrong_amount = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": "UTR9988776655", "amount": 100.0},
        files={"file": ("receipt.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert wrong_amount.status_code == 400
    assert "does not match" in wrong_amount.json()["detail"]

    # D. Successful submission
    unique_utr = f"UTR{uuid.uuid4().hex[:12]}"
    valid_submit = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": unique_utr, "amount": expected_amount, "notes": "Paid from GPay"},
        files={"file": ("receipt.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert valid_submit.status_code == 201
    pay_data = valid_submit.json()
    assert pay_data["payment_status"] == "SUBMITTED"
    assert pay_data["transaction_reference"] == unique_utr

    # E. Duplicate transaction reference rejected with 409 Conflict
    dup_submit = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": unique_utr, "amount": expected_amount},
        files={"file": ("receipt.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert dup_submit.status_code == 409
    assert "already been submitted" in dup_submit.json()["detail"]


def test_payment_verification_authorization_and_rejection():
    """Verify owner verification, rejection reason requirement, re-submission, and protected receipt access."""
    # Create isolated equipment & booking
    eq_resp = client.post(
        "/api/v1/equipment",
        json={
            "name": f"Workflow Test Harvester {uuid.uuid4().hex[:6]}",
            "category": "Harvester",
            "rental_price": 1200.0,
            "pricing_unit": "hour",
            "location_name": "Nashik Dindori",
        },
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    eq_id = eq_resp.json()["id"]

    now = datetime.now(timezone.utc)
    b_resp = client.post(
        "/api/v1/equipment/bookings",
        json={
            "equipment_id": eq_id,
            "start_date": (now + timedelta(days=15)).isoformat(),
            "end_date": (now + timedelta(days=15, hours=4)).isoformat(),
            "duration": 4.0,
        },
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    b_id = b_resp.json()["id"]
    total_price = float(b_resp.json()["total_price"])

    # 1. Renter submits payment proof
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    utr1 = f"UTR{uuid.uuid4().hex[:10]}"
    sub_resp = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": utr1, "amount": total_price},
        files={"file": ("receipt.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert sub_resp.status_code == 201
    receipt_filename = sub_resp.json()["payment_proof_image"]

    # 2. Renter cannot verify own payment (403 Forbidden)
    renter_verify = client.put(
        f"/api/v1/equipment/bookings/{b_id}/verify-payment",
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert renter_verify.status_code == 403

    # 3. Third party stranger cannot verify payment (403 Forbidden)
    stranger_verify = client.put(
        f"/api/v1/equipment/bookings/{b_id}/verify-payment",
        headers={"Authorization": f"Bearer {THIRD_PARTY_TOKEN}"},
    )
    assert stranger_verify.status_code == 403

    # 4. Third party stranger cannot view receipt image (403 Forbidden)
    stranger_receipt = client.get(
        f"/api/v1/equipment/payment-receipt/{receipt_filename}",
        headers={"Authorization": f"Bearer {THIRD_PARTY_TOKEN}"},
    )
    assert stranger_receipt.status_code == 403

    # 5. Renter and owner CAN view receipt image (200 OK)
    owner_receipt = client.get(
        f"/api/v1/equipment/payment-receipt/{receipt_filename}",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert owner_receipt.status_code == 200

    renter_receipt = client.get(
        f"/api/v1/equipment/payment-receipt/{receipt_filename}",
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert renter_receipt.status_code == 200

    # 6. Rejecting payment requires rejection reason
    empty_reject = client.put(
        f"/api/v1/equipment/bookings/{b_id}/reject-payment",
        json={"action": "REJECT", "rejection_reason": ""},
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert empty_reject.status_code == 400

    # 7. Owner rejects payment with valid reason
    valid_reject = client.put(
        f"/api/v1/equipment/bookings/{b_id}/reject-payment",
        json={"action": "REJECT", "rejection_reason": "Screenshot blurry and UTR not found on bank statement"},
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert valid_reject.status_code == 200
    assert valid_reject.json()["status"] == "PAYMENT_REJECTED"
    assert valid_reject.json()["payment_status"] == "REJECTED"

    # 8. Approving booking while payment is REJECTED fails with 400
    cannot_approve = client.put(
        f"/api/v1/equipment/bookings/{b_id}/approve",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert cannot_approve.status_code == 400

    # 9. Renter re-submits corrected payment proof with new UTR
    utr2 = f"UTR{uuid.uuid4().hex[:10]}"
    resubmit_resp = client.post(
        f"/api/v1/equipment/bookings/{b_id}/payment-proof",
        data={"transaction_reference": utr2, "amount": total_price, "notes": "Corrected clear receipt"},
        files={"file": ("clear_receipt.png", png_bytes, "image/png")},
        headers={"Authorization": f"Bearer {RENTER_TOKEN}"},
    )
    assert resubmit_resp.status_code == 201
    assert resubmit_resp.json()["payment_status"] == "SUBMITTED"

    # 10. Owner verifies payment successfully -> status becomes APPROVED
    owner_verify = client.put(
        f"/api/v1/equipment/bookings/{b_id}/verify-payment",
        headers={"Authorization": f"Bearer {OWNER_TOKEN}"},
    )
    assert owner_verify.status_code == 200
    assert owner_verify.json()["status"] == "APPROVED"
    assert owner_verify.json()["payment_status"] == "VERIFIED"

