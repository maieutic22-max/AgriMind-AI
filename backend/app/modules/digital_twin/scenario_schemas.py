import uuid
from datetime import datetime
from typing import Dict, List, Optional, Any
from pydantic import BaseModel, ConfigDict, Field

class CostBreakdownSchema(BaseModel):
    seed_cost: float = Field(0.0, ge=0, description="Cost of seeds & planting material in ₹")
    fertilizer_cost: float = Field(0.0, ge=0, description="Cost of fertilizers in ₹")
    pesticide_cost: float = Field(0.0, ge=0, description="Cost of crop protection agrochemicals in ₹")
    labour_cost: float = Field(0.0, ge=0, description="Cost of field operations & labour in ₹")
    irrigation_cost: float = Field(0.0, ge=0, description="Cost of electricity, canal water, or pump diesel in ₹")
    machinery_cost: float = Field(0.0, ge=0, description="Cost of tractor & equipment hire in ₹")
    other_cost: float = Field(0.0, ge=0, description="Packaging, transport and miscellaneous in ₹")

    @property
    def total(self) -> float:
        return (
            self.seed_cost
            + self.fertilizer_cost
            + self.pesticide_cost
            + self.labour_cost
            + self.irrigation_cost
            + self.machinery_cost
            + self.other_cost
        )

class WhatIfScenarioCreate(BaseModel):
    farm_id: uuid.UUID = Field(..., description="Target farm ID")
    plot_id: Optional[uuid.UUID] = Field(None, description="Optional target plot ID")
    name: str = Field(..., min_length=2, max_length=255, description="Scenario label (e.g. 'Shift to Soybean with Drip')")
    description: Optional[str] = Field(None, max_length=1000)

    # Agronomic Scenario Inputs
    crop_type: str = Field(..., min_length=2, max_length=100, description="Crop name (e.g. Maize, Soybean, Wheat)")
    crop_variety: Optional[str] = Field(None, max_length=100)
    area_acres: float = Field(..., gt=0, le=10000, description="Cultivated land area in acres")
    planting_date: Optional[datetime] = Field(None, description="Hypothetical sowing date")
    irrigation_type: Optional[str] = Field("Drip Irrigation", max_length=100)
    soil_type: Optional[str] = Field(None, max_length=100)

    # Financial Assumptions
    is_cost_per_acre: bool = Field(True, description="True if entered costs are per acre, False if total field")
    costs: CostBreakdownSchema = Field(default_factory=CostBreakdownSchema)
    expected_yield_per_acre: Optional[float] = Field(None, ge=0, description="Hypothetical yield in quintals/acre")
    expected_selling_price_per_qtl: Optional[float] = Field(None, ge=0, description="Hypothetical farmgate price in ₹/quintal")
    parameters: Optional[Dict[str, Any]] = None

class WhatIfScenarioUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=255)
    description: Optional[str] = None
    crop_type: Optional[str] = Field(None, min_length=2, max_length=100)
    crop_variety: Optional[str] = None
    area_acres: Optional[float] = Field(None, gt=0, le=10000)
    planting_date: Optional[datetime] = None
    irrigation_type: Optional[str] = None
    soil_type: Optional[str] = None
    is_cost_per_acre: Optional[bool] = None
    costs: Optional[CostBreakdownSchema] = None
    expected_yield_per_acre: Optional[float] = Field(None, ge=0)
    expected_selling_price_per_qtl: Optional[float] = Field(None, ge=0)
    parameters: Optional[Dict[str, Any]] = None

class WhatIfScenarioResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    farm_id: uuid.UUID
    plot_id: Optional[uuid.UUID] = None
    name: str
    description: Optional[str] = None
    crop_type: str
    crop_variety: Optional[str] = None
    area_acres: float
    planting_date: Optional[datetime] = None
    irrigation_type: Optional[str] = None
    soil_type: Optional[str] = None
    is_cost_per_acre: bool = True
    costs: CostBreakdownSchema
    expected_yield_per_acre: Optional[float] = None
    expected_selling_price_per_qtl: Optional[float] = None
    baseline_snapshot: Optional[Dict[str, Any]] = None
    parameters: Optional[Dict[str, Any]] = None

    # Dynamically calculated agronomic & economic indicators
    calculated_metrics: Optional[Dict[str, Any]] = None
    agronomic_timeline: Optional[Dict[str, Any]] = None
    ml_predictions: Dict[str, Any] = Field(default_factory=dict)

    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)

class FarmBaselineResponse(BaseModel):
    farm_id: uuid.UUID
    farm_name: str
    location_name: str
    state: Optional[str] = None
    district: Optional[str] = None
    total_acres: float
    plot_id: Optional[uuid.UUID] = None
    plot_name: Optional[str] = None
    plot_area_acres: Optional[float] = None
    current_crop: Optional[str] = None
    crop_variety: Optional[str] = None
    soil_type: Optional[str] = None
    irrigation_type: Optional[str] = None
    planting_date: Optional[datetime] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None

    # Financial & Phenology Baselines
    financial_baseline: Dict[str, Any]
    agronomic_baseline: Dict[str, Any]
    weather_summary: Optional[Dict[str, Any]] = None
    ml_predictions: Dict[str, Any]

class ScenarioComparisonRequest(BaseModel):
    farm_id: uuid.UUID
    plot_id: Optional[uuid.UUID] = None
    scenario_ids: List[uuid.UUID] = Field(..., min_length=1, max_length=5)

class ScenarioComparisonResponse(BaseModel):
    baseline: FarmBaselineResponse
    scenarios: List[WhatIfScenarioResponse]
    differences: List[Dict[str, Any]]
    economic_summary: Optional[Dict[str, Any]] = None
    transparency_notes: Dict[str, str]

class StageMilestoneResponse(BaseModel):
    stage_index: int
    stage_name: str
    visual_stage: str
    gdd_min: float
    gdd_max: float
    start_day: Optional[int] = None
    end_day: Optional[int] = None
    estimated_start_date: str
    estimated_end_date: str
    duration_days: int
    is_completed: bool
    is_current: bool
    timing_tier: str
    desc: str
    agronomic_focus: Optional[str] = None

class HarvestWindowResponse(BaseModel):
    start_date: str
    end_date: str
    days_until_harvest: int
    total_crop_duration_days: int
    harvest_readiness: str

class ScenarioSimulationRequest(BaseModel):
    farm_id: uuid.UUID = Field(..., description="Target farm ID to source GPS coordinates & microclimate")
    plot_id: Optional[uuid.UUID] = Field(None, description="Optional target plot ID")
    scenario_id: Optional[uuid.UUID] = Field(None, description="Optional existing scenario ID")
    crop_type: str = Field(..., min_length=2, max_length=100, description="Hypothetical crop name")
    crop_variety: Optional[str] = Field(None, max_length=100)
    planting_date: Optional[datetime] = Field(None, description="Hypothetical sowing date (past, today, or future)")
    area_acres: Optional[float] = Field(None, gt=0, le=10000)
    irrigation_type: Optional[str] = Field("Drip Irrigation", max_length=100)
    soil_type: Optional[str] = Field(None, max_length=100)

class ScenarioSimulationResponse(BaseModel):
    scenario_id: Optional[uuid.UUID] = None
    scenario_name: Optional[str] = None
    farm_id: Optional[uuid.UUID] = None
    plot_id: Optional[uuid.UUID] = None
    crop_type: str
    crop_variety: Optional[str] = None
    scientific_name: str
    planting_date: str
    has_real_planting_date: bool
    days_after_planting: int
    days_until_planting: int
    growth_status: str
    thermal_parameters: Dict[str, Any]
    growth_progress_pct: float
    current_growth_stage: str
    visual_3d_stage: str
    stage_description: str
    harvest_window: HarvestWindowResponse
    timeline_milestones: List[StageMilestoneResponse]
    weather_summary: Dict[str, Any]
    weather_coverage: Dict[str, Any]
    warnings: List[str]
    assumptions: List[str]
    data_sources: Dict[str, Any]
    ml_predictions: Dict[str, Any]
    three_d_preview_payload: Dict[str, Any]

class ScenarioGrowthComparisonRequest(BaseModel):
    farm_id: uuid.UUID
    plot_id: Optional[uuid.UUID] = None
    scenario_ids: List[uuid.UUID] = Field(..., min_length=1, max_length=5)

class ScenarioGrowthComparisonResponse(BaseModel):
    baseline_crop: str
    baseline_stage: str
    baseline_harvest_start: Optional[str] = None
    baseline_duration_days: Optional[int] = None
    scenario_simulations: List[ScenarioSimulationResponse]
    timeline_comparison: List[Dict[str, Any]]
    harvest_comparison: List[Dict[str, Any]]
    transparency_notes: Dict[str, str]

