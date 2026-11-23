from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel, Field

# --------------------------------------------------------------------------
# Equipment Schemas
# --------------------------------------------------------------------------

class EquipmentBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=255, description="Equipment title, e.g. Mahindra 575 DI Tractor")
    category: str = Field(..., min_length=2, max_length=100, description="Category (Tractor, Harvester, Rotavator, Drone, etc.)")
    description: Optional[str] = Field(None, max_length=2000)
    brand: Optional[str] = Field(None, max_length=100)
    model_name: Optional[str] = Field(None, max_length=100)
    manufacturing_year: Optional[int] = Field(None, ge=1990, le=2030)
    image_url: Optional[str] = Field(None, max_length=500)
    rental_price: float = Field(..., gt=0, description="Price per unit in INR (₹)")
    pricing_unit: str = Field("hour", description="Rental pricing unit: 'hour', 'day', 'acre'")
    security_deposit: float = Field(0.0, ge=0, description="Refundable security deposit in INR (₹)")
    condition: str = Field("Good", description="Condition: 'Excellent', 'Good', 'Fair'")
    location_name: str = Field(..., min_length=2, max_length=255, description="Village, District or Town")
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    delivery_available: bool = Field(False, description="Whether owner offers field delivery")
    delivery_charge: float = Field(0.0, ge=0, description="Delivery charge in INR")
    operator_provided: bool = Field(False, description="Whether skilled driver/operator is available")
    operator_charge: float = Field(0.0, ge=0, description="Operator charge in INR")
    min_rental_duration: float = Field(1.0, gt=0, description="Minimum rental duration")
    max_rental_duration: Optional[float] = Field(None, gt=0)


class EquipmentCreate(EquipmentBase):
    pass


class EquipmentUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=255)
    category: Optional[str] = Field(None, min_length=2, max_length=100)
    description: Optional[str] = Field(None, max_length=2000)
    brand: Optional[str] = Field(None, max_length=100)
    model_name: Optional[str] = Field(None, max_length=100)
    manufacturing_year: Optional[int] = Field(None, ge=1990, le=2030)
    image_url: Optional[str] = Field(None, max_length=500)
    rental_price: Optional[float] = Field(None, gt=0)
    pricing_unit: Optional[str] = None
    security_deposit: Optional[float] = Field(None, ge=0)
    condition: Optional[str] = None
    location_name: Optional[str] = Field(None, min_length=2, max_length=255)
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    delivery_available: Optional[bool] = None
    delivery_charge: Optional[float] = Field(None, ge=0)
    operator_provided: Optional[bool] = None
    operator_charge: Optional[float] = Field(None, ge=0)
    is_available: Optional[bool] = None
    min_rental_duration: Optional[float] = Field(None, gt=0)
    max_rental_duration: Optional[float] = Field(None, gt=0)


class EquipmentResponse(BaseModel):
    id: str
    owner_id: str
    owner_name: Optional[str] = "Farm Owner"
    owner_phone: Optional[str] = None
    name: str
    category: str
    description: Optional[str] = None
    brand: Optional[str] = None
    model_name: Optional[str] = None
    manufacturing_year: Optional[int] = None
    image_url: Optional[str] = None
    rental_price: float
    pricing_unit: str
    security_deposit: float
    condition: str
    location_name: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    delivery_available: bool
    delivery_charge: float
    operator_provided: bool
    operator_charge: float
    is_available: bool
    min_rental_duration: float
    max_rental_duration: Optional[float] = None
    distance_km: Optional[float] = None
    rating: float = 4.8
    total_bookings_count: int = 0
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class EquipmentCategoryCount(BaseModel):
    category: str
    count: int


# --------------------------------------------------------------------------
# Booking Schemas
# --------------------------------------------------------------------------

class BookingCreate(BaseModel):
    equipment_id: str = Field(..., description="UUID of the equipment to book")
    farm_id: Optional[str] = Field(None, description="Optional UUID of the farm/plot where equipment is needed")
    start_date: datetime = Field(..., description="Start timestamp of rental")
    end_date: datetime = Field(..., description="End timestamp of rental")
    duration: float = Field(..., gt=0, description="Duration in hours, days, or acres")
    pricing_unit: Optional[str] = Field(None, description="hour, day, or acre (defaults to equipment's unit)")
    delivery_requested: bool = Field(False, description="Whether renter requests delivery to field")
    operator_requested: bool = Field(False, description="Whether renter requests skilled operator")
    purpose: Optional[str] = Field(None, max_length=255, description="Agricultural task (e.g., Ploughing, Sowing, Harvesting)")
    farm_location: Optional[str] = Field(None, max_length=255, description="Destination field location")
    notes: Optional[str] = Field(None, max_length=1000)


class BookingStatusUpdate(BaseModel):
    status: str = Field(..., description="Target status: APPROVED, REJECTED, CANCELLED, ACTIVE, COMPLETED")
    reason: Optional[str] = Field(None, max_length=1000, description="Reason for rejection or cancellation")


class BookingResponse(BaseModel):
    id: str
    equipment_id: str
    equipment_name: str
    equipment_category: str
    equipment_image_url: Optional[str] = None
    owner_id: str
    owner_name: Optional[str] = "Equipment Owner"
    owner_phone: Optional[str] = None
    renter_id: str
    renter_name: Optional[str] = "Farmer Renter"
    renter_phone: Optional[str] = None
    farm_id: Optional[str] = None
    farm_name: Optional[str] = None
    start_date: str
    end_date: str
    duration: float
    pricing_unit: str
    base_price: float
    delivery_cost: float
    operator_cost: float
    security_deposit: float
    total_price: float
    delivery_requested: bool
    operator_requested: bool
    purpose: Optional[str] = None
    farm_location: Optional[str] = None
    notes: Optional[str] = None
    status: str
    payment_status: Optional[str] = "PENDING_PAYMENT"
    rejection_reason: Optional[str] = None
    cancellation_reason: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None
    latest_payment: Optional["PaymentRecordResponse"] = None
    owner_payment_details: Optional["OwnerPaymentDetailsPublic"] = None


class BookedSlotResponse(BaseModel):
    booking_id: str
    start_date: str
    end_date: str
    status: str


class CostEstimateRequest(BaseModel):
    equipment_id: str
    start_date: datetime
    end_date: datetime
    duration: float = Field(..., gt=0)
    delivery_requested: bool = False
    operator_requested: bool = False


class CostEstimateResponse(BaseModel):
    equipment_id: str
    equipment_name: str
    pricing_unit: str
    duration: float
    base_price: float
    delivery_cost: float
    operator_cost: float
    security_deposit: float
    total_price: float
    currency: str = "INR"


class OwnerDashboardSummary(BaseModel):
    total_listings: int
    active_listings: int
    incoming_requests_pending: int
    active_rentals: int
    completed_rentals: int
    total_earnings: float


class RenterDashboardSummary(BaseModel):
    total_requests: int
    pending_requests: int
    active_rentals: int
    completed_rentals: int
    total_spent: float


# --------------------------------------------------------------------------
# Manual UPI Payment Schemas
# --------------------------------------------------------------------------

class OwnerPaymentProfileCreate(BaseModel):
    upi_id: str = Field(..., min_length=3, max_length=100, description="Owner's UPI ID (e.g. farmer@okaxis)")
    account_name: Optional[str] = Field(None, max_length=150, description="Display name for receiving account")
    payment_instructions: Optional[str] = Field(None, max_length=1000, description="Optional payment guidelines or remarks")


class OwnerPaymentProfileUpdate(BaseModel):
    upi_id: Optional[str] = Field(None, min_length=3, max_length=100)
    account_name: Optional[str] = Field(None, max_length=150)
    payment_instructions: Optional[str] = Field(None, max_length=1000)
    is_active: Optional[bool] = None


class OwnerPaymentProfileResponse(BaseModel):
    id: str
    user_id: str
    upi_id: str
    account_name: Optional[str] = None
    qr_code_image: Optional[str] = None
    qr_code_url: Optional[str] = None
    payment_instructions: Optional[str] = None
    is_active: bool
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class OwnerPaymentDetailsPublic(BaseModel):
    owner_id: str
    owner_name: Optional[str] = None
    is_configured: bool = False
    upi_id: Optional[str] = None
    account_name: Optional[str] = None
    qr_code_url: Optional[str] = None
    payment_instructions: Optional[str] = None


class PaymentProofSubmit(BaseModel):
    transaction_reference: str = Field(..., min_length=4, max_length=100, description="UPI Reference ID / UTR number")
    amount: float = Field(..., gt=0, description="Amount paid in INR")
    notes: Optional[str] = Field(None, max_length=500, description="Optional note from renter")


class PaymentVerificationAction(BaseModel):
    action: str = Field(..., description="Action: 'VERIFY' or 'REJECT'")
    rejection_reason: Optional[str] = Field(None, max_length=1000, description="Mandatory when action is 'REJECT'")


class PaymentRecordResponse(BaseModel):
    id: str
    booking_id: str
    payer_id: str
    payer_name: Optional[str] = None
    receiver_id: str
    receiver_name: Optional[str] = None
    amount: float
    payment_method: str = "UPI_MANUAL"
    transaction_reference: str
    payment_proof_image: str
    payment_proof_url: str
    payment_status: str  # PENDING, SUBMITTED, VERIFIED, REJECTED
    submitted_at: str
    verified_at: Optional[str] = None
    verified_by: Optional[str] = None
    rejection_reason: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# Resolve forward references
try:
    BookingResponse.model_rebuild()
except AttributeError:
    BookingResponse.update_forward_refs()


