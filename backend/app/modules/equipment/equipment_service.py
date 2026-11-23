import math
import uuid
from typing import Optional, List, Dict, Any
from datetime import datetime
from sqlalchemy.orm import Session
from app.database.models.equipment import Equipment, EquipmentBooking
from app.database.models.user import User

# --------------------------------------------------------------------------
# Haversine Distance Calculation
# --------------------------------------------------------------------------
def calculate_haversine_distance(
    lat1: Optional[float],
    lon1: Optional[float],
    lat2: Optional[float],
    lon2: Optional[float],
) -> Optional[float]:
    """
    Computes great-circle distance between two GPS coordinates in kilometers.
    Returns None gracefully if either coordinate set is missing.
    """
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return None
    try:
        lat1_f, lon1_f, lat2_f, lon2_f = float(lat1), float(lon1), float(lat2), float(lon2)
        if not (-90.0 <= lat1_f <= 90.0 and -180.0 <= lon1_f <= 180.0):
            return None
        if not (-90.0 <= lat2_f <= 90.0 and -180.0 <= lon2_f <= 180.0):
            return None

        R = 6371.0  # Earth's radius in kilometers
        dlat = math.radians(lat2_f - lat1_f)
        dlon = math.radians(lon2_f - lon1_f)
        a = (
            math.sin(dlat / 2.0) ** 2
            + math.cos(math.radians(lat1_f))
            * math.cos(math.radians(lat2_f))
            * math.sin(dlon / 2.0) ** 2
        )
        c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
        return round(R * c, 1)
    except Exception:
        return None


# --------------------------------------------------------------------------
# Cost Estimator
# --------------------------------------------------------------------------
def calculate_rental_cost(
    rental_price: float,
    duration: float,
    pricing_unit: str = "hour",
    delivery_requested: bool = False,
    delivery_charge: float = 0.0,
    operator_requested: bool = False,
    operator_charge: float = 0.0,
    security_deposit: float = 0.0,
) -> Dict[str, float]:
    """
    Computes transparent cost breakdown for equipment rental:
    - Base price = rental_price * duration
    - Delivery cost = flat fee if requested
    - Operator cost = operator_charge * duration (or flat depending on unit)
    - Security deposit = refundable deposit
    - Total price = base + delivery + operator
    """
    duration_val = max(0.1, float(duration))
    base_price = round(float(rental_price) * duration_val, 2)
    delivery_cost = round(float(delivery_charge), 2) if delivery_requested else 0.0
    
    # If operator is hourly or daily, multiply by duration; if per acre, multiply by acres
    operator_cost = round(float(operator_charge) * duration_val, 2) if operator_requested else 0.0
    dep_val = round(float(security_deposit), 2)
    total_price = round(base_price + delivery_cost + operator_cost, 2)

    return {
        "base_price": base_price,
        "delivery_cost": delivery_cost,
        "operator_cost": operator_cost,
        "security_deposit": dep_val,
        "total_price": total_price,
    }


# --------------------------------------------------------------------------
# Overlap Conflict Checking
# --------------------------------------------------------------------------
def check_booking_overlap_db(
    db: Session,
    equipment_id: uuid.UUID,
    start_date: datetime,
    end_date: datetime,
    exclude_booking_id: Optional[uuid.UUID] = None,
) -> bool:
    """
    Returns True if an APPROVED or ACTIVE booking already exists on this equipment
    that overlaps with [start_date, end_date].
    Overlap rule: existing.start_date < end_date AND existing.end_date > start_date
    """
    query = db.query(EquipmentBooking).filter(
        EquipmentBooking.equipment_id == equipment_id,
        EquipmentBooking.status.in_(["APPROVED", "ACTIVE"]),
        EquipmentBooking.start_date < end_date,
        EquipmentBooking.end_date > start_date,
    )
    if exclude_booking_id:
        query = query.filter(EquipmentBooking.id != exclude_booking_id)
    return query.first() is not None


# --------------------------------------------------------------------------
# Seed Data for In-Memory Fallback & Demo Stability
# --------------------------------------------------------------------------
DEMO_OWNER_ID = uuid.UUID("11111111-aaaa-bbbb-cccc-000000000001")
DEMO_RENTER_ID = uuid.UUID("22222222-aaaa-bbbb-cccc-000000000002")

SEED_EQUIPMENT_LIST: List[Dict[str, Any]] = [
    {
        "id": uuid.UUID("ee000001-0000-0000-0000-000000000001"),
        "owner_id": DEMO_OWNER_ID,
        "owner_name": "Ramesh Patil",
        "owner_phone": "+91 98221 45678",
        "name": "Mahindra 575 DI Tractor (45 HP)",
        "category": "Tractor",
        "description": "High-efficiency 45 HP diesel utility tractor with power steering and dual-clutch transmission. Ideal for primary and secondary tillage, rotavator operations, and trailer haulage.",
        "brand": "Mahindra",
        "model_name": "575 DI Sarpanch",
        "manufacturing_year": 2022,
        "image_url": "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80",
        "rental_price": 800.0,
        "pricing_unit": "hour",
        "security_deposit": 2000.0,
        "condition": "Excellent",
        "location_name": "Dindori Rural, Nashik",
        "latitude": 20.2014,
        "longitude": 73.8344,
        "delivery_available": True,
        "delivery_charge": 300.0,
        "operator_provided": True,
        "operator_charge": 150.0,
        "is_available": True,
        "min_rental_duration": 2.0,
        "max_rental_duration": 48.0,
        "rating": 4.9,
        "total_bookings_count": 14,
        "created_at": datetime(2026, 1, 15, 9, 0),
        "updated_at": datetime(2026, 1, 15, 9, 0),
    },
    {
        "id": uuid.UUID("ee000001-0000-0000-0000-000000000002"),
        "owner_id": DEMO_OWNER_ID,
        "owner_name": "Kisan Cooperative Pool",
        "owner_phone": "+91 98220 22334",
        "name": "Shaktiman Regular Rotavator (6 Feet)",
        "category": "Rotavator",
        "description": "Heavy-duty 42-blade rotary tiller for fine seedbed preparation. Incorporates crop residues cleanly into soil, enhancing moisture retention.",
        "brand": "Shaktiman",
        "model_name": "SRT-6",
        "manufacturing_year": 2023,
        "image_url": "https://images.unsplash.com/photo-1589923188900-85dae523342b?auto=format&fit=crop&w=800&q=80",
        "rental_price": 450.0,
        "pricing_unit": "hour",
        "security_deposit": 1000.0,
        "condition": "Excellent",
        "location_name": "Pimpalgaon Baswant, Nashik",
        "latitude": 20.1700,
        "longitude": 73.9800,
        "delivery_available": True,
        "delivery_charge": 200.0,
        "operator_provided": False,
        "operator_charge": 0.0,
        "is_available": True,
        "min_rental_duration": 2.0,
        "max_rental_duration": 24.0,
        "rating": 4.8,
        "total_bookings_count": 9,
        "created_at": datetime(2026, 2, 1, 10, 0),
        "updated_at": datetime(2026, 2, 1, 10, 0),
    },
    {
        "id": uuid.UUID("ee000001-0000-0000-0000-000000000003"),
        "owner_id": uuid.UUID("33333333-aaaa-bbbb-cccc-000000000003"),
        "owner_name": "Sanjay Deshmukh",
        "owner_phone": "+91 98225 67890",
        "name": "Claas Crop Tiger 30 Combine Harvester",
        "category": "Harvester",
        "description": "Compact track combine harvester specialized for paddy, maize, and soybean harvesting in damp soils. Minimizes grain shatter loss.",
        "brand": "Claas",
        "model_name": "Crop Tiger 30 Terra Trac",
        "manufacturing_year": 2021,
        "image_url": "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=800&q=80",
        "rental_price": 2200.0,
        "pricing_unit": "hour",
        "security_deposit": 5000.0,
        "condition": "Good",
        "location_name": "Niphad, Nashik",
        "latitude": 20.0811,
        "longitude": 74.1089,
        "delivery_available": True,
        "delivery_charge": 800.0,
        "operator_provided": True,
        "operator_charge": 300.0,
        "is_available": True,
        "min_rental_duration": 3.0,
        "max_rental_duration": 72.0,
        "rating": 4.7,
        "total_bookings_count": 6,
        "created_at": datetime(2026, 2, 10, 11, 0),
        "updated_at": datetime(2026, 2, 10, 11, 0),
    },
    {
        "id": uuid.UUID("ee000001-0000-0000-0000-000000000004"),
        "owner_id": DEMO_OWNER_ID,
        "owner_name": "Sahyadri Agrotech Hub",
        "owner_phone": "+91 98227 12345",
        "name": "DJI Agras T40 Agricultural Drone",
        "category": "Agricultural Drone",
        "description": "40 kg spraying payload drone equipped with omnidirectional radar and dual atomized centrifugal spray discs. Performs ultra-precise crop foliar sprays and nitrogen fertilization.",
        "brand": "DJI",
        "model_name": "Agras T40",
        "manufacturing_year": 2024,
        "image_url": "https://images.unsplash.com/photo-1527977966376-1c8408f9f108?auto=format&fit=crop&w=800&q=80",
        "rental_price": 500.0,
        "pricing_unit": "acre",
        "security_deposit": 3000.0,
        "condition": "Excellent",
        "location_name": "Nashik Road Tech Hub",
        "latitude": 19.9500,
        "longitude": 73.8400,
        "delivery_available": True,
        "delivery_charge": 400.0,
        "operator_provided": True,
        "operator_charge": 100.0,
        "is_available": True,
        "min_rental_duration": 2.0,
        "max_rental_duration": 50.0,
        "rating": 5.0,
        "total_bookings_count": 22,
        "created_at": datetime(2026, 2, 15, 8, 30),
        "updated_at": datetime(2026, 2, 15, 8, 30),
    },
    {
        "id": uuid.UUID("ee000001-0000-0000-0000-000000000005"),
        "owner_id": DEMO_OWNER_ID,
        "owner_name": "Vikas Agro Services",
        "owner_phone": "+91 98223 34455",
        "name": "AgriPro Automatic Seed Cum Fertilizer Drill (9 Tynes)",
        "category": "Seed Drill",
        "description": "Calibrated precision mechanical seed drill with simultaneous basal fertilizer metering. Supports wheat, maize, soybean, and gram sowing with uniform depth control.",
        "brand": "AgriPro",
        "model_name": "AP-SD9",
        "manufacturing_year": 2023,
        "image_url": "https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=800&q=80",
        "rental_price": 350.0,
        "pricing_unit": "hour",
        "security_deposit": 800.0,
        "condition": "Good",
        "location_name": "Sinnar Rural, Nashik",
        "latitude": 19.8500,
        "longitude": 73.9900,
        "delivery_available": True,
        "delivery_charge": 250.0,
        "operator_provided": False,
        "operator_charge": 0.0,
        "is_available": True,
        "min_rental_duration": 2.0,
        "max_rental_duration": 20.0,
        "rating": 4.6,
        "total_bookings_count": 8,
        "created_at": datetime(2026, 2, 18, 14, 0),
        "updated_at": datetime(2026, 2, 18, 14, 0),
    },
    {
        "id": uuid.UUID("ee000001-0000-0000-0000-000000000006"),
        "owner_id": DEMO_OWNER_ID,
        "owner_name": "Kisan Cooperative Pool",
        "owner_phone": "+91 98220 22334",
        "name": "Aspee HTP Tractor Mounted Boom Sprayer (400L)",
        "category": "Sprayer",
        "description": "Tractor-mounted 400-liter chemical tank with 12-meter hydraulic folding boom and anti-drip nozzles. Exceptional canopy penetration for pest management.",
        "brand": "Aspee",
        "model_name": "HTP-400B",
        "manufacturing_year": 2022,
        "image_url": "https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=800&q=80",
        "rental_price": 400.0,
        "pricing_unit": "hour",
        "security_deposit": 1200.0,
        "condition": "Good",
        "location_name": "Panchavati, Nashik",
        "latitude": 20.0100,
        "longitude": 73.7900,
        "delivery_available": False,
        "delivery_charge": 0.0,
        "operator_provided": False,
        "operator_charge": 0.0,
        "is_available": True,
        "min_rental_duration": 1.0,
        "max_rental_duration": 12.0,
        "rating": 4.7,
        "total_bookings_count": 11,
        "created_at": datetime(2026, 2, 20, 16, 0),
        "updated_at": datetime(2026, 2, 20, 16, 0),
    },
]

SEED_BOOKINGS_LIST: List[Dict[str, Any]] = [
    {
        "id": uuid.UUID("bb000001-0000-0000-0000-000000000001"),
        "equipment_id": uuid.UUID("ee000001-0000-0000-0000-000000000001"),
        "equipment_name": "Mahindra 575 DI Tractor (45 HP)",
        "equipment_category": "Tractor",
        "equipment_image_url": "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80",
        "owner_id": DEMO_OWNER_ID,
        "owner_name": "Ramesh Patil",
        "owner_phone": "+91 98221 45678",
        "renter_id": DEMO_RENTER_ID,
        "renter_name": "Balram Patil",
        "renter_phone": "+91 98765 43210",
        "farm_id": None,
        "farm_name": "Patil Family Farm (Plot 1)",
        "start_date": datetime(2026, 11, 28, 8, 0),
        "end_date": datetime(2026, 11, 28, 14, 0),
        "duration": 6.0,
        "pricing_unit": "hour",
        "base_price": 4800.0,
        "delivery_cost": 300.0,
        "operator_cost": 900.0,
        "security_deposit": 2000.0,
        "total_price": 6000.0,
        "delivery_requested": True,
        "operator_requested": True,
        "purpose": "Primary tillage and deep soil loosening for Kharif sowing",
        "farm_location": "Dindori Farm 1, Gat No. 42",
        "notes": "Field gate is on eastern roadside",
        "status": "APPROVED",
        "payment_status": "VERIFIED",
        "rejection_reason": None,
        "cancellation_reason": None,
        "created_at": datetime(2026, 11, 22, 10, 0),
        "updated_at": datetime(2026, 11, 22, 10, 30),
    },
    {
        "id": uuid.UUID("bb000001-0000-0000-0000-000000000002"),
        "equipment_id": uuid.UUID("ee000001-0000-0000-0000-000000000004"),
        "equipment_name": "DJI Agras T40 Agricultural Drone",
        "equipment_category": "Agricultural Drone",
        "equipment_image_url": "https://images.unsplash.com/photo-1527977966376-1c8408f9f108?auto=format&fit=crop&w=800&q=80",
        "owner_id": DEMO_OWNER_ID,
        "owner_name": "Sahyadri Agrotech Hub",
        "owner_phone": "+91 98227 12345",
        "renter_id": DEMO_RENTER_ID,
        "renter_name": "Balram Patil",
        "renter_phone": "+91 98765 43210",
        "farm_id": None,
        "farm_name": "Patil Family Farm (Plot 2)",
        "start_date": datetime(2026, 12, 2, 7, 0),
        "end_date": datetime(2026, 12, 2, 11, 0),
        "duration": 5.0,
        "pricing_unit": "acre",
        "base_price": 2500.0,
        "delivery_cost": 400.0,
        "operator_cost": 500.0,
        "security_deposit": 3000.0,
        "total_price": 3400.0,
        "delivery_requested": True,
        "operator_requested": True,
        "purpose": "Targeted micronutrient foliar spray",
        "farm_location": "Dindori Farm 2",
        "notes": "Early morning flight preferred before wind speed picks up",
        "status": "PENDING_PAYMENT",
        "payment_status": "PENDING_PAYMENT",
        "rejection_reason": None,
        "cancellation_reason": None,
        "created_at": datetime(2026, 11, 23, 11, 0),
        "updated_at": datetime(2026, 11, 23, 11, 0),
    },
]


# --------------------------------------------------------------------------
# Secure File Upload and Image Validation for UPI Payments
# --------------------------------------------------------------------------
import os
from pathlib import Path

# Upload directories
UPLOAD_DIR = Path(__file__).resolve().parent.parent.parent.parent / "uploads"
OWNER_QR_DIR = UPLOAD_DIR / "owner_qrs"
PAYMENT_RECEIPTS_DIR = UPLOAD_DIR / "payment_receipts"

OWNER_QR_DIR.mkdir(parents=True, exist_ok=True)
PAYMENT_RECEIPTS_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_MIME_TYPES = {"image/png", "image/jpeg", "image/pjpeg", "image/webp"}
MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB


def detect_image_type(file_bytes: bytes) -> Optional[str]:
    """
    Inspects leading binary file signatures/magic bytes to determine true image format.
    Returns:
        '.png', '.jpg', or '.webp' if signature matches.
        None if file signature does not match supported image formats.
    """
    if len(file_bytes) < 12:
        return None
    if file_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if file_bytes.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if file_bytes[:4] == b"RIFF" and file_bytes[8:12] == b"WEBP":
        return ".webp"
    return None


def validate_and_save_image(
    file_bytes: bytes,
    original_filename: str,
    target_dir: Path,
    content_type: Optional[str] = None,
) -> str:
    """
    Validates file extension, size, content type, and binary magic bytes.
    Saves file with a random UUID hex filename to prevent collisions and directory traversal.
    Returns the saved filename.
    """
    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        raise ValueError("File size exceeds 5MB limit")
    if len(file_bytes) == 0:
        raise ValueError("Uploaded file is empty")

    ext = Path(original_filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Invalid file type '{ext}'. Allowed extensions: {', '.join(sorted(ALLOWED_EXTENSIONS))}")

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES:
        raise ValueError(f"Invalid image MIME type '{content_type}'")

    detected_ext = detect_image_type(file_bytes)
    if not detected_ext:
        raise ValueError("Invalid image content: File signature does not match supported PNG, JPEG, or WEBP image format.")

    # Reject mismatched extension vs content (e.g. non-image or PNG renamed as .jpg)
    if detected_ext == ".png" and ext != ".png":
        raise ValueError(f"Mismatched image content: File contains PNG data but has '{ext}' extension.")
    elif detected_ext == ".jpg" and ext not in [".jpg", ".jpeg"]:
        raise ValueError(f"Mismatched image content: File contains JPEG data but has '{ext}' extension.")
    elif detected_ext == ".webp" and ext != ".webp":
        raise ValueError(f"Mismatched image content: File contains WEBP data but has '{ext}' extension.")

    filename = f"{uuid.uuid4().hex}{ext}"
    dest_path = target_dir / filename
    with open(dest_path, "wb") as f:
        f.write(file_bytes)

    return filename


# In-memory stores for manual UPI payments (test & fallback support)
_in_memory_payment_profiles: Dict[str, Dict[str, Any]] = {
    str(DEMO_OWNER_ID): {
        "id": uuid.UUID("aa000001-0000-0000-0000-000000000001"),
        "user_id": DEMO_OWNER_ID,
        "upi_id": "rameshpatil@okaxis",
        "account_name": "Ramesh Agricultural Services",
        "qr_code_image": "demo_owner_qr.png",
        "payment_instructions": "Please mention your equipment name in the payment remarks.",
        "is_active": True,
        "created_at": datetime(2026, 11, 20, 10, 0),
        "updated_at": datetime(2026, 11, 20, 10, 0),
    }
}

_in_memory_payments: List[Dict[str, Any]] = [
    {
        "id": uuid.UUID("cc000001-0000-0000-0000-000000000001"),
        "booking_id": uuid.UUID("bb000001-0000-0000-0000-000000000001"),
        "payer_id": DEMO_RENTER_ID,
        "payer_name": "Balram Patil",
        "receiver_id": DEMO_OWNER_ID,
        "receiver_name": "Ramesh Patil",
        "amount": 6000.0,
        "payment_method": "UPI_MANUAL",
        "transaction_reference": "UPI987654321012",
        "payment_proof_image": "demo_receipt_1.png",
        "payment_status": "VERIFIED",
        "submitted_at": datetime(2026, 11, 22, 10, 15),
        "verified_at": datetime(2026, 11, 22, 10, 30),
        "verified_by": DEMO_OWNER_ID,
        "rejection_reason": None,
        "notes": "Full payment made via Google Pay",
        "created_at": datetime(2026, 11, 22, 10, 15),
        "updated_at": datetime(2026, 11, 22, 10, 30),
    }
]


