import uuid
from sqlalchemy import Column, String, Numeric, Boolean, ForeignKey, Text, Integer, DateTime
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database.base import Base, TimestampMixin

class Equipment(Base, TimestampMixin):
    __tablename__ = "equipment"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    owner_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False, index=True)
    category = Column(String(100), nullable=False, index=True)  # Tractor, Harvester, Rotavator, Seed Drill, Drone, etc.
    description = Column(Text, nullable=True)
    brand = Column(String(100), nullable=True)
    model_name = Column(String(100), nullable=True)
    manufacturing_year = Column(Integer, nullable=True)
    image_url = Column(String(500), nullable=True)
    rental_price = Column(Numeric(10, 2), nullable=False)
    pricing_unit = Column(String(20), nullable=False, default="hour")  # hour, day, acre
    security_deposit = Column(Numeric(10, 2), nullable=False, default=0.0)
    condition = Column(String(50), nullable=False, default="Good")  # Excellent, Good, Fair
    location_name = Column(String(255), nullable=False)
    latitude = Column(Numeric(10, 6), nullable=True)
    longitude = Column(Numeric(10, 6), nullable=True)
    delivery_available = Column(Boolean, nullable=False, default=False)
    delivery_charge = Column(Numeric(10, 2), nullable=False, default=0.0)
    operator_provided = Column(Boolean, nullable=False, default=False)
    operator_charge = Column(Numeric(10, 2), nullable=False, default=0.0)
    is_available = Column(Boolean, nullable=False, default=True, index=True)
    min_rental_duration = Column(Numeric(6, 2), nullable=False, default=1.0)
    max_rental_duration = Column(Numeric(6, 2), nullable=True)

    owner = relationship("User", foreign_keys=[owner_id])
    bookings = relationship("EquipmentBooking", back_populates="equipment", cascade="all, delete-orphan")


class EquipmentBooking(Base, TimestampMixin):
    __tablename__ = "equipment_bookings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    equipment_id = Column(UUID(as_uuid=True), ForeignKey("equipment.id", ondelete="CASCADE"), nullable=False, index=True)
    renter_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(UUID(as_uuid=True), ForeignKey("farms.id", ondelete="SET NULL"), nullable=True, index=True)
    
    start_date = Column(DateTime, nullable=False)
    end_date = Column(DateTime, nullable=False)
    duration = Column(Numeric(6, 2), nullable=False)  # hours, days, or acres
    pricing_unit = Column(String(20), nullable=False, default="hour")
    
    base_price = Column(Numeric(10, 2), nullable=False, default=0.0)
    delivery_cost = Column(Numeric(10, 2), nullable=False, default=0.0)
    operator_cost = Column(Numeric(10, 2), nullable=False, default=0.0)
    security_deposit = Column(Numeric(10, 2), nullable=False, default=0.0)
    total_price = Column(Numeric(10, 2), nullable=False)
    
    delivery_requested = Column(Boolean, nullable=False, default=False)
    operator_requested = Column(Boolean, nullable=False, default=False)
    purpose = Column(String(255), nullable=True)
    farm_location = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    
    status = Column(String(50), nullable=False, default="PENDING_PAYMENT", index=True)  # PENDING_PAYMENT, PAYMENT_SUBMITTED, APPROVED, REJECTED, CANCELLED, ACTIVE, COMPLETED, PAYMENT_REJECTED
    payment_status = Column(String(50), nullable=False, default="PENDING_PAYMENT", index=True)  # PENDING_PAYMENT, SUBMITTED, VERIFIED, REJECTED
    rejection_reason = Column(Text, nullable=True)
    cancellation_reason = Column(Text, nullable=True)

    equipment = relationship("Equipment", back_populates="bookings")
    renter = relationship("User", foreign_keys=[renter_id])
    farm = relationship("Farm", foreign_keys=[farm_id])
    payments = relationship("EquipmentRentalPayment", back_populates="booking", cascade="all, delete-orphan", order_by="desc(EquipmentRentalPayment.created_at)")


class OwnerPaymentProfile(Base, TimestampMixin):
    """
    Owner-level payment profile storing UPI ID, QR code image, account name,
    and instructions shared across all listings owned by this user.
    """
    __tablename__ = "owner_payment_profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    upi_id = Column(String(100), nullable=False)
    account_name = Column(String(150), nullable=True)
    qr_code_image = Column(String(500), nullable=True)  # relative filename or URL
    payment_instructions = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)

    owner = relationship("User", foreign_keys=[user_id])


class EquipmentRentalPayment(Base, TimestampMixin):
    """
    Manual UPI payment record submitted by renter and verified/rejected by equipment owner.
    """
    __tablename__ = "equipment_rental_payments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    booking_id = Column(UUID(as_uuid=True), ForeignKey("equipment_bookings.id", ondelete="CASCADE"), nullable=False, index=True)
    payer_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    receiver_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Numeric(10, 2), nullable=False)
    payment_method = Column(String(50), nullable=False, default="UPI_MANUAL")  # Future compatible: RAZORPAY, STRIPE
    transaction_reference = Column(String(100), nullable=False, unique=True, index=True)  # UTR / UPI Ref ID
    payment_proof_image = Column(String(500), nullable=False)  # secure filename in protected storage
    payment_status = Column(String(50), nullable=False, default="SUBMITTED", index=True)  # PENDING, SUBMITTED, VERIFIED, REJECTED
    submitted_at = Column(DateTime, nullable=False)
    verified_at = Column(DateTime, nullable=True)
    verified_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)

    booking = relationship("EquipmentBooking", back_populates="payments")
    payer = relationship("User", foreign_keys=[payer_id])
    receiver = relationship("User", foreign_keys=[receiver_id])
    verifier = relationship("User", foreign_keys=[verified_by])
