import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.database.models.user import User
from app.core.dependencies import get_current_user
from app.modules.digital_twin.scenario_schemas import (
    WhatIfScenarioCreate,
    WhatIfScenarioUpdate,
    WhatIfScenarioResponse,
    FarmBaselineResponse,
    ScenarioComparisonRequest,
    ScenarioComparisonResponse,
    ScenarioSimulationRequest,
    ScenarioSimulationResponse,
    ScenarioGrowthComparisonRequest,
    ScenarioGrowthComparisonResponse,
)
from app.modules.digital_twin.scenario_service import ScenarioService

router = APIRouter(prefix="/scenarios", tags=["Farm What-If Simulator (Member 1)"])

@router.get("/baseline", response_model=FarmBaselineResponse, summary="Get Farm & Plot Actual Baseline")
def get_farm_baseline(
    farm_id: uuid.UUID = Query(..., description="ID of the farm to retrieve baseline for"),
    plot_id: Optional[uuid.UUID] = Query(None, description="Optional ID of the specific field plot"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Retrieves the actual recorded farm condition from PostgreSQL:
    - Current crop, variety, soil type, irrigation method, and planting date.
    - Proportional historical operating expenses from Member 3's financial ledger.
    - Scientific GDD phenological duration from Member 1's agronomic models.
    - Explicit 'Pending' status for Member 2's ML models.
    """
    return ScenarioService.get_farm_baseline(
        db=db, user=current_user, farm_id=farm_id, plot_id=plot_id
    )

@router.post("", response_model=WhatIfScenarioResponse, status_code=status.HTTP_201_CREATED, summary="Create What-If Scenario")
def create_scenario(
    payload: WhatIfScenarioCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Creates a hypothetical agricultural scenario.
    Does NOT modify the farmer's actual farm or plot records.
    """
    return ScenarioService.create_scenario(
        db=db, user=current_user, payload=payload
    )

@router.get("", response_model=List[WhatIfScenarioResponse], summary="List Farmer Scenarios")
def list_scenarios(
    farm_id: Optional[uuid.UUID] = Query(None, description="Filter by farm ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Lists all hypothetical scenarios owned by the authenticated farmer.
    Enforces strict tenant isolation.
    """
    return ScenarioService.get_scenarios(
        db=db, user=current_user, farm_id=farm_id
    )

@router.get("/{scenario_id}", response_model=WhatIfScenarioResponse, summary="Get Scenario by ID")
def get_scenario(
    scenario_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Retrieves a single scenario by ID. Validates user ownership.
    """
    return ScenarioService.get_scenario_by_id(
        db=db, user=current_user, scenario_id=scenario_id
    )

@router.put("/{scenario_id}", response_model=WhatIfScenarioResponse, summary="Update Scenario")
def update_scenario(
    scenario_id: uuid.UUID,
    payload: WhatIfScenarioUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Updates a hypothetical scenario's parameters.
    Guaranteed never to alter original farm or plot database records.
    """
    return ScenarioService.update_scenario(
        db=db, user=current_user, scenario_id=scenario_id, payload=payload
    )

@router.delete("/{scenario_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete Scenario")
def delete_scenario(
    scenario_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Deletes a hypothetical scenario.
    """
    ScenarioService.delete_scenario(
        db=db, user=current_user, scenario_id=scenario_id
    )
    return None

@router.post("/{scenario_id}/duplicate", response_model=WhatIfScenarioResponse, status_code=status.HTTP_201_CREATED, summary="Duplicate Scenario")
def duplicate_scenario(
    scenario_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Clones an existing scenario for fast A/B variation adjustments.
    """
    return ScenarioService.duplicate_scenario(
        db=db, user=current_user, scenario_id=scenario_id
    )

@router.post("/compare", response_model=ScenarioComparisonResponse, summary="Compare Scenarios vs Baseline")
def compare_scenarios(
    payload: ScenarioComparisonRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Performs side-by-side comparison between the actual farm baseline and
    1 to 5 hypothetical scenarios. Computes delta acreage, duration shifts,
    expense differences, and economic rankings.
    """
    return ScenarioService.compare_scenarios(
        db=db,
        user=current_user,
        farm_id=payload.farm_id,
        plot_id=payload.plot_id,
        scenario_ids=payload.scenario_ids,
    )

@router.post("/{scenario_id}/simulate", response_model=ScenarioSimulationResponse, summary="Simulate Saved Scenario Growth")
def simulate_saved_scenario(
    scenario_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Executes a data-driven agricultural simulation for a saved hypothetical scenario:
    - Calculates phenological growth using crop-specific GDD models.
    - Synthesizes historical weather (past), live observations (today),
      7-day forecast (near-term), and regional thermal climatology (projection).
    - Returns estimated harvest window and timeline milestones.
    - Verified non-destructive: real farm database records remain unchanged.
    """
    return ScenarioService.simulate_saved_scenario(
        db=db, user=current_user, scenario_id=scenario_id
    )

@router.post("/simulate", response_model=ScenarioSimulationResponse, summary="Simulate Ad-hoc Hypothetical Scenario")
def simulate_adhoc_scenario(
    payload: ScenarioSimulationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Simulates agricultural growth for an ad-hoc or unsaved scenario without persisting to database.
    Farmer can experiment with different planting dates, crop varieties, and irrigation options.
    """
    return ScenarioService.simulate_adhoc_scenario(
        db=db, user=current_user, payload=payload
    )

@router.post("/compare-growth", response_model=ScenarioGrowthComparisonResponse, summary="Compare Scenario Phenology Timelines")
def compare_scenario_growth(
    payload: ScenarioGrowthComparisonRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Compares phenological timelines, days to flowering/maturity, and harvest windows
    between the baseline farm conditions and up to 5 hypothetical scenarios.
    """
    return ScenarioService.compare_scenario_growth(
        db=db,
        user=current_user,
        farm_id=payload.farm_id,
        scenario_ids=payload.scenario_ids,
        plot_id=payload.plot_id,
    )

