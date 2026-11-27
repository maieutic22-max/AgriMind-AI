from typing import List, Optional, Dict
from datetime import date
from pydantic import BaseModel, Field


# --------------------------------------------------------------------------
# Harvest Batch Schemas
# --------------------------------------------------------------------------
class HarvestBatchCreate(BaseModel):
    lot_code: Optional[str] = Field(None, max_length=50, description="Unique Lot Identifier, e.g. LOT-MZ-2026-001")
    crop_name: str = Field(..., min_length=2, max_length=100, description="Crop name, e.g. Maize, Soybean, Tomato")
    crop_variety: str = Field(..., min_length=1, max_length=100, description="Crop variety/hybrid")
    field_plot: str = Field(..., min_length=1, max_length=100, description="Plot/Field origin, e.g. North Plot - 3.0 ac")
    harvest_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    expected_quantity: float = Field(..., ge=0, description="Expected harvest quantity")
    actual_quantity: float = Field(..., ge=0, description="Actual harvested quantity")
    unit: Optional[str] = Field(default="Quintals", description="Unit: Quintals, Kg, Bags, Crates")
    quality_rating: Optional[str] = Field(default="Good", description="Excellent, Good, Fair, Poor")
    grade: Optional[str] = Field(default="Grade A", description="Grade A (Premium), Grade B (Standard), Grade C (Processing)")
    moisture_content: Optional[float] = Field(default=12.0, ge=0, le=100, description="Moisture percentage %")
    status: Optional[str] = Field(default="HARVESTED", description="HARVESTED, PROCESSING, STORED, DISPATCHED")
    notes: Optional[str] = None


class HarvestBatchUpdate(BaseModel):
    crop_name: Optional[str] = None
    crop_variety: Optional[str] = None
    field_plot: Optional[str] = None
    harvest_date: Optional[str] = None
    expected_quantity: Optional[float] = Field(None, ge=0)
    actual_quantity: Optional[float] = Field(None, ge=0)
    unit: Optional[str] = None
    quality_rating: Optional[str] = None
    grade: Optional[str] = None
    moisture_content: Optional[float] = Field(None, ge=0, le=100)
    status: Optional[str] = None
    notes: Optional[str] = None


class HarvestBatchResponse(BaseModel):
    id: str
    farm_id: Optional[str] = None
    lot_code: str
    crop_name: str
    crop_variety: str
    field_plot: str
    harvest_date: str
    expected_quantity: float
    actual_quantity: float
    unit: str
    quality_rating: str
    grade: str
    moisture_content: float
    status: str
    notes: Optional[str] = None
    created_at: Optional[str] = None
    # Derived analytical properties
    yield_variance: float = 0.0
    yield_efficiency_pct: float = 0.0
    total_stored_quantity: float = 0.0
    total_loss_quantity: float = 0.0
    loss_percentage: float = 0.0


# --------------------------------------------------------------------------
# Processing / Cleaning / Sorting / Packaging Schemas
# --------------------------------------------------------------------------
class ProcessingCreate(BaseModel):
    batch_id: str = Field(..., description="Target Harvest Batch UUID")
    activity_type: str = Field(..., description="CLEANING, SORTING_GRADING, PACKAGING, DRYING")
    activity_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    input_quantity: float = Field(..., ge=0, description="Quantity fed into process (in batch units)")
    output_quantity: float = Field(..., ge=0, description="Usable output quantity")
    waste_quantity: Optional[float] = Field(default=0.0, ge=0, description="Waste/cull quantity")
    packaging_type: Optional[str] = Field(None, description="e.g. Jute Bags 50kg, Plastic Crates 20kg")
    units_packed: Optional[int] = Field(default=0, ge=0, description="Count of packed bags or boxes")
    operator_name: str = Field(..., min_length=2, max_length=100, description="Operator or supervisor name")
    notes: Optional[str] = None


class ProcessingResponse(BaseModel):
    id: str
    batch_id: str
    lot_code: Optional[str] = None
    crop_name: Optional[str] = None
    activity_type: str
    activity_date: str
    input_quantity: float
    output_quantity: float
    waste_quantity: float
    packaging_type: Optional[str] = None
    units_packed: int
    operator_name: str
    notes: Optional[str] = None
    created_at: Optional[str] = None


# --------------------------------------------------------------------------
# Storage Schemas
# --------------------------------------------------------------------------
class StorageCreate(BaseModel):
    batch_id: str = Field(..., description="Harvest Batch UUID")
    facility_name: str = Field(..., min_length=2, max_length=150, description="Warehouse or silo facility name")
    facility_type: Optional[str] = Field(default="WAREHOUSE", description="ON_FARM, WAREHOUSE, COLD_STORAGE, SILO")
    storage_location: str = Field(..., min_length=1, max_length=100, description="Bin, Bay, or Rack identifier")
    stored_quantity: float = Field(..., gt=0, description="Quantity deposited into storage")
    storage_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    temperature_c: Optional[float] = Field(None, description="Storage temperature in Celsius")
    humidity_pct: Optional[float] = Field(None, ge=0, le=100, description="Relative humidity %")
    notes: Optional[str] = None


class StorageUpdateQuantity(BaseModel):
    dispatched_quantity: float = Field(..., gt=0, description="Quantity dispatched / moved out of storage")
    notes: Optional[str] = None


class StorageResponse(BaseModel):
    id: str
    batch_id: str
    lot_code: Optional[str] = None
    crop_name: Optional[str] = None
    facility_name: str
    facility_type: str
    storage_location: str
    stored_quantity: float
    current_quantity: float
    storage_date: str
    temperature_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    status: str
    notes: Optional[str] = None
    created_at: Optional[str] = None


# --------------------------------------------------------------------------
# Movement & Transfer Schemas
# --------------------------------------------------------------------------
class MovementCreate(BaseModel):
    batch_id: str = Field(..., description="Harvest Batch UUID")
    movement_type: str = Field(..., description="INTAKE, TRANSFER, DISPATCH, DISCARD")
    movement_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    source_location: str = Field(..., min_length=1, max_length=150, description="From Location")
    destination_location: str = Field(..., min_length=1, max_length=150, description="To Location")
    quantity: float = Field(..., gt=0, description="Quantity moved")
    unit: Optional[str] = Field(default="Quintals", description="Unit of measurement")
    vehicle_transport_id: Optional[str] = Field(None, description="Vehicle plate or tractor ID")
    transporter_contact: Optional[str] = Field(None, description="Transporter or driver contact")
    notes: Optional[str] = None


class MovementResponse(BaseModel):
    id: str
    batch_id: str
    lot_code: Optional[str] = None
    crop_name: Optional[str] = None
    movement_type: str
    movement_date: str
    source_location: str
    destination_location: str
    quantity: float
    unit: str
    vehicle_transport_id: Optional[str] = None
    transporter_contact: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None


# --------------------------------------------------------------------------
# Post-Harvest Loss Schemas
# --------------------------------------------------------------------------
class LossCreate(BaseModel):
    batch_id: str = Field(..., description="Harvest Batch UUID")
    loss_stage: str = Field(..., description="HARVESTING, CLEANING_SORTING, STORAGE, TRANSIT")
    loss_quantity: float = Field(..., gt=0, description="Quantity lost")
    unit: Optional[str] = Field(default="Quintals", description="Unit of measurement")
    loss_reason: str = Field(..., min_length=2, max_length=150, description="Reason for loss e.g. Mechanical damage, Rot, Pests")
    recorded_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    preventive_measure: Optional[str] = None


class LossResponse(BaseModel):
    id: str
    batch_id: str
    lot_code: Optional[str] = None
    crop_name: Optional[str] = None
    loss_stage: str
    loss_quantity: float
    unit: str
    loss_reason: str
    recorded_date: str
    preventive_measure: Optional[str] = None
    loss_pct_of_batch: Optional[float] = 0.0
    created_at: Optional[str] = None


# --------------------------------------------------------------------------
# Dashboard & Reports Schemas
# --------------------------------------------------------------------------
class CropHarvestSummaryItem(BaseModel):
    crop_name: str
    batches_count: int
    total_harvested: float
    total_stored: float
    total_lost: float
    loss_pct: float
    unit: str


class HarvestDashboardSummary(BaseModel):
    total_harvested_quintals: float
    total_expected_quintals: float
    yield_achievement_pct: float
    total_stored_quintals: float
    total_dispatched_quintals: float
    total_lost_quintals: float
    overall_loss_percentage: float
    total_active_batches: int
    total_storage_facilities: int
    grade_distribution: Dict[str, float]
    crop_harvest_summary: List[CropHarvestSummaryItem]


class HarvestReportResponse(BaseModel):
    generated_at: str
    total_batches: int
    total_harvested_quintals: float
    total_stored_quintals: float
    total_lost_quintals: float
    overall_loss_percentage: float
    crop_breakdown: List[CropHarvestSummaryItem]
    loss_by_stage: Dict[str, float]
    grade_breakdown: Dict[str, float]
