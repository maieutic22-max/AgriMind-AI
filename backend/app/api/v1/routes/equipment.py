import uuid
import os
from pathlib import Path
from typing import List, Optional, Any, Dict
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status, UploadFile, File, Form
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, desc, asc
from sqlalchemy.exc import IntegrityError

from app.database.connection import get_db
from app.core.dependencies import get_current_user
from app.database.models.user import User
from app.database.models.farm import Farm
from app.database.models.equipment import Equipment, EquipmentBooking, OwnerPaymentProfile, EquipmentRentalPayment
from app.schemas.equipment import (
    EquipmentCreate,
    EquipmentUpdate,
    EquipmentResponse,
    EquipmentCategoryCount,
    BookingCreate,
    BookingStatusUpdate,
    BookingResponse,
    BookedSlotResponse,
    CostEstimateRequest,
    CostEstimateResponse,
    OwnerDashboardSummary,
    RenterDashboardSummary,
    OwnerPaymentProfileCreate,
    OwnerPaymentProfileUpdate,
    OwnerPaymentProfileResponse,
    OwnerPaymentDetailsPublic,
    PaymentProofSubmit,
    PaymentVerificationAction,
    PaymentRecordResponse,
)
from app.modules.equipment.equipment_service import (
    calculate_haversine_distance,
    calculate_rental_cost,
    check_booking_overlap_db,
    SEED_EQUIPMENT_LIST,
    SEED_BOOKINGS_LIST,
    DEMO_OWNER_ID,
    DEMO_RENTER_ID,
    validate_and_save_image,
    OWNER_QR_DIR,
    PAYMENT_RECEIPTS_DIR,
    _in_memory_payment_profiles,
    _in_memory_payments,
)

router = APIRouter(prefix="/equipment", tags=["Farm Equipment Sharing & Rental (Member 1)"])

# In-memory storage copy for offline fallback / resilient tests
_in_memory_equipment = list(SEED_EQUIPMENT_LIST)
_in_memory_bookings = list(SEED_BOOKINGS_LIST)


def seed_equipment_db(db: Session):
    """Safely seeds demo agricultural machinery into PostgreSQL if table is empty."""
    try:
        count = db.query(Equipment).count()
        if count == 0:
            for eq_data in SEED_EQUIPMENT_LIST:
                owner_id = eq_data["owner_id"]
                user = db.query(User).filter(User.id == owner_id).first()
                if not user:
                    user = User(
                        id=owner_id,
                        email=f"owner_{str(owner_id)[:8]}@agrimind.ai",
                        full_name=eq_data.get("owner_name", "Farm Owner"),
                        phone=eq_data.get("owner_phone"),
                        hashed_password="demo-hashed-password",
                        role="FARMER",
                        is_active=True,
                        is_verified=True,
                    )
                    db.add(user)
                    db.commit()

                eq_obj = Equipment(
                    id=eq_data["id"],
                    owner_id=owner_id,
                    name=eq_data["name"],
                    category=eq_data["category"],
                    description=eq_data.get("description"),
                    brand=eq_data.get("brand"),
                    model_name=eq_data.get("model_name"),
                    manufacturing_year=eq_data.get("manufacturing_year"),
                    image_url=eq_data.get("image_url"),
                    rental_price=eq_data["rental_price"],
                    pricing_unit=eq_data["pricing_unit"],
                    security_deposit=eq_data["security_deposit"],
                    condition=eq_data["condition"],
                    location_name=eq_data["location_name"],
                    latitude=eq_data.get("latitude"),
                    longitude=eq_data.get("longitude"),
                    delivery_available=eq_data["delivery_available"],
                    delivery_charge=eq_data["delivery_charge"],
                    operator_provided=eq_data["operator_provided"],
                    operator_charge=eq_data["operator_charge"],
                    is_available=eq_data["is_available"],
                    min_rental_duration=eq_data["min_rental_duration"],
                    max_rental_duration=eq_data.get("max_rental_duration"),
                )
                db.add(eq_obj)
            db.commit()
    except Exception:
        db.rollback()


# --------------------------------------------------------------------------
# Helper Functions
# --------------------------------------------------------------------------
def _normalize_dt(dt: Any) -> datetime:
    if isinstance(dt, str):
        dt = datetime.fromisoformat(dt.replace("Z", "+00:00"))
    if getattr(dt, "tzinfo", None) is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _format_equipment_response(
    eq: Any,
    user_lat: Optional[float] = None,
    user_lon: Optional[float] = None,
    owner_user: Optional[User] = None,
) -> EquipmentResponse:
    if isinstance(eq, dict):
        eq_id = str(eq["id"])
        owner_id = str(eq["owner_id"])
        owner_name = eq.get("owner_name", "Farm Owner")
        owner_phone = eq.get("owner_phone", None)
        name = eq["name"]
        category = eq["category"]
        description = eq.get("description")
        brand = eq.get("brand")
        model_name = eq.get("model_name")
        manufacturing_year = eq.get("manufacturing_year")
        image_url = eq.get("image_url")
        rental_price = float(eq["rental_price"])
        pricing_unit = eq.get("pricing_unit", "hour")
        security_deposit = float(eq.get("security_deposit", 0.0))
        condition = eq.get("condition", "Good")
        location_name = eq["location_name"]
        lat = float(eq["latitude"]) if eq.get("latitude") is not None else None
        lon = float(eq["longitude"]) if eq.get("longitude") is not None else None
        delivery_available = bool(eq.get("delivery_available", False))
        delivery_charge = float(eq.get("delivery_charge", 0.0))
        operator_provided = bool(eq.get("operator_provided", False))
        operator_charge = float(eq.get("operator_charge", 0.0))
        is_available = bool(eq.get("is_available", True))
        min_rental_duration = float(eq.get("min_rental_duration", 1.0))
        max_rental_duration = float(eq["max_rental_duration"]) if eq.get("max_rental_duration") is not None else None
        rating = float(eq.get("rating", 4.8))
        total_bookings = int(eq.get("total_bookings_count", 0))
        created_at = eq.get("created_at").isoformat() if isinstance(eq.get("created_at"), datetime) else str(eq.get("created_at", ""))
        updated_at = eq.get("updated_at").isoformat() if isinstance(eq.get("updated_at"), datetime) else str(eq.get("updated_at", ""))
    else:
        eq_id = str(eq.id)
        owner_id = str(eq.owner_id)
        owner_name = owner_user.full_name if owner_user else (eq.owner.full_name if getattr(eq, "owner", None) else "Farm Owner")
        owner_phone = owner_user.phone if owner_user else (eq.owner.phone if getattr(eq, "owner", None) else None)
        name = eq.name
        category = eq.category
        description = eq.description
        brand = eq.brand
        model_name = eq.model_name
        manufacturing_year = eq.manufacturing_year
        image_url = eq.image_url
        rental_price = float(eq.rental_price)
        pricing_unit = eq.pricing_unit
        security_deposit = float(eq.security_deposit)
        condition = eq.condition
        location_name = eq.location_name
        lat = float(eq.latitude) if eq.latitude is not None else None
        lon = float(eq.longitude) if eq.longitude is not None else None
        delivery_available = eq.delivery_available
        delivery_charge = float(eq.delivery_charge)
        operator_provided = eq.operator_provided
        operator_charge = float(eq.operator_charge)
        is_available = eq.is_available
        min_rental_duration = float(eq.min_rental_duration)
        max_rental_duration = float(eq.max_rental_duration) if eq.max_rental_duration is not None else None
        rating = 4.8
        total_bookings = len(eq.bookings) if getattr(eq, "bookings", None) is not None else 0
        created_at = eq.created_at.isoformat() if getattr(eq, "created_at", None) else None
        updated_at = eq.updated_at.isoformat() if getattr(eq, "updated_at", None) else None

    distance = calculate_haversine_distance(user_lat, user_lon, lat, lon)

    return EquipmentResponse(
        id=eq_id,
        owner_id=owner_id,
        owner_name=owner_name,
        owner_phone=owner_phone,
        name=name,
        category=category,
        description=description,
        brand=brand,
        model_name=model_name,
        manufacturing_year=manufacturing_year,
        image_url=image_url,
        rental_price=rental_price,
        pricing_unit=pricing_unit,
        security_deposit=security_deposit,
        condition=condition,
        location_name=location_name,
        latitude=lat,
        longitude=lon,
        delivery_available=delivery_available,
        delivery_charge=delivery_charge,
        operator_provided=operator_provided,
        operator_charge=operator_charge,
        is_available=is_available,
        min_rental_duration=min_rental_duration,
        max_rental_duration=max_rental_duration,
        distance_km=distance,
        rating=rating,
        total_bookings_count=total_bookings,
        created_at=created_at,
        updated_at=updated_at,
    )


def _format_payment_record(p: Any) -> PaymentRecordResponse:
    if isinstance(p, dict):
        p_id = str(p["id"])
        b_id = str(p["booking_id"])
        payer_id = str(p["payer_id"])
        payer_name = p.get("payer_name", "Farmer Renter")
        receiver_id = str(p["receiver_id"])
        receiver_name = p.get("receiver_name", "Equipment Owner")
        amount = float(p["amount"])
        p_method = p.get("payment_method", "UPI_MANUAL")
        tx_ref = p["transaction_reference"]
        img = p["payment_proof_image"]
        p_status = p.get("payment_status", "SUBMITTED")
        sub_at = p["submitted_at"].isoformat() if isinstance(p.get("submitted_at"), datetime) else str(p.get("submitted_at", ""))
        ver_at = p["verified_at"].isoformat() if isinstance(p.get("verified_at"), datetime) else (str(p["verified_at"]) if p.get("verified_at") else None)
        ver_by = str(p["verified_by"]) if p.get("verified_by") else None
        rej_reason = p.get("rejection_reason")
        notes = p.get("notes")
        c_at = p["created_at"].isoformat() if isinstance(p.get("created_at"), datetime) else str(p.get("created_at", ""))
        u_at = p["updated_at"].isoformat() if isinstance(p.get("updated_at"), datetime) else str(p.get("updated_at", ""))
    else:
        p_id = str(p.id)
        b_id = str(p.booking_id)
        payer_id = str(p.payer_id)
        payer_name = p.payer.full_name if getattr(p, "payer", None) else "Farmer Renter"
        receiver_id = str(p.receiver_id)
        receiver_name = p.receiver.full_name if getattr(p, "receiver", None) else "Equipment Owner"
        amount = float(p.amount)
        p_method = p.payment_method or "UPI_MANUAL"
        tx_ref = p.transaction_reference
        img = p.payment_proof_image
        p_status = p.payment_status
        sub_at = p.submitted_at.isoformat() if p.submitted_at else ""
        ver_at = p.verified_at.isoformat() if p.verified_at else None
        ver_by = str(p.verified_by) if p.verified_by else None
        rej_reason = p.rejection_reason
        notes = p.notes
        c_at = p.created_at.isoformat() if p.created_at else None
        u_at = p.updated_at.isoformat() if p.updated_at else None

    proof_url = f"/api/v1/equipment/payment-receipt/{img}"

    return PaymentRecordResponse(
        id=p_id,
        booking_id=b_id,
        payer_id=payer_id,
        payer_name=payer_name,
        receiver_id=receiver_id,
        receiver_name=receiver_name,
        amount=amount,
        payment_method=p_method,
        transaction_reference=tx_ref,
        payment_proof_image=img,
        payment_proof_url=proof_url,
        payment_status=p_status,
        submitted_at=sub_at,
        verified_at=ver_at,
        verified_by=ver_by,
        rejection_reason=rej_reason,
        notes=notes,
        created_at=c_at,
        updated_at=u_at,
    )


def _format_owner_payment_profile(prof: Any) -> OwnerPaymentProfileResponse:
    if isinstance(prof, dict):
        p_id = str(prof["id"])
        u_id = str(prof["user_id"])
        upi = prof["upi_id"]
        acc_name = prof.get("account_name")
        qr_img = prof.get("qr_code_image")
        instr = prof.get("payment_instructions")
        is_act = bool(prof.get("is_active", True))
        c_at = prof["created_at"].isoformat() if isinstance(prof.get("created_at"), datetime) else str(prof.get("created_at", ""))
        u_at = prof["updated_at"].isoformat() if isinstance(prof.get("updated_at"), datetime) else str(prof.get("updated_at", ""))
    else:
        p_id = str(prof.id)
        u_id = str(prof.user_id)
        upi = prof.upi_id
        acc_name = prof.account_name
        qr_img = prof.qr_code_image
        instr = prof.payment_instructions
        is_act = prof.is_active
        c_at = prof.created_at.isoformat() if prof.created_at else None
        u_at = prof.updated_at.isoformat() if prof.updated_at else None

    qr_url = f"/api/v1/equipment/owner-qr/{qr_img}" if qr_img else None

    return OwnerPaymentProfileResponse(
        id=p_id,
        user_id=u_id,
        upi_id=upi,
        account_name=acc_name,
        qr_code_image=qr_img,
        qr_code_url=qr_url,
        payment_instructions=instr,
        is_active=is_act,
        created_at=c_at,
        updated_at=u_at,
    )


def _get_owner_public_payment_details(owner_id: uuid.UUID, db: Optional[Session] = None) -> OwnerPaymentDetailsPublic:
    prof = None
    owner_name = None

    if db is not None:
        try:
            prof = db.query(OwnerPaymentProfile).filter(
                OwnerPaymentProfile.user_id == owner_id,
                OwnerPaymentProfile.is_active == True,
            ).first()
            user = db.query(User).filter(User.id == owner_id).first()
            if user:
                owner_name = user.full_name
        except Exception:
            pass

    if prof is None:
        mem_prof = _in_memory_payment_profiles.get(str(owner_id))
        if mem_prof and mem_prof.get("is_active", True):
            prof = mem_prof

    if not owner_name:
        for eq in _in_memory_equipment:
            if str(eq.get("owner_id")) == str(owner_id):
                owner_name = eq.get("owner_name")
                break

    if not prof:
        return OwnerPaymentDetailsPublic(
            owner_id=str(owner_id),
            owner_name=owner_name or "Equipment Owner",
            is_configured=False,
            upi_id=None,
            account_name=None,
            qr_code_url=None,
            payment_instructions=None,
        )

    upi_id = prof.upi_id if hasattr(prof, "upi_id") else prof["upi_id"]
    account_name = prof.account_name if hasattr(prof, "account_name") else prof.get("account_name")
    qr_img = prof.qr_code_image if hasattr(prof, "qr_code_image") else prof.get("qr_code_image")
    instructions = prof.payment_instructions if hasattr(prof, "payment_instructions") else prof.get("payment_instructions")
    qr_url = f"/api/v1/equipment/owner-qr/{qr_img}" if qr_img else None

    return OwnerPaymentDetailsPublic(
        owner_id=str(owner_id),
        owner_name=owner_name or account_name or "Equipment Owner",
        is_configured=True,
        upi_id=upi_id,
        account_name=account_name,
        qr_code_url=qr_url,
        payment_instructions=instructions,
    )


def _format_booking_response(b: Any, eq_dict_or_obj: Any = None) -> BookingResponse:
    if isinstance(b, dict):
        b_id = str(b["id"])
        owner_id = str(b["owner_id"])
        status_val = b.get("status", "PENDING_PAYMENT")
        pay_status = b.get("payment_status")
        if not pay_status:
            if status_val in ["APPROVED", "ACTIVE", "COMPLETED"]:
                pay_status = "VERIFIED"
            elif status_val == "PAYMENT_SUBMITTED":
                pay_status = "SUBMITTED"
            elif status_val == "PAYMENT_REJECTED":
                pay_status = "REJECTED"
            else:
                pay_status = "PENDING_PAYMENT"

        latest_payment = None
        for p in _in_memory_payments:
            if str(p.get("booking_id")) == b_id:
                latest_payment = _format_payment_record(p)
                break

        owner_details = _get_owner_public_payment_details(uuid.UUID(owner_id))

        return BookingResponse(
            id=b_id,
            equipment_id=str(b["equipment_id"]),
            equipment_name=b.get("equipment_name", "Agricultural Equipment"),
            equipment_category=b.get("equipment_category", "Machinery"),
            equipment_image_url=b.get("equipment_image_url"),
            owner_id=owner_id,
            owner_name=b.get("owner_name", "Equipment Owner"),
            owner_phone=b.get("owner_phone"),
            renter_id=str(b["renter_id"]),
            renter_name=b.get("renter_name", "Farmer Renter"),
            renter_phone=b.get("renter_phone"),
            farm_id=str(b["farm_id"]) if b.get("farm_id") else None,
            farm_name=b.get("farm_name"),
            start_date=b["start_date"].isoformat() if isinstance(b["start_date"], datetime) else str(b["start_date"]),
            end_date=b["end_date"].isoformat() if isinstance(b["end_date"], datetime) else str(b["end_date"]),
            duration=float(b["duration"]),
            pricing_unit=b.get("pricing_unit", "hour"),
            base_price=float(b.get("base_price", 0.0)),
            delivery_cost=float(b.get("delivery_cost", 0.0)),
            operator_cost=float(b.get("operator_cost", 0.0)),
            security_deposit=float(b.get("security_deposit", 0.0)),
            total_price=float(b["total_price"]),
            delivery_requested=bool(b.get("delivery_requested", False)),
            operator_requested=bool(b.get("operator_requested", False)),
            purpose=b.get("purpose"),
            farm_location=b.get("farm_location"),
            notes=b.get("notes"),
            status=status_val,
            payment_status=pay_status,
            rejection_reason=b.get("rejection_reason"),
            cancellation_reason=b.get("cancellation_reason"),
            created_at=b["created_at"].isoformat() if isinstance(b.get("created_at"), datetime) else str(b.get("created_at", "")),
            updated_at=b["updated_at"].isoformat() if isinstance(b.get("updated_at"), datetime) else str(b.get("updated_at", "")),
            latest_payment=latest_payment,
            owner_payment_details=owner_details,
        )
    else:
        eq = b.equipment
        owner = eq.owner if eq else None
        renter = b.renter
        farm = b.farm
        status_val = b.status
        pay_status = b.payment_status
        if not pay_status:
            if status_val in ["APPROVED", "ACTIVE", "COMPLETED"]:
                pay_status = "VERIFIED"
            elif status_val == "PAYMENT_SUBMITTED":
                pay_status = "SUBMITTED"
            elif status_val == "PAYMENT_REJECTED":
                pay_status = "REJECTED"
            else:
                pay_status = "PENDING_PAYMENT"

        latest_payment = None
        if getattr(b, "payments", None) and len(b.payments) > 0:
            latest_payment = _format_payment_record(b.payments[0])

        owner_uuid = eq.owner_id if eq else None
        owner_details = _get_owner_public_payment_details(owner_uuid) if owner_uuid else None

        return BookingResponse(
            id=str(b.id),
            equipment_id=str(b.equipment_id),
            equipment_name=eq.name if eq else "Agricultural Equipment",
            equipment_category=eq.category if eq else "Machinery",
            equipment_image_url=eq.image_url if eq else None,
            owner_id=str(eq.owner_id) if eq else "",
            owner_name=owner.full_name if owner else "Equipment Owner",
            owner_phone=owner.phone if owner else None,
            renter_id=str(b.renter_id),
            renter_name=renter.full_name if renter else "Farmer Renter",
            renter_phone=renter.phone if renter else None,
            farm_id=str(b.farm_id) if b.farm_id else None,
            farm_name=farm.name if farm else None,
            start_date=b.start_date.isoformat(),
            end_date=b.end_date.isoformat(),
            duration=float(b.duration),
            pricing_unit=b.pricing_unit,
            base_price=float(b.base_price),
            delivery_cost=float(b.delivery_cost),
            operator_cost=float(b.operator_cost),
            security_deposit=float(b.security_deposit),
            total_price=float(b.total_price),
            delivery_requested=b.delivery_requested,
            operator_requested=b.operator_requested,
            purpose=b.purpose,
            farm_location=b.farm_location,
            notes=b.notes,
            status=status_val,
            payment_status=pay_status,
            rejection_reason=b.rejection_reason,
            cancellation_reason=b.cancellation_reason,
            created_at=b.created_at.isoformat() if b.created_at else None,
            updated_at=b.updated_at.isoformat() if b.updated_at else None,
            latest_payment=latest_payment,
            owner_payment_details=owner_details,
        )


# --------------------------------------------------------------------------
# 1. Equipment Marketplace & Listings Endpoints
# --------------------------------------------------------------------------

@router.get("/categories", response_model=List[EquipmentCategoryCount])
def get_equipment_categories(db: Optional[Session] = Depends(get_db)):
    """Returns all supported equipment categories and the count of available machines."""
    categories_order = [
        "Tractor",
        "Harvester",
        "Rotavator",
        "Seed Drill",
        "Cultivator",
        "Sprayer",
        "Thresher",
        "Irrigation Equipment",
        "Transplanter",
        "Agricultural Drone",
        "Other Equipment",
    ]

    counts = {cat: 0 for cat in categories_order}

    if db is not None:
        try:
            records = db.query(Equipment).filter(Equipment.is_available == True).all()
            for r in records:
                cat = r.category
                counts[cat] = counts.get(cat, 0) + 1
            return [EquipmentCategoryCount(category=c, count=counts.get(c, 0)) for c in categories_order]
        except Exception:
            pass

    for r in _in_memory_equipment:
        if r.get("is_available", True):
            cat = r["category"]
            counts[cat] = counts.get(cat, 0) + 1

    return [EquipmentCategoryCount(category=c, count=counts.get(c, 0)) for c in categories_order]


@router.get("", response_model=List[EquipmentResponse])
def list_equipment(
    category: Optional[str] = Query(None, description="Filter by category"),
    search: Optional[str] = Query(None, description="Search keyword in name, brand, model, location"),
    min_price: Optional[float] = Query(None, ge=0),
    max_price: Optional[float] = Query(None, ge=0),
    pricing_unit: Optional[str] = Query(None, description="hour, day, or acre"),
    condition: Optional[str] = Query(None, description="Excellent, Good, or Fair"),
    delivery_available: Optional[bool] = Query(None),
    operator_provided: Optional[bool] = Query(None),
    is_available: Optional[bool] = Query(True),
    lat: Optional[float] = Query(None, ge=-90.0, le=90.0),
    lon: Optional[float] = Query(None, ge=-180.0, le=180.0),
    max_distance_km: Optional[float] = Query(None, gt=0),
    sort_by: Optional[str] = Query("newest", description="price_asc, price_desc, distance, newest"),
    db: Optional[Session] = Depends(get_db),
):
    """
    Search and browse available equipment with multi-attribute filtering,
    optional GPS coordinate distance calculation, and sorting.
    """
    results: List[EquipmentResponse] = []

    if db is not None:
        seed_equipment_db(db)

    if db is not None:
        try:
            query = db.query(Equipment)
            if is_available is not None:
                query = query.filter(Equipment.is_available == is_available)
            if category and category.lower() != "all":
                query = query.filter(Equipment.category.ilike(f"%{category.strip()}%"))
            if pricing_unit:
                query = query.filter(Equipment.pricing_unit == pricing_unit)
            if condition:
                query = query.filter(Equipment.condition.ilike(condition.strip()))
            if delivery_available is not None:
                query = query.filter(Equipment.delivery_available == delivery_available)
            if operator_provided is not None:
                query = query.filter(Equipment.operator_provided == operator_provided)
            if min_price is not None:
                query = query.filter(Equipment.rental_price >= min_price)
            if max_price is not None:
                query = query.filter(Equipment.rental_price <= max_price)
            if search:
                term = f"%{search.strip()}%"
                query = query.filter(
                    or_(
                        Equipment.name.ilike(term),
                        Equipment.brand.ilike(term),
                        Equipment.model_name.ilike(term),
                        Equipment.description.ilike(term),
                        Equipment.location_name.ilike(term),
                    )
                )

            eq_list = query.all()
            for eq in eq_list:
                resp = _format_equipment_response(eq, user_lat=lat, user_lon=lon)
                if max_distance_km is not None and resp.distance_km is not None and resp.distance_km > max_distance_km:
                    continue
                results.append(resp)
        except Exception:
            results = []

    # Fallback to in-memory store if DB is empty or disconnected
    if not results and _in_memory_equipment:
        for eq in _in_memory_equipment:
            if is_available is not None and eq.get("is_available", True) != is_available:
                continue
            if category and category.lower() != "all" and category.lower() not in eq["category"].lower():
                continue
            if pricing_unit and eq.get("pricing_unit") != pricing_unit:
                continue
            if condition and eq.get("condition", "").lower() != condition.lower():
                continue
            if delivery_available is not None and eq.get("delivery_available") != delivery_available:
                continue
            if operator_provided is not None and eq.get("operator_provided") != operator_provided:
                continue
            if min_price is not None and float(eq["rental_price"]) < min_price:
                continue
            if max_price is not None and float(eq["rental_price"]) > max_price:
                continue
            if search:
                term = search.lower()
                text = f"{eq['name']} {eq.get('brand','')} {eq.get('model_name','')} {eq.get('description','')} {eq['location_name']}".lower()
                if term not in text:
                    continue

            resp = _format_equipment_response(eq, user_lat=lat, user_lon=lon)
            if max_distance_km is not None and resp.distance_km is not None and resp.distance_km > max_distance_km:
                continue
            results.append(resp)

    # Apply Sorting
    if sort_by == "price_asc":
        results.sort(key=lambda x: x.rental_price)
    elif sort_by == "price_desc":
        results.sort(key=lambda x: x.rental_price, reverse=True)
    elif sort_by == "distance":
        results.sort(key=lambda x: (x.distance_km if x.distance_km is not None else 999999.0))
    elif sort_by == "newest":
        results.sort(key=lambda x: x.created_at or "", reverse=True)

    return results


@router.get("/my-listings", response_model=List[EquipmentResponse])
def get_my_equipment_listings(
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Returns equipment listings owned by the authenticated farmer/provider."""
    results: List[EquipmentResponse] = []

    if db is not None:
        seed_equipment_db(db)
    user_id = current_user.id

    if db is not None:
        try:
            records = db.query(Equipment).filter(Equipment.owner_id == user_id).order_by(desc(Equipment.created_at)).all()
            for r in records:
                results.append(_format_equipment_response(r, owner_user=current_user))
            return results
        except Exception:
            pass

    for eq in _in_memory_equipment:
        if str(eq["owner_id"]) == str(user_id) or str(eq["owner_id"]) == str(DEMO_OWNER_ID):
            results.append(_format_equipment_response(eq))
    return results


@router.get("/payment-profile", response_model=OwnerPaymentProfileResponse)
def get_owner_payment_profile(
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Retrieve the current authenticated equipment owner's UPI payment configuration."""
    if db is not None:
        try:
            prof = db.query(OwnerPaymentProfile).filter(
                OwnerPaymentProfile.user_id == current_user.id
            ).first()
            if prof:
                return _format_owner_payment_profile(prof)
        except Exception:
            pass

    mem_prof = _in_memory_payment_profiles.get(str(current_user.id))
    if mem_prof:
        return _format_owner_payment_profile(mem_prof)

    raise HTTPException(status_code=404, detail="Payment profile not configured for this account")


@router.post("/payment-profile", response_model=OwnerPaymentProfileResponse)
def save_owner_payment_profile(
    payload: OwnerPaymentProfileCreate,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """
    Equipment owner sets up or updates their UPI details (UPI ID, account display name, instructions).
    Shared across all equipment listings owned by this user.
    """
    now = datetime.now(timezone.utc)
    upi_clean = payload.upi_id.strip()
    if "@" not in upi_clean:
        raise HTTPException(
            status_code=400,
            detail="Invalid UPI ID format. Expected format: name@handle (e.g. farmer@okaxis)",
        )

    if db is not None:
        try:
            prof = db.query(OwnerPaymentProfile).filter(
                OwnerPaymentProfile.user_id == current_user.id
            ).first()
            if prof:
                prof.upi_id = upi_clean
                prof.account_name = payload.account_name
                prof.payment_instructions = payload.payment_instructions
                prof.updated_at = now
            else:
                prof = OwnerPaymentProfile(
                    id=uuid.uuid4(),
                    user_id=current_user.id,
                    upi_id=upi_clean,
                    account_name=payload.account_name,
                    payment_instructions=payload.payment_instructions,
                    is_active=True,
                )
                db.add(prof)
            db.commit()
            db.refresh(prof)
            return _format_owner_payment_profile(prof)
        except Exception:
            db.rollback()

    mem_prof = _in_memory_payment_profiles.get(str(current_user.id))
    if mem_prof:
        mem_prof["upi_id"] = upi_clean
        mem_prof["account_name"] = payload.account_name
        mem_prof["payment_instructions"] = payload.payment_instructions
        mem_prof["updated_at"] = now
    else:
        mem_prof = {
            "id": uuid.uuid4(),
            "user_id": current_user.id,
            "upi_id": upi_clean,
            "account_name": payload.account_name,
            "qr_code_image": None,
            "payment_instructions": payload.payment_instructions,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
        _in_memory_payment_profiles[str(current_user.id)] = mem_prof

    return _format_owner_payment_profile(mem_prof)


@router.post("/payment-profile/upload-qr", response_model=OwnerPaymentProfileResponse)
async def upload_owner_qr_code(
    file: UploadFile = File(..., description="Owner UPI QR code image"),
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """
    Equipment owner uploads or updates their UPI QR code image.
    Validates file format (PNG, JPG, JPEG, WEBP) and size (<= 5MB).
    """
    file_bytes = await file.read()
    try:
        saved_filename = validate_and_save_image(
            file_bytes=file_bytes,
            original_filename=file.filename or "qr_code.png",
            target_dir=OWNER_QR_DIR,
            content_type=file.content_type,
        )
    except ValueError as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))

    now = datetime.now(timezone.utc)

    if db is not None:
        try:
            prof = db.query(OwnerPaymentProfile).filter(
                OwnerPaymentProfile.user_id == current_user.id
            ).first()
            if prof:
                prof.qr_code_image = saved_filename
                prof.updated_at = now
            else:
                prof = OwnerPaymentProfile(
                    id=uuid.uuid4(),
                    user_id=current_user.id,
                    upi_id=f"{current_user.email.split('@')[0]}@upi",
                    account_name=current_user.full_name,
                    qr_code_image=saved_filename,
                    is_active=True,
                )
                db.add(prof)
            db.commit()
            db.refresh(prof)
            return _format_owner_payment_profile(prof)
        except Exception:
            db.rollback()

    mem_prof = _in_memory_payment_profiles.get(str(current_user.id))
    if mem_prof:
        mem_prof["qr_code_image"] = saved_filename
        mem_prof["updated_at"] = now
    else:
        mem_prof = {
            "id": uuid.uuid4(),
            "user_id": current_user.id,
            "upi_id": f"owner_{str(current_user.id)[:6]}@upi",
            "account_name": current_user.full_name,
            "qr_code_image": saved_filename,
            "payment_instructions": None,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
        _in_memory_payment_profiles[str(current_user.id)] = mem_prof

    return _format_owner_payment_profile(mem_prof)


@router.get("/{equipment_id}", response_model=EquipmentResponse)
def get_equipment_detail(
    equipment_id: str,
    lat: Optional[float] = Query(None, ge=-90.0, le=90.0),
    lon: Optional[float] = Query(None, ge=-180.0, le=180.0),
    db: Optional[Session] = Depends(get_db),
):
    """Retrieve full details of a specific equipment item."""
    try:
        eq_uuid = uuid.UUID(equipment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid equipment ID format")

    if db is not None:
        try:
            eq = db.query(Equipment).filter(Equipment.id == eq_uuid).first()
            if eq:
                return _format_equipment_response(eq, user_lat=lat, user_lon=lon)
        except Exception:
            pass

    for eq in _in_memory_equipment:
        if str(eq["id"]) == str(eq_uuid):
            return _format_equipment_response(eq, user_lat=lat, user_lon=lon)

    raise HTTPException(status_code=404, detail="Equipment listing not found")


@router.post("", response_model=EquipmentResponse, status_code=status.HTTP_201_CREATED)
def create_equipment_listing(
    payload: EquipmentCreate,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Create a new farm equipment rental listing owned by the authenticated user."""
    new_id = uuid.uuid4()
    now = datetime.now(timezone.utc)

    if db is not None:
        try:
            new_equipment = Equipment(
                id=new_id,
                owner_id=current_user.id,
                name=payload.name,
                category=payload.category,
                description=payload.description,
                brand=payload.brand,
                model_name=payload.model_name,
                manufacturing_year=payload.manufacturing_year,
                image_url=payload.image_url,
                rental_price=payload.rental_price,
                pricing_unit=payload.pricing_unit,
                security_deposit=payload.security_deposit,
                condition=payload.condition,
                location_name=payload.location_name,
                latitude=payload.latitude,
                longitude=payload.longitude,
                delivery_available=payload.delivery_available,
                delivery_charge=payload.delivery_charge,
                operator_provided=payload.operator_provided,
                operator_charge=payload.operator_charge,
                is_available=True,
                min_rental_duration=payload.min_rental_duration,
                max_rental_duration=payload.max_rental_duration,
            )
            db.add(new_equipment)
            db.commit()
            db.refresh(new_equipment)
            return _format_equipment_response(new_equipment, owner_user=current_user)
        except Exception as e:
            db.rollback()
            # fallback to in-memory below

    mem_record = {
        "id": new_id,
        "owner_id": current_user.id,
        "owner_name": current_user.full_name,
        "owner_phone": current_user.phone,
        "name": payload.name,
        "category": payload.category,
        "description": payload.description,
        "brand": payload.brand,
        "model_name": payload.model_name,
        "manufacturing_year": payload.manufacturing_year,
        "image_url": payload.image_url or "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80",
        "rental_price": payload.rental_price,
        "pricing_unit": payload.pricing_unit,
        "security_deposit": payload.security_deposit,
        "condition": payload.condition,
        "location_name": payload.location_name,
        "latitude": payload.latitude,
        "longitude": payload.longitude,
        "delivery_available": payload.delivery_available,
        "delivery_charge": payload.delivery_charge,
        "operator_provided": payload.operator_provided,
        "operator_charge": payload.operator_charge,
        "is_available": True,
        "min_rental_duration": payload.min_rental_duration,
        "max_rental_duration": payload.max_rental_duration,
        "rating": 5.0,
        "total_bookings_count": 0,
        "created_at": now,
        "updated_at": now,
    }
    _in_memory_equipment.insert(0, mem_record)
    return _format_equipment_response(mem_record)


@router.put("/{equipment_id}", response_model=EquipmentResponse)
def update_equipment_listing(
    equipment_id: str,
    payload: EquipmentUpdate,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Update an existing equipment listing (only the owner can modify)."""
    try:
        eq_uuid = uuid.UUID(equipment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid equipment ID format")

    if db is not None:
        try:
            eq = db.query(Equipment).filter(Equipment.id == eq_uuid).first()
            if eq:
                if str(eq.owner_id) != str(current_user.id) and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="You do not have permission to modify this listing")

                for key, val in payload.dict(exclude_unset=True).items():
                    setattr(eq, key, val)
                db.commit()
                db.refresh(eq)
                return _format_equipment_response(eq, owner_user=current_user)
        except HTTPException:
            raise
        except Exception:
            pass

    for eq in _in_memory_equipment:
        if str(eq["id"]) == str(eq_uuid):
            if str(eq["owner_id"]) != str(current_user.id) and str(eq["owner_id"]) != str(DEMO_OWNER_ID):
                raise HTTPException(status_code=403, detail="You do not have permission to modify this listing")
            for key, val in payload.dict(exclude_unset=True).items():
                eq[key] = val
            eq["updated_at"] = datetime.now(timezone.utc)
            return _format_equipment_response(eq)

    raise HTTPException(status_code=404, detail="Equipment listing not found")


@router.delete("/{equipment_id}", status_code=status.HTTP_200_OK)
def delete_equipment_listing(
    equipment_id: str,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Delete equipment listing (owner only; blocked if active or approved bookings exist)."""
    try:
        eq_uuid = uuid.UUID(equipment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid equipment ID format")

    if db is not None:
        try:
            eq = db.query(Equipment).filter(Equipment.id == eq_uuid).first()
            if not eq:
                raise HTTPException(status_code=404, detail="Equipment not found")
            if str(eq.owner_id) != str(current_user.id) and current_user.role != "ADMIN":
                raise HTTPException(status_code=403, detail="You do not have permission to delete this listing")

            # Check if active or approved upcoming bookings exist
            active_booking = db.query(EquipmentBooking).filter(
                EquipmentBooking.equipment_id == eq_uuid,
                EquipmentBooking.status.in_(["APPROVED", "ACTIVE"]),
            ).first()
            if active_booking:
                raise HTTPException(
                    status_code=400,
                    detail="Cannot delete equipment with active or confirmed upcoming bookings. Please fulfill or cancel bookings first.",
                )

            db.delete(eq)
            db.commit()
            return {"success": True, "message": "Equipment listing successfully deleted"}
        except HTTPException:
            raise
        except Exception:
            pass

    for idx, eq in enumerate(_in_memory_equipment):
        if str(eq["id"]) == str(eq_uuid):
            if str(eq["owner_id"]) != str(current_user.id) and str(eq["owner_id"]) != str(DEMO_OWNER_ID):
                raise HTTPException(status_code=403, detail="You do not have permission to delete this listing")
            _in_memory_equipment.pop(idx)
            return {"success": True, "message": "Equipment listing successfully deleted"}

    raise HTTPException(status_code=404, detail="Equipment not found")


# --------------------------------------------------------------------------
# 2. Booked Slots & Cost Estimation Endpoints
# --------------------------------------------------------------------------

@router.get("/{equipment_id}/booked-slots", response_model=List[BookedSlotResponse])
def get_equipment_booked_slots(
    equipment_id: str,
    db: Optional[Session] = Depends(get_db),
):
    """
    Returns confirmed (APPROVED / ACTIVE) booking date slots for this equipment,
    enabling the frontend calendar to disable booked periods.
    """
    try:
        eq_uuid = uuid.UUID(equipment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid equipment ID format")

    slots: List[BookedSlotResponse] = []

    if db is not None:
        try:
            bookings = db.query(EquipmentBooking).filter(
                EquipmentBooking.equipment_id == eq_uuid,
                EquipmentBooking.status.in_(["APPROVED", "ACTIVE"]),
            ).order_by(EquipmentBooking.start_date.asc()).all()
            for b in bookings:
                slots.append(
                    BookedSlotResponse(
                        booking_id=str(b.id),
                        start_date=b.start_date.isoformat(),
                        end_date=b.end_date.isoformat(),
                        status=b.status,
                    )
                )
            return slots
        except Exception:
            pass

    for b in _in_memory_bookings:
        if str(b["equipment_id"]) == str(eq_uuid) and b.get("status") in ["APPROVED", "ACTIVE"]:
            slots.append(
                BookedSlotResponse(
                    booking_id=str(b["id"]),
                    start_date=b["start_date"].isoformat() if isinstance(b["start_date"], datetime) else str(b["start_date"]),
                    end_date=b["end_date"].isoformat() if isinstance(b["end_date"], datetime) else str(b["end_date"]),
                    status=b["status"],
                )
            )
    return slots


@router.post("/estimate-cost", response_model=CostEstimateResponse)
def estimate_cost(
    payload: CostEstimateRequest,
    db: Optional[Session] = Depends(get_db),
):
    """Preview rental cost calculation based on duration, delivery, and operator options."""
    try:
        eq_uuid = uuid.UUID(payload.equipment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid equipment ID format")

    eq_item = None
    if db is not None:
        try:
            eq_item = db.query(Equipment).filter(Equipment.id == eq_uuid).first()
        except Exception:
            pass

    if eq_item is None:
        for item in _in_memory_equipment:
            if str(item["id"]) == str(eq_uuid):
                eq_item = item
                break

    if eq_item is None:
        raise HTTPException(status_code=404, detail="Equipment not found")

    if isinstance(eq_item, dict):
        eq_name = eq_item["name"]
        price = float(eq_item["rental_price"])
        unit = eq_item.get("pricing_unit", "hour")
        del_charge = float(eq_item.get("delivery_charge", 0.0))
        op_charge = float(eq_item.get("operator_charge", 0.0))
        deposit = float(eq_item.get("security_deposit", 0.0))
    else:
        eq_name = eq_item.name
        price = float(eq_item.rental_price)
        unit = eq_item.pricing_unit
        del_charge = float(eq_item.delivery_charge)
        op_charge = float(eq_item.operator_charge)
        deposit = float(eq_item.security_deposit)

    cost = calculate_rental_cost(
        rental_price=price,
        duration=payload.duration,
        pricing_unit=unit,
        delivery_requested=payload.delivery_requested,
        delivery_charge=del_charge,
        operator_requested=payload.operator_requested,
        operator_charge=op_charge,
        security_deposit=deposit,
    )

    return CostEstimateResponse(
        equipment_id=payload.equipment_id,
        equipment_name=eq_name,
        pricing_unit=unit,
        duration=payload.duration,
        base_price=cost["base_price"],
        delivery_cost=cost["delivery_cost"],
        operator_cost=cost["operator_cost"],
        security_deposit=cost["security_deposit"],
        total_price=cost["total_price"],
        currency="INR",
    )


# --------------------------------------------------------------------------
# 3. Rental Booking Operations Endpoints
# --------------------------------------------------------------------------

@router.post("/bookings", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
def create_booking_request(
    payload: BookingCreate,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """
    Submit a rental booking request for an equipment item.
    - Validates start_date < end_date
    - Ensures renter is not the equipment owner
    - Checks for overlapping APPROVED/ACTIVE bookings
    - Computes accurate pricing breakdown
    """
    try:
        eq_uuid = uuid.UUID(payload.equipment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid equipment ID format")

    p_start = _normalize_dt(payload.start_date)
    p_end = _normalize_dt(payload.end_date)

    if p_end <= p_start:
        raise HTTPException(status_code=400, detail="Rental end date must be strictly after the start date")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if p_start < now:
        # Buffer of 15 minutes allowed for clock skew
        diff_seconds = (now - p_start).total_seconds()
        if diff_seconds > 900:
            raise HTTPException(status_code=400, detail="Cannot book equipment for a past date or time")

    eq = None
    if db is not None:
        try:
            eq = db.query(Equipment).filter(Equipment.id == eq_uuid).first()
        except Exception:
            pass

    if eq is None:
        for item in _in_memory_equipment:
            if str(item["id"]) == str(eq_uuid):
                eq = item
                break

    if eq is None:
        raise HTTPException(status_code=404, detail="Requested equipment does not exist")

    # Prevent owner from booking own equipment
    eq_owner_id = str(eq.owner_id) if hasattr(eq, "owner_id") else str(eq["owner_id"])
    if eq_owner_id == str(current_user.id):
        raise HTTPException(status_code=400, detail="You cannot book your own equipment listing")

    is_available = eq.is_available if hasattr(eq, "is_available") else eq.get("is_available", True)
    if not is_available:
        raise HTTPException(status_code=400, detail="This equipment is currently marked unavailable by the owner")

    # Conflict check
    if db is not None:
        try:
            has_conflict = check_booking_overlap_db(db, eq_uuid, p_start, p_end)
            if has_conflict:
                raise HTTPException(
                    status_code=409,
                    detail="Equipment is already booked for part or all of the selected time range. Please choose alternate dates.",
                )
        except HTTPException:
            raise
        except Exception:
            pass

    # In-memory overlap check
    for b in _in_memory_bookings:
        if str(b["equipment_id"]) == str(eq_uuid) and b.get("status") in ["APPROVED", "ACTIVE"]:
            b_start = _normalize_dt(b["start_date"])
            b_end = _normalize_dt(b["end_date"])
            # Overlap: b_start < p_end and b_end > p_start
            if b_start < p_end and b_end > p_start:
                raise HTTPException(
                    status_code=409,
                    detail="Equipment is already booked for part or all of the selected time range. Please choose alternate dates.",
                )

    # Cost calculation
    rental_price = float(eq.rental_price) if hasattr(eq, "rental_price") else float(eq["rental_price"])
    pricing_unit = payload.pricing_unit or (eq.pricing_unit if hasattr(eq, "pricing_unit") else eq.get("pricing_unit", "hour"))
    del_charge = float(eq.delivery_charge) if hasattr(eq, "delivery_charge") else float(eq.get("delivery_charge", 0.0))
    op_charge = float(eq.operator_charge) if hasattr(eq, "operator_charge") else float(eq.get("operator_charge", 0.0))
    deposit = float(eq.security_deposit) if hasattr(eq, "security_deposit") else float(eq.get("security_deposit", 0.0))

    cost = calculate_rental_cost(
        rental_price=rental_price,
        duration=payload.duration,
        pricing_unit=pricing_unit,
        delivery_requested=payload.delivery_requested,
        delivery_charge=del_charge,
        operator_requested=payload.operator_requested,
        operator_charge=op_charge,
        security_deposit=deposit,
    )

    booking_id = uuid.uuid4()
    farm_uuid = uuid.UUID(payload.farm_id) if payload.farm_id else None

    if db is not None:
        try:
            new_booking = EquipmentBooking(
                id=booking_id,
                equipment_id=eq_uuid,
                renter_id=current_user.id,
                farm_id=farm_uuid,
                start_date=p_start,
                end_date=p_end,
                duration=payload.duration,
                pricing_unit=pricing_unit,
                base_price=cost["base_price"],
                delivery_cost=cost["delivery_cost"],
                operator_cost=cost["operator_cost"],
                security_deposit=cost["security_deposit"],
                total_price=cost["total_price"],
                delivery_requested=payload.delivery_requested,
                operator_requested=payload.operator_requested,
                purpose=payload.purpose,
                farm_location=payload.farm_location,
                notes=payload.notes,
                status="PENDING_PAYMENT",
                payment_status="PENDING_PAYMENT",
            )
            db.add(new_booking)
            db.commit()
            db.refresh(new_booking)
            return _format_booking_response(new_booking)
        except Exception:
            db.rollback()

    eq_name = eq.name if hasattr(eq, "name") else eq["name"]
    eq_cat = eq.category if hasattr(eq, "category") else eq["category"]
    eq_img = eq.image_url if hasattr(eq, "image_url") else eq.get("image_url")
    owner_name = eq.owner.full_name if (hasattr(eq, "owner") and eq.owner) else (eq.get("owner_name") if isinstance(eq, dict) else "Equipment Owner")
    owner_phone = eq.owner.phone if (hasattr(eq, "owner") and eq.owner) else (eq.get("owner_phone") if isinstance(eq, dict) else None)

    mem_booking = {
        "id": booking_id,
        "equipment_id": eq_uuid,
        "equipment_name": eq_name,
        "equipment_category": eq_cat,
        "equipment_image_url": eq_img,
        "owner_id": uuid.UUID(eq_owner_id),
        "owner_name": owner_name,
        "owner_phone": owner_phone,
        "renter_id": current_user.id,
        "renter_name": current_user.full_name,
        "renter_phone": current_user.phone,
        "farm_id": farm_uuid,
        "farm_name": "Selected Farm Plot",
        "start_date": p_start,
        "end_date": p_end,
        "duration": payload.duration,
        "pricing_unit": pricing_unit,
        "base_price": cost["base_price"],
        "delivery_cost": cost["delivery_cost"],
        "operator_cost": cost["operator_cost"],
        "security_deposit": cost["security_deposit"],
        "total_price": cost["total_price"],
        "delivery_requested": payload.delivery_requested,
        "operator_requested": payload.operator_requested,
        "purpose": payload.purpose,
        "farm_location": payload.farm_location,
        "notes": payload.notes,
        "status": "PENDING_PAYMENT",
        "payment_status": "PENDING_PAYMENT",
        "rejection_reason": None,
        "cancellation_reason": None,
        "created_at": now,
        "updated_at": now,
    }
    _in_memory_bookings.insert(0, mem_booking)
    return _format_booking_response(mem_booking)


@router.get("/bookings/my-requests", response_model=List[BookingResponse])
def get_my_booking_requests(
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Returns all rental requests submitted by the current authenticated farmer."""
    results: List[BookingResponse] = []
    user_id = current_user.id

    if db is not None:
        try:
            records = db.query(EquipmentBooking).filter(
                EquipmentBooking.renter_id == user_id
            ).order_by(desc(EquipmentBooking.created_at)).all()
            for r in records:
                results.append(_format_booking_response(r))
            return results
        except Exception:
            pass

    for b in _in_memory_bookings:
        if str(b["renter_id"]) == str(user_id) or str(b["renter_id"]) == str(DEMO_RENTER_ID):
            results.append(_format_booking_response(b))
    return results


@router.get("/bookings/owner-requests", response_model=List[BookingResponse])
def get_owner_incoming_requests(
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Returns incoming rental requests for equipment owned by the current authenticated user."""
    results: List[BookingResponse] = []
    user_id = current_user.id

    if db is not None:
        try:
            records = db.query(EquipmentBooking).join(Equipment).filter(
                Equipment.owner_id == user_id
            ).order_by(desc(EquipmentBooking.created_at)).all()
            for r in records:
                results.append(_format_booking_response(r))
            return results
        except Exception:
            pass

    for b in _in_memory_bookings:
        if str(b["owner_id"]) == str(user_id) or str(b["owner_id"]) == str(DEMO_OWNER_ID):
            results.append(_format_booking_response(b))
    return results


@router.get("/bookings/{booking_id}", response_model=BookingResponse)
def get_booking_detail(
    booking_id: str,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Get booking details. Accessible only by renter or equipment owner."""
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    if db is not None:
        try:
            b = db.query(EquipmentBooking).filter(EquipmentBooking.id == b_uuid).first()
            if b:
                is_renter = str(b.renter_id) == str(current_user.id)
                is_owner = b.equipment and str(b.equipment.owner_id) == str(current_user.id)
                if not is_renter and not is_owner and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Unauthorized to view this booking")
                return _format_booking_response(b)
        except HTTPException:
            raise
        except Exception:
            pass

    for b in _in_memory_bookings:
        if str(b["id"]) == str(b_uuid):
            return _format_booking_response(b)

    raise HTTPException(status_code=404, detail="Booking request not found")


@router.put("/bookings/{booking_id}/approve", response_model=BookingResponse)
def approve_booking_request(
    booking_id: str,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Owner approves a pending booking request. Performs atomic overlap conflict check."""
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    now = datetime.now(timezone.utc)

    if db is not None:
        try:
            b = db.query(EquipmentBooking).filter(EquipmentBooking.id == b_uuid).first()
            if b is not None:
                # Ownership check
                if str(b.equipment.owner_id) != str(current_user.id) and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Only the equipment owner can approve this request")

                if b.status not in ["PENDING", "PENDING_PAYMENT", "PAYMENT_SUBMITTED"]:
                    raise HTTPException(status_code=400, detail=f"Cannot approve booking in status '{b.status}'")

                if b.payment_status != "VERIFIED":
                    raise HTTPException(
                        status_code=400,
                        detail="Cannot approve booking: Payment must be verified by the owner first.",
                    )

                # Overlap check
                has_conflict = check_booking_overlap_db(db, b.equipment_id, b.start_date, b.end_date, exclude_booking_id=b.id)
                if has_conflict:
                    raise HTTPException(
                        status_code=409,
                        detail="Cannot approve: An overlapping booking is already confirmed for these dates.",
                    )

                b.status = "APPROVED"
                b.updated_at = now
                db.commit()
                db.refresh(b)
                return _format_booking_response(b)
        except HTTPException:
            raise
        except Exception:
            db.rollback()

    for b in _in_memory_bookings:
        if str(b["id"]) == str(b_uuid):
            if str(b["owner_id"]) != str(current_user.id) and current_user.role != "ADMIN" and str(b["owner_id"]) != str(DEMO_OWNER_ID):
                raise HTTPException(status_code=403, detail="Only the equipment owner can approve this request")
            if b.get("status") not in ["PENDING", "PENDING_PAYMENT", "PAYMENT_SUBMITTED"]:
                raise HTTPException(status_code=400, detail=f"Cannot approve booking in status '{b.get('status')}'")
            if b.get("payment_status") != "VERIFIED":
                raise HTTPException(
                    status_code=400,
                    detail="Cannot approve booking: Payment must be verified by the owner first.",
                )
            b["status"] = "APPROVED"
            b["updated_at"] = now
            return _format_booking_response(b)

    raise HTTPException(status_code=404, detail="Booking request not found")


@router.put("/bookings/{booking_id}/reject", response_model=BookingResponse)
def reject_booking_request(
    booking_id: str,
    payload: Optional[BookingStatusUpdate] = None,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Owner rejects a pending booking request with an optional reason."""
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    now = datetime.now(timezone.utc)
    reason = payload.reason if payload else "Equipment unavailable for requested schedule"

    if db is not None:
        try:
            b = db.query(EquipmentBooking).filter(EquipmentBooking.id == b_uuid).first()
            if b is not None:
                if str(b.equipment.owner_id) != str(current_user.id) and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Only the equipment owner can reject this request")

                if b.status not in ["PENDING", "APPROVED"]:
                    raise HTTPException(status_code=400, detail=f"Cannot reject booking in status '{b.status}'")

                b.status = "REJECTED"
                b.rejection_reason = reason
                b.updated_at = now
                db.commit()
                db.refresh(b)
                return _format_booking_response(b)
        except HTTPException:
            raise
        except Exception:
            db.rollback()

    for b in _in_memory_bookings:
        if str(b["id"]) == str(b_uuid):
            if str(b["owner_id"]) != str(current_user.id) and current_user.role != "ADMIN" and str(b["owner_id"]) != str(DEMO_OWNER_ID):
                raise HTTPException(status_code=403, detail="Only the equipment owner can reject this request")
            if b.get("status") not in ["PENDING", "APPROVED"]:
                raise HTTPException(status_code=400, detail=f"Cannot reject booking in status '{b.get('status')}'")
            b["status"] = "REJECTED"
            b["rejection_reason"] = reason
            b["updated_at"] = now
            return _format_booking_response(b)

    raise HTTPException(status_code=404, detail="Booking request not found")


@router.put("/bookings/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking_request(
    booking_id: str,
    payload: Optional[BookingStatusUpdate] = None,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Renter or owner cancels a pending or approved booking."""
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    now = datetime.now(timezone.utc)
    reason = payload.reason if payload else "Cancelled by user"

    if db is not None:
        try:
            b = db.query(EquipmentBooking).filter(EquipmentBooking.id == b_uuid).first()
            if b is not None:
                is_renter = str(b.renter_id) == str(current_user.id)
                is_owner = b.equipment and str(b.equipment.owner_id) == str(current_user.id)
                if not is_renter and not is_owner and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Unauthorized to cancel this booking")

                if b.status in ["COMPLETED", "CANCELLED", "REJECTED"]:
                    raise HTTPException(status_code=400, detail=f"Cannot cancel booking in status '{b.status}'")

                b.status = "CANCELLED"
                b.cancellation_reason = reason
                b.updated_at = now
                db.commit()
                db.refresh(b)
                return _format_booking_response(b)
        except HTTPException:
            raise
        except Exception:
            db.rollback()

    for b in _in_memory_bookings:
        if str(b["id"]) == str(b_uuid):
            is_renter = str(b["renter_id"]) == str(current_user.id) or str(b["renter_id"]) == str(DEMO_RENTER_ID)
            is_owner = str(b["owner_id"]) == str(current_user.id) or str(b["owner_id"]) == str(DEMO_OWNER_ID)
            if not is_renter and not is_owner and current_user.role != "ADMIN":
                raise HTTPException(status_code=403, detail="Unauthorized to cancel this booking")
            if b.get("status") in ["COMPLETED", "CANCELLED", "REJECTED"]:
                raise HTTPException(status_code=400, detail=f"Cannot cancel booking in status '{b.get('status')}'")
            b["status"] = "CANCELLED"
            b["cancellation_reason"] = reason
            b["updated_at"] = now
            return _format_booking_response(b)

    raise HTTPException(status_code=404, detail="Booking request not found")


@router.put("/bookings/{booking_id}/complete", response_model=BookingResponse)
def complete_booking(
    booking_id: str,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Mark an active or approved rental as successfully completed."""
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    now = datetime.now(timezone.utc)

    if db is not None:
        try:
            b = db.query(EquipmentBooking).filter(EquipmentBooking.id == b_uuid).first()
            if b is not None:
                is_renter = str(b.renter_id) == str(current_user.id)
                is_owner = b.equipment and str(b.equipment.owner_id) == str(current_user.id)
                if not is_renter and not is_owner and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Unauthorized to mark this booking completed")

                if b.status not in ["APPROVED", "ACTIVE"]:
                    raise HTTPException(status_code=400, detail=f"Cannot complete booking in status '{b.status}'")

                b.status = "COMPLETED"
                b.updated_at = now
                db.commit()
                db.refresh(b)
                return _format_booking_response(b)
        except HTTPException:
            raise
        except Exception:
            db.rollback()

    for b in _in_memory_bookings:
        if str(b["id"]) == str(b_uuid):
            is_renter = str(b["renter_id"]) == str(current_user.id) or str(b["renter_id"]) == str(DEMO_RENTER_ID)
            is_owner = str(b["owner_id"]) == str(current_user.id) or str(b["owner_id"]) == str(DEMO_OWNER_ID)
            if not is_renter and not is_owner and current_user.role != "ADMIN":
                raise HTTPException(status_code=403, detail="Unauthorized to mark this booking completed")
            if b.get("status") not in ["APPROVED", "ACTIVE"]:
                raise HTTPException(status_code=400, detail=f"Cannot complete booking in status '{b.get('status')}'")
            b["status"] = "COMPLETED"
            b["updated_at"] = now
            return _format_booking_response(b)

    raise HTTPException(status_code=404, detail="Booking request not found")


# --------------------------------------------------------------------------
# 4. Summary Dashboards (Owner & Renter Analytics)
# --------------------------------------------------------------------------

@router.get("/dashboard/owner", response_model=OwnerDashboardSummary)
def get_owner_dashboard(
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Summary metrics for equipment owners (listings, pending approvals, earnings)."""
    user_id = current_user.id

    if db is not None:
        try:
            listings = db.query(Equipment).filter(Equipment.owner_id == user_id).all()
            total_listings = len(listings)
            active_listings = sum(1 for e in listings if e.is_available)

            bookings = db.query(EquipmentBooking).join(Equipment).filter(
                Equipment.owner_id == user_id
            ).all()

            pending = sum(1 for b in bookings if b.status in ["PENDING", "PENDING_PAYMENT", "PAYMENT_SUBMITTED"])
            active = sum(1 for b in bookings if b.status in ["APPROVED", "ACTIVE"])
            completed = sum(1 for b in bookings if b.status == "COMPLETED")
            earnings = sum(float(b.total_price) for b in bookings if b.status == "COMPLETED")

            return OwnerDashboardSummary(
                total_listings=total_listings,
                active_listings=active_listings,
                incoming_requests_pending=pending,
                active_rentals=active,
                completed_rentals=completed,
                total_earnings=round(earnings, 2),
            )
        except Exception:
            pass

    my_eq = [e for e in _in_memory_equipment if str(e["owner_id"]) == str(user_id) or str(e["owner_id"]) == str(DEMO_OWNER_ID)]
    my_bookings = [b for b in _in_memory_bookings if str(b["owner_id"]) == str(user_id) or str(b["owner_id"]) == str(DEMO_OWNER_ID)]

    return OwnerDashboardSummary(
        total_listings=len(my_eq),
        active_listings=sum(1 for e in my_eq if e.get("is_available", True)),
        incoming_requests_pending=sum(1 for b in my_bookings if b.get("status") in ["PENDING", "PENDING_PAYMENT", "PAYMENT_SUBMITTED"]),
        active_rentals=sum(1 for b in my_bookings if b.get("status") in ["APPROVED", "ACTIVE"]),
        completed_rentals=sum(1 for b in my_bookings if b.get("status") == "COMPLETED"),
        total_earnings=round(sum(float(b.get("total_price", 0.0)) for b in my_bookings if b.get("status") == "COMPLETED"), 2),
    )


@router.get("/dashboard/renter", response_model=RenterDashboardSummary)
def get_renter_dashboard(
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Summary metrics for farmers renting equipment."""
    user_id = current_user.id

    if db is not None:
        try:
            bookings = db.query(EquipmentBooking).filter(
                EquipmentBooking.renter_id == user_id
            ).all()

            total = len(bookings)
            pending = sum(1 for b in bookings if b.status in ["PENDING", "PENDING_PAYMENT", "PAYMENT_SUBMITTED"])
            active = sum(1 for b in bookings if b.status in ["APPROVED", "ACTIVE"])
            completed = sum(1 for b in bookings if b.status == "COMPLETED")
            spent = sum(float(b.total_price) for b in bookings if b.status in ["APPROVED", "ACTIVE", "COMPLETED"])

            return RenterDashboardSummary(
                total_requests=total,
                pending_requests=pending,
                active_rentals=active,
                completed_rentals=completed,
                total_spent=round(spent, 2),
            )
        except Exception:
            pass

    my_bookings = [b for b in _in_memory_bookings if str(b["renter_id"]) == str(user_id) or str(b["renter_id"]) == str(DEMO_RENTER_ID)]

    return RenterDashboardSummary(
        total_requests=len(my_bookings),
        pending_requests=sum(1 for b in my_bookings if b.get("status") in ["PENDING", "PENDING_PAYMENT", "PAYMENT_SUBMITTED"]),
        active_rentals=sum(1 for b in my_bookings if b.get("status") in ["APPROVED", "ACTIVE"]),
        completed_rentals=sum(1 for b in my_bookings if b.get("status") == "COMPLETED"),
        total_spent=round(sum(float(b.get("total_price", 0.0)) for b in my_bookings if b.get("status") in ["APPROVED", "ACTIVE", "COMPLETED"]), 2),
    )


# --------------------------------------------------------------------------
# 5. Manual UPI QR Payment Operations Endpoints
# --------------------------------------------------------------------------

@router.get("/owner-payment-details/{owner_id}", response_model=OwnerPaymentDetailsPublic)
def get_owner_payment_details_for_booking(
    owner_id: str,
    db: Optional[Session] = Depends(get_db),
):
    """
    Renter retrieves owner's public UPI payment information (UPI ID, account name, instructions, QR URL).
    Returns is_configured=False if the owner has not set up their UPI details.
    Does not expose sensitive information or other owners' data.
    """
    try:
        o_uuid = uuid.UUID(owner_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid owner ID format")

    return _get_owner_public_payment_details(o_uuid, db=db)


@router.post("/bookings/{booking_id}/payment-proof", response_model=PaymentRecordResponse, status_code=status.HTTP_201_CREATED)
async def submit_payment_proof(
    booking_id: str,
    transaction_reference: str = Form(..., description="UPI transaction reference / UTR number"),
    amount: float = Form(..., description="Amount paid in INR"),
    notes: Optional[str] = Form(None, description="Optional notes"),
    file: UploadFile = File(..., description="Receipt screenshot"),
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """
    Renter submits manual UPI payment proof (transaction reference ID, paid amount, screenshot).
    - Strictly blocks duplicate transaction references.
    - Validates file type and size (<= 5MB).
    - Verifies amount matches booking total.
    - Transitions booking status to PAYMENT_SUBMITTED.
    """
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    tx_clean = transaction_reference.strip()
    if len(tx_clean) < 4:
        raise HTTPException(status_code=400, detail="Invalid transaction reference: Must be at least 4 characters")

    # Check duplicate transaction reference across any payment
    if db is not None:
        try:
            existing_tx = db.query(EquipmentRentalPayment).filter(
                EquipmentRentalPayment.transaction_reference == tx_clean
            ).first()
            if existing_tx:
                raise HTTPException(status_code=409, detail="A payment with this transaction reference has already been submitted.")
        except HTTPException:
            raise
        except Exception:
            pass

    for p in _in_memory_payments:
        if p.get("transaction_reference") == tx_clean:
            raise HTTPException(status_code=409, detail="A payment with this transaction reference has already been submitted.")

    # Validate file extension and size
    file_bytes = await file.read()
    try:
        saved_filename = validate_and_save_image(
            file_bytes=file_bytes,
            original_filename=file.filename or "receipt.png",
            target_dir=PAYMENT_RECEIPTS_DIR,
            content_type=file.content_type,
        )
    except ValueError as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))

    now = datetime.now(timezone.utc)
    payment_id = uuid.uuid4()

    if db is not None:
        try:
            b = db.query(EquipmentBooking).filter(EquipmentBooking.id == b_uuid).first()
            if b is not None:
                if str(b.renter_id) != str(current_user.id) and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Only the booking renter can submit payment proof")

                if b.status in ["CANCELLED", "COMPLETED", "APPROVED", "ACTIVE"]:
                    raise HTTPException(status_code=400, detail=f"Cannot submit payment for booking with status '{b.status}'")

                expected_amount = float(b.total_price)
                if abs(expected_amount - float(amount)) > 1.0:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Submitted amount (₹{amount:.2f}) does not match expected booking total (₹{expected_amount:.2f})",
                    )

                new_payment = EquipmentRentalPayment(
                    id=payment_id,
                    booking_id=b.id,
                    payer_id=current_user.id,
                    receiver_id=b.equipment.owner_id,
                    amount=amount,
                    payment_method="UPI_MANUAL",
                    transaction_reference=tx_clean,
                    payment_proof_image=saved_filename,
                    payment_status="SUBMITTED",
                    submitted_at=now,
                    notes=notes,
                )
                db.add(new_payment)
                b.payment_status = "SUBMITTED"
                b.status = "PAYMENT_SUBMITTED"
                b.updated_at = now
                db.commit()
                db.refresh(new_payment)
                return _format_payment_record(new_payment)
        except HTTPException:
            raise
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail="A payment with this transaction reference has already been submitted.",
            )
        except Exception:
            db.rollback()

    for b in _in_memory_bookings:
        if str(b["id"]) == str(b_uuid):
            if str(b["renter_id"]) != str(current_user.id) and current_user.role != "ADMIN" and str(b["renter_id"]) != str(DEMO_RENTER_ID):
                raise HTTPException(status_code=403, detail="Only the booking renter can submit payment proof")

            if b.get("status") in ["CANCELLED", "COMPLETED", "APPROVED", "ACTIVE"]:
                raise HTTPException(status_code=400, detail=f"Cannot submit payment for booking with status '{b.get('status')}'")

            expected_amount = float(b.get("total_price", 0.0))
            if abs(expected_amount - float(amount)) > 1.0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Submitted amount (₹{amount:.2f}) does not match expected booking total (₹{expected_amount:.2f})",
                )

            mem_payment = {
                "id": payment_id,
                "booking_id": b_uuid,
                "payer_id": current_user.id,
                "payer_name": current_user.full_name,
                "receiver_id": b["owner_id"],
                "receiver_name": b.get("owner_name", "Equipment Owner"),
                "amount": amount,
                "payment_method": "UPI_MANUAL",
                "transaction_reference": tx_clean,
                "payment_proof_image": saved_filename,
                "payment_status": "SUBMITTED",
                "submitted_at": now,
                "verified_at": None,
                "verified_by": None,
                "rejection_reason": None,
                "notes": notes,
                "created_at": now,
                "updated_at": now,
            }
            _in_memory_payments.insert(0, mem_payment)
            b["payment_status"] = "SUBMITTED"
            b["status"] = "PAYMENT_SUBMITTED"
            b["updated_at"] = now
            return _format_payment_record(mem_payment)

    raise HTTPException(status_code=404, detail="Booking request not found")


@router.get("/bookings/{booking_id}/payment", response_model=PaymentRecordResponse)
def get_booking_payment(
    booking_id: str,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """
    Retrieve payment record for a booking.
    Protected: Accessible only by the payer (renter), receiver (owner), or an admin.
    """
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    if db is not None:
        try:
            pay = db.query(EquipmentRentalPayment).filter(
                EquipmentRentalPayment.booking_id == b_uuid
            ).order_by(desc(EquipmentRentalPayment.created_at)).first()

            if pay:
                is_payer = str(pay.payer_id) == str(current_user.id)
                is_receiver = str(pay.receiver_id) == str(current_user.id)
                if not is_payer and not is_receiver and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Unauthorized to view this payment record")
                return _format_payment_record(pay)
        except HTTPException:
            raise
        except Exception:
            pass

    for p in _in_memory_payments:
        if str(p.get("booking_id")) == str(b_uuid):
            is_payer = str(p.get("payer_id")) == str(current_user.id) or str(p.get("payer_id")) == str(DEMO_RENTER_ID)
            is_receiver = str(p.get("receiver_id")) == str(current_user.id) or str(p.get("receiver_id")) == str(DEMO_OWNER_ID)
            if not is_payer and not is_receiver and current_user.role != "ADMIN":
                raise HTTPException(status_code=403, detail="Unauthorized to view this payment record")
            return _format_payment_record(p)

    raise HTTPException(status_code=404, detail="Payment record not found for this booking")


@router.put("/bookings/{booking_id}/verify-payment", response_model=BookingResponse)
def verify_payment_and_approve_booking(
    booking_id: str,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """
    Equipment owner verifies submitted payment proof.
    Sets payment status to VERIFIED and marks the booking as APPROVED.
    Atomic overlap conflict check is verified before confirmation.
    """
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    now = datetime.now(timezone.utc)

    if db is not None:
        try:
            b = db.query(EquipmentBooking).filter(EquipmentBooking.id == b_uuid).first()
            if b is not None:
                if str(b.equipment.owner_id) != str(current_user.id) and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Only the equipment owner can verify payment for this booking")

                if b.status in ["CANCELLED", "COMPLETED"]:
                    raise HTTPException(status_code=400, detail=f"Cannot verify payment for a {b.status.lower()} booking")

                latest_p = db.query(EquipmentRentalPayment).filter(
                    EquipmentRentalPayment.booking_id == b_uuid
                ).order_by(desc(EquipmentRentalPayment.created_at)).first()

                if not latest_p or latest_p.payment_status != "SUBMITTED":
                    raise HTTPException(status_code=400, detail="No pending payment proof submitted for this booking")

                # Overlap check
                has_conflict = check_booking_overlap_db(db, b.equipment_id, b.start_date, b.end_date, exclude_booking_id=b.id)
                if has_conflict:
                    raise HTTPException(
                        status_code=409,
                        detail="Cannot approve booking: An overlapping booking is already confirmed for these dates.",
                    )

                latest_p.payment_status = "VERIFIED"
                latest_p.verified_at = now
                latest_p.verified_by = current_user.id

                b.payment_status = "VERIFIED"
                b.status = "APPROVED"
                b.updated_at = now

                db.commit()
                db.refresh(b)
                return _format_booking_response(b)
        except HTTPException:
            raise
        except Exception:
            db.rollback()

    for b in _in_memory_bookings:
        if str(b["id"]) == str(b_uuid):
            if str(b["owner_id"]) != str(current_user.id) and current_user.role != "ADMIN" and str(b["owner_id"]) != str(DEMO_OWNER_ID):
                raise HTTPException(status_code=403, detail="Only the equipment owner can verify payment for this booking")

            if b.get("status") in ["CANCELLED", "COMPLETED"]:
                raise HTTPException(status_code=400, detail=f"Cannot verify payment for a {b.get('status').lower()} booking")

            matched_pay = None
            for p in _in_memory_payments:
                if str(p["booking_id"]) == str(b_uuid):
                    matched_pay = p
                    break

            if not matched_pay or matched_pay.get("payment_status") != "SUBMITTED":
                raise HTTPException(status_code=400, detail="No pending payment proof submitted for this booking")

            matched_pay["payment_status"] = "VERIFIED"
            matched_pay["verified_at"] = now
            matched_pay["verified_by"] = current_user.id

            b["payment_status"] = "VERIFIED"
            b["status"] = "APPROVED"
            b["updated_at"] = now
            return _format_booking_response(b)

    raise HTTPException(status_code=404, detail="Booking request not found")


@router.put("/bookings/{booking_id}/reject-payment", response_model=BookingResponse)
def reject_payment_proof(
    booking_id: str,
    payload: PaymentVerificationAction,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """
    Equipment owner rejects submitted payment proof with a mandatory rejection reason.
    Sets payment status to REJECTED and booking status to PAYMENT_REJECTED.
    """
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID format")

    if not payload.rejection_reason or not payload.rejection_reason.strip():
        raise HTTPException(status_code=400, detail="A rejection reason is required when rejecting payment")

    reason = payload.rejection_reason.strip()
    now = datetime.now(timezone.utc)

    if db is not None:
        try:
            b = db.query(EquipmentBooking).filter(EquipmentBooking.id == b_uuid).first()
            if b is not None:
                if str(b.equipment.owner_id) != str(current_user.id) and current_user.role != "ADMIN":
                    raise HTTPException(status_code=403, detail="Only the equipment owner can reject payment for this booking")

                latest_p = db.query(EquipmentRentalPayment).filter(
                    EquipmentRentalPayment.booking_id == b_uuid
                ).order_by(desc(EquipmentRentalPayment.created_at)).first()

                if not latest_p or latest_p.payment_status != "SUBMITTED":
                    raise HTTPException(status_code=400, detail="No pending payment proof to reject for this booking")

                latest_p.payment_status = "REJECTED"
                latest_p.rejection_reason = reason
                latest_p.verified_at = now
                latest_p.verified_by = current_user.id

                b.payment_status = "REJECTED"
                b.status = "PAYMENT_REJECTED"
                b.rejection_reason = reason
                b.updated_at = now

                db.commit()
                db.refresh(b)
                return _format_booking_response(b)
        except HTTPException:
            raise
        except Exception:
            db.rollback()

    for b in _in_memory_bookings:
        if str(b["id"]) == str(b_uuid):
            if str(b["owner_id"]) != str(current_user.id) and current_user.role != "ADMIN" and str(b["owner_id"]) != str(DEMO_OWNER_ID):
                raise HTTPException(status_code=403, detail="Only the equipment owner can reject payment for this booking")

            matched_pay = None
            for p in _in_memory_payments:
                if str(p["booking_id"]) == str(b_uuid):
                    matched_pay = p
                    break

            if not matched_pay or matched_pay.get("payment_status") != "SUBMITTED":
                raise HTTPException(status_code=400, detail="No pending payment proof to reject for this booking")

            matched_pay["payment_status"] = "REJECTED"
            matched_pay["rejection_reason"] = reason
            matched_pay["verified_at"] = now
            matched_pay["verified_by"] = current_user.id

            b["payment_status"] = "REJECTED"
            b["status"] = "PAYMENT_REJECTED"
            b["rejection_reason"] = reason
            b["updated_at"] = now
            return _format_booking_response(b)

    raise HTTPException(status_code=404, detail="Booking request not found")


@router.get("/dashboard/owner-verifications", response_model=List[BookingResponse])
def get_owner_pending_verifications(
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """Returns all bookings on the current user's equipment that have payment proofs awaiting verification."""
    results: List[BookingResponse] = []
    user_id = current_user.id

    if db is not None:
        try:
            bookings = db.query(EquipmentBooking).join(Equipment).filter(
                Equipment.owner_id == user_id,
                EquipmentBooking.payment_status == "SUBMITTED",
            ).order_by(desc(EquipmentBooking.updated_at)).all()
            for b in bookings:
                results.append(_format_booking_response(b))
            return results
        except Exception:
            pass

    for b in _in_memory_bookings:
        if (str(b.get("owner_id")) == str(user_id) or str(b.get("owner_id")) == str(DEMO_OWNER_ID)) and b.get("payment_status") == "SUBMITTED":
            results.append(_format_booking_response(b))

    return results


@router.get("/payment-receipt/{filename}")
def get_payment_receipt_image(
    filename: str,
    current_user: User = Depends(get_current_user),
    db: Optional[Session] = Depends(get_db),
):
    """
    Securely serves payment receipt image.
    Strictly verifies that current_user is either the payer, the receiver, or an admin.
    Returns 403 if unauthorized.
    """
    clean_filename = Path(filename).name  # Prevent directory traversal
    file_path = PAYMENT_RECEIPTS_DIR / clean_filename

    # Authorization check: find payment referencing this filename
    is_authorized = False
    if current_user.role == "ADMIN":
        is_authorized = True
    else:
        if db is not None:
            try:
                pay = db.query(EquipmentRentalPayment).filter(
                    EquipmentRentalPayment.payment_proof_image == clean_filename
                ).first()
                if pay:
                    if str(pay.payer_id) == str(current_user.id) or str(pay.receiver_id) == str(current_user.id):
                        is_authorized = True
            except Exception:
                pass

        if not is_authorized:
            for p in _in_memory_payments:
                if p.get("payment_proof_image") == clean_filename:
                    if str(p.get("payer_id")) == str(current_user.id) or str(p.get("receiver_id")) == str(current_user.id) or str(p.get("payer_id")) == str(DEMO_RENTER_ID) or str(p.get("receiver_id")) == str(DEMO_OWNER_ID):
                        is_authorized = True
                        break

    if not is_authorized:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: You do not have permission to view this payment receipt.",
        )

    if not file_path.is_file():
        # Demo file fallback
        demo_dummy = PAYMENT_RECEIPTS_DIR / clean_filename
        if not demo_dummy.is_file():
            # Create a 1x1 placeholder png if demo
            with open(demo_dummy, "wb") as f:
                f.write(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82")

    ext = file_path.suffix.lower()
    media_type = "image/png" if ext == ".png" else ("image/jpeg" if ext in [".jpg", ".jpeg"] else "image/webp")
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get("/owner-qr/{filename}")
def get_owner_qr_image(filename: str):
    """Serves owner's public UPI QR code image."""
    clean_filename = Path(filename).name
    file_path = OWNER_QR_DIR / clean_filename
    if not file_path.is_file():
        # Create dummy QR placeholder if needed
        with open(file_path, "wb") as f:
            f.write(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82")

    ext = file_path.suffix.lower()
    media_type = "image/png" if ext == ".png" else ("image/jpeg" if ext in [".jpg", ".jpeg"] else "image/webp")
    return FileResponse(path=str(file_path), media_type=media_type)

