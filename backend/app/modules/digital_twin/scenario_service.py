import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Any, Tuple, Union
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.database.models.user import User
from app.database.models.farm import Farm, FarmField
from app.database.models.scenario import WhatIfScenario
from app.database.models.finance import Expense as ExpenseModel
from app.modules.digital_twin.scenario_schemas import (
    WhatIfScenarioCreate,
    WhatIfScenarioUpdate,
    WhatIfScenarioResponse,
    FarmBaselineResponse,
    CostBreakdownSchema,
    ScenarioComparisonResponse,
    ScenarioSimulationRequest,
    ScenarioSimulationResponse,
    ScenarioGrowthComparisonResponse,
)
from app.modules.digital_twin.growth_service import (
    CROP_AGRONOMIC_MODELS,
    GrowthPredictionService,
    get_crop_model,
)

# Safely import Member 3's calculation engine and benchmarks
try:
    from app.api.v1.routes.profitability import compute_metrics, CROP_BENCHMARKS
    from app.schemas.profitability import (
        CropCostBreakdown as M3CropCostBreakdown,
        SimulationCalculationInput as M3SimulationCalculationInput,
    )
    M3_PROFITABILITY_AVAILABLE = True
except ImportError:
    M3_PROFITABILITY_AVAILABLE = False
    CROP_BENCHMARKS = []

def _get_pending_ml_predictions() -> Dict[str, Any]:
    """
    Returns explicit, transparent indicators that Member 2's ML models
    are pending integration. Never fabricate predictions or hardcode numbers.
    """
    return {
        "crop_yield_prediction": {
            "status": "pending",
            "value": None,
            "unit": "quintals/acre",
            "message": "Yield prediction unavailable — Member 2 model integration pending.",
            "dependency": "Member 2 (Crop Intelligence)",
        },
        "water_requirement_prediction": {
            "status": "pending",
            "value": None,
            "unit": "mm / season",
            "message": "Water requirement prediction unavailable — Member 2 model integration pending.",
            "dependency": "Member 2 (Crop Intelligence)",
        },
        "crop_risk_assessment": {
            "status": "pending",
            "value": None,
            "risk_level": None,
            "message": "Crop risk assessment unavailable — Member 2 model integration pending.",
            "dependency": "Member 2 (Crop Intelligence)",
        },
        "crop_recommendation": {
            "status": "pending",
            "value": None,
            "message": "Crop recommendation unavailable — Member 2 model integration pending.",
            "dependency": "Member 2 (Crop Intelligence)",
        },
    }

def _calculate_scenario_economics(
    crop_name: str,
    area_acres: float,
    costs: CostBreakdownSchema,
    is_cost_per_acre: bool,
    expected_yield_per_acre: Optional[float],
    expected_selling_price_per_qtl: Optional[float],
) -> Optional[Dict[str, Any]]:
    """
    Reuses Member 3's exact `compute_metrics` calculation engine.
    Ensures unified accounting math across modules without duplication.
    """
    multiplier = area_acres if is_cost_per_acre else 1.0
    total_expenses = costs.total * multiplier
    cost_per_acre = total_expenses / area_acres if area_acres > 0 else 0.0

    # If yield and price are provided, run full economic analysis
    if expected_yield_per_acre is not None and expected_selling_price_per_qtl is not None and expected_selling_price_per_qtl > 0:
        if M3_PROFITABILITY_AVAILABLE:
            try:
                m3_costs = M3CropCostBreakdown(
                    seed_cost=costs.seed_cost,
                    fertilizer_cost=costs.fertilizer_cost,
                    pesticide_cost=costs.pesticide_cost,
                    labour_cost=costs.labour_cost,
                    irrigation_cost=costs.irrigation_cost,
                    machinery_cost=costs.machinery_cost,
                    other_cost=costs.other_cost,
                )
                m3_input = M3SimulationCalculationInput(
                    crop_name=crop_name,
                    area_acres=area_acres,
                    costs=m3_costs,
                    is_cost_per_acre=is_cost_per_acre,
                    expected_yield_per_acre=expected_yield_per_acre,
                    expected_selling_price_per_qtl=expected_selling_price_per_qtl,
                )
                m = compute_metrics(m3_input)
                return {
                    "total_expenses": m.total_expenses,
                    "cost_per_acre": m.cost_per_acre,
                    "total_yield_quintals": m.total_yield_quintals,
                    "expected_revenue": m.expected_revenue,
                    "revenue_per_acre": m.revenue_per_acre,
                    "net_profit": m.net_profit,
                    "is_profitable": m.is_profitable,
                    "profit_per_acre": m.profit_per_acre,
                    "roi_percentage": m.roi_percentage,
                    "breakeven_yield_per_acre": m.breakeven_yield_per_acre,
                    "breakeven_price_per_qtl": m.breakeven_price_per_qtl,
                    "cost_percentages": m.cost_percentages,
                    "calculation_source": "Member 3 Profitability Engine (compute_metrics)",
                }
            except Exception:
                pass

        # Fallback local calculation matching Member 3's exact formulas
        total_yield = expected_yield_per_acre * area_acres
        revenue = total_yield * expected_selling_price_per_qtl
        net_profit = revenue - total_expenses
        roi = (net_profit / total_expenses * 100.0) if total_expenses > 0 else 0.0
        be_yield = (cost_per_acre / expected_selling_price_per_qtl) if expected_selling_price_per_qtl > 0 else 0.0
        be_price = (total_expenses / total_yield) if total_yield > 0 else 0.0

        return {
            "total_expenses": round(total_expenses, 2),
            "cost_per_acre": round(cost_per_acre, 2),
            "total_yield_quintals": round(total_yield, 2),
            "expected_revenue": round(revenue, 2),
            "revenue_per_acre": round(revenue / area_acres, 2) if area_acres > 0 else 0.0,
            "net_profit": round(net_profit, 2),
            "is_profitable": net_profit > 0,
            "profit_per_acre": round(net_profit / area_acres, 2) if area_acres > 0 else 0.0,
            "roi_percentage": round(roi, 2),
            "breakeven_yield_per_acre": round(be_yield, 2),
            "breakeven_price_per_qtl": round(be_price, 2),
            "calculation_source": "Accounting Arithmetic Heuristic",
        }

    return {
        "total_expenses": round(total_expenses, 2),
        "cost_per_acre": round(cost_per_acre, 2),
        "total_yield_quintals": None,
        "expected_revenue": None,
        "net_profit": None,
        "roi_percentage": None,
        "status": "Requires expected yield and price to project net margins",
    }

def _calculate_agronomic_timeline(
    crop_name: str,
    planting_date: Optional[datetime],
) -> Dict[str, Any]:
    """
    Reuses Member 1's scientific agronomic knowledge base (ICAR/FAO GDD parameters).
    """
    model = CROP_AGRONOMIC_MODELS.get(crop_name)
    if not model:
        # Check case-insensitive match
        for k, v in CROP_AGRONOMIC_MODELS.items():
            if k.lower() == crop_name.lower():
                model = v
                break

    if not model:
        return {
            "crop_name": crop_name,
            "has_agronomic_model": False,
            "typical_duration_days": 110,
            "total_gdd_maturity": 1600.0,
            "estimated_harvest_date": (planting_date + timedelta(days=110)).isoformat() if planting_date else None,
            "stages_count": 0,
            "reference": "General Indian Agronomic Baseline",
        }

    duration = model.get("typical_duration_days", 110)
    gdd_target = model.get("total_gdd_maturity", 1500.0)
    stages = model.get("stages", [])

    est_harvest = None
    if planting_date:
        est_harvest = (planting_date + timedelta(days=duration)).isoformat()

    return {
        "crop_name": crop_name,
        "scientific_name": model.get("scientific_name", ""),
        "has_agronomic_model": True,
        "t_base": model.get("t_base", 10.0),
        "t_upper": model.get("t_upper", 30.0),
        "typical_duration_days": duration,
        "total_gdd_maturity": gdd_target,
        "estimated_harvest_date": est_harvest,
        "stages": [
            {
                "name": s["name"],
                "visual_stage": s["visual_stage"],
                "gdd_min": s["gdd_min"],
                "gdd_max": s["gdd_max"],
            }
            for s in stages
        ],
        "reference": "ICAR / State Agricultural Universities Phenology Baselines (Scientific Algorithm)",
    }

class ScenarioService:
    @staticmethod
    def _extract_farm_coordinates(farm: Optional[Farm]) -> Tuple[Optional[float], Optional[float]]:
        """Safely extracts latitude and longitude from farm boundary_geojson properties or geometry."""
        if not farm or not farm.boundary_geojson or not isinstance(farm.boundary_geojson, dict):
            return None, None
        props = farm.boundary_geojson.get("properties") or {}
        lat = props.get("latitude")
        lon = props.get("longitude")
        if lat is None or lon is None:
            geom = farm.boundary_geojson.get("geometry") or {}
            coords = geom.get("coordinates")
            if isinstance(coords, (list, tuple)) and len(coords) >= 2:
                lon, lat = coords[0], coords[1]
        try:
            return (float(lat) if lat is not None else None, float(lon) if lon is not None else None)
        except (ValueError, TypeError):
            return None, None

    @staticmethod
    def _verify_farm_ownership(db: Session, user: User, farm_id: uuid.UUID) -> Farm:
        farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == user.id).first()
        if not farm:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Farm not found or you do not have permission to access it."
            )
        return farm

    @staticmethod
    def _verify_scenario_ownership(db: Session, user: User, scenario_id: uuid.UUID) -> WhatIfScenario:
        scenario = db.query(WhatIfScenario).filter(
            WhatIfScenario.id == scenario_id,
            WhatIfScenario.user_id == user.id
        ).first()
        if not scenario:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Scenario not found or access denied."
            )
        return scenario

    @staticmethod
    def _verify_plot_ownership(db: Session, farm: Farm, plot_id: Optional[uuid.UUID]) -> Optional[FarmField]:
        if not plot_id:
            return None
        plot = db.query(FarmField).filter(FarmField.id == plot_id, FarmField.farm_id == farm.id).first()
        if not plot:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Field plot {plot_id} not found on this farm."
            )
        return plot

    @classmethod
    def get_farm_baseline(
        cls, db: Session, user: User, farm_id: uuid.UUID, plot_id: Optional[uuid.UUID] = None
    ) -> FarmBaselineResponse:
        farm = cls._verify_farm_ownership(db, user, farm_id)
        plot = cls._verify_plot_ownership(db, farm, plot_id)

        # 1. Fetch real recorded expenses strictly for this farm
        farm_expenses = []
        try:
            farm_expenses = db.query(ExpenseModel).filter(ExpenseModel.farm_id == farm.id).all()
        except Exception:
            db.rollback()
            farm_expenses = []
        tot_farm_expense = sum(float(e.amount) for e in farm_expenses)

        # Category breakdown of actual expenses
        cat_map: Dict[str, float] = {}
        for e in farm_expenses:
            cat_map[e.category] = cat_map.get(e.category, 0.0) + float(e.amount)

        # Plot allocation: Proportional by acreage if plot selected
        allocated_expense = tot_farm_expense
        allocation_note = "Actual farm-level recorded expenses."
        if plot and float(farm.total_acres) > 0:
            ratio = float(plot.area_acres) / float(farm.total_acres)
            allocated_expense = tot_farm_expense * ratio
            allocation_note = (
                f"Proportionally estimated: ({plot.area_acres} ac / {farm.total_acres} ac) "
                f"× ₹{tot_farm_expense:,.2f} total farm expenses."
            )

        financial_baseline = {
            "has_recorded_expenses": len(farm_expenses) > 0,
            "total_farm_expenses": round(tot_farm_expense, 2),
            "allocated_expenses": round(allocated_expense, 2),
            "expense_count": len(farm_expenses),
            "categories": cat_map,
            "allocation_method": allocation_note,
            "source": "Member 3 Expense Ledger (PostgreSQL)",
        }

        # 2. Agronomic baseline from Member 1's models
        crop_type = getattr(plot, "crop_type", None) or "Maize" if plot else "Maize"
        planting_date = getattr(plot, "planting_date", None) if plot else None
        agronomic_timeline = _calculate_agronomic_timeline(crop_type, planting_date)

        farm_lat, farm_lon = cls._extract_farm_coordinates(farm)

        return FarmBaselineResponse(
            farm_id=farm.id,
            farm_name=farm.name,
            location_name=farm.location_name,
            state=getattr(farm, "state", None),
            district=getattr(farm, "district", None),
            total_acres=float(farm.total_acres),
            plot_id=plot.id if plot else None,
            plot_name=plot.name if plot else None,
            plot_area_acres=float(plot.area_acres) if plot else None,
            current_crop=crop_type,
            crop_variety=getattr(plot, "crop_variety", None) if plot else None,
            soil_type=getattr(plot, "soil_type", None) if plot else None,
            irrigation_type=getattr(plot, "irrigation_type", "Drip Irrigation") if plot else "Drip Irrigation",
            planting_date=planting_date,
            latitude=farm_lat,
            longitude=farm_lon,
            financial_baseline=financial_baseline,
            agronomic_baseline=agronomic_timeline,
            weather_summary={
                "location": farm.location_name,
                "data_source": "Open-Meteo High-Resolution (Reanalysis)",
            },
            ml_predictions=_get_pending_ml_predictions(),
        )

    @classmethod
    def create_scenario(
        cls, db: Session, user: User, payload: WhatIfScenarioCreate
    ) -> WhatIfScenarioResponse:
        farm = cls._verify_farm_ownership(db, user, payload.farm_id)
        plot = cls._verify_plot_ownership(db, farm, payload.plot_id)

        # Capture snapshot of current baseline
        baseline_snapshot = {
            "farm_name": farm.name,
            "plot_name": plot.name if plot else None,
            "baseline_crop": getattr(plot, "crop_type", "Maize") if plot else "Maize",
            "baseline_area": float(plot.area_acres) if plot else float(farm.total_acres),
            "baseline_planting_date": getattr(plot, "planting_date", None).isoformat() if (plot and plot.planting_date) else None,
            "baseline_irrigation": getattr(plot, "irrigation_type", "Drip Irrigation") if plot else "Drip Irrigation",
            "captured_at": datetime.now(timezone.utc).isoformat(),
        }

        scenario = WhatIfScenario(
            id=uuid.uuid4(),
            user_id=user.id,
            farm_id=farm.id,
            plot_id=plot.id if plot else None,
            name=payload.name,
            description=payload.description,
            crop_type=payload.crop_type,
            crop_variety=payload.crop_variety,
            area_acres=payload.area_acres,
            planting_date=payload.planting_date,
            irrigation_type=payload.irrigation_type,
            soil_type=payload.soil_type,
            is_cost_per_acre=payload.is_cost_per_acre,
            seed_cost=payload.costs.seed_cost,
            fertilizer_cost=payload.costs.fertilizer_cost,
            pesticide_cost=payload.costs.pesticide_cost,
            labour_cost=payload.costs.labour_cost,
            irrigation_cost=payload.costs.irrigation_cost,
            machinery_cost=payload.costs.machinery_cost,
            other_cost=payload.costs.other_cost,
            expected_yield_per_acre=payload.expected_yield_per_acre,
            expected_selling_price_per_qtl=payload.expected_selling_price_per_qtl,
            baseline_snapshot=baseline_snapshot,
            parameters=payload.parameters,
        )

        db.add(scenario)
        db.commit()
        db.refresh(scenario)

        return cls._to_response(scenario)

    @classmethod
    def get_scenarios(
        cls, db: Session, user: User, farm_id: Optional[uuid.UUID] = None
    ) -> List[WhatIfScenarioResponse]:
        query = db.query(WhatIfScenario).filter(WhatIfScenario.user_id == user.id)
        if farm_id:
            query = query.filter(WhatIfScenario.farm_id == farm_id)
        records = query.order_by(WhatIfScenario.created_at.desc()).all()
        return [cls._to_response(s) for s in records]

    @classmethod
    def get_scenario_by_id(
        cls, db: Session, user: User, scenario_id: uuid.UUID
    ) -> WhatIfScenarioResponse:
        scenario = db.query(WhatIfScenario).filter(
            WhatIfScenario.id == scenario_id,
            WhatIfScenario.user_id == user.id
        ).first()
        if not scenario:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Scenario not found or access denied."
            )
        return cls._to_response(scenario)

    @classmethod
    def update_scenario(
        cls, db: Session, user: User, scenario_id: uuid.UUID, payload: WhatIfScenarioUpdate
    ) -> WhatIfScenarioResponse:
        scenario = db.query(WhatIfScenario).filter(
            WhatIfScenario.id == scenario_id,
            WhatIfScenario.user_id == user.id
        ).first()
        if not scenario:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Scenario not found or access denied."
            )

        if payload.name is not None:
            scenario.name = payload.name
        if payload.description is not None:
            scenario.description = payload.description
        if payload.crop_type is not None:
            scenario.crop_type = payload.crop_type
        if payload.crop_variety is not None:
            scenario.crop_variety = payload.crop_variety
        if payload.area_acres is not None:
            scenario.area_acres = payload.area_acres
        if payload.planting_date is not None:
            scenario.planting_date = payload.planting_date
        if payload.irrigation_type is not None:
            scenario.irrigation_type = payload.irrigation_type
        if payload.soil_type is not None:
            scenario.soil_type = payload.soil_type
        if payload.is_cost_per_acre is not None:
            scenario.is_cost_per_acre = payload.is_cost_per_acre
        if payload.costs is not None:
            scenario.seed_cost = payload.costs.seed_cost
            scenario.fertilizer_cost = payload.costs.fertilizer_cost
            scenario.pesticide_cost = payload.costs.pesticide_cost
            scenario.labour_cost = payload.costs.labour_cost
            scenario.irrigation_cost = payload.costs.irrigation_cost
            scenario.machinery_cost = payload.costs.machinery_cost
            scenario.other_cost = payload.costs.other_cost
        if payload.expected_yield_per_acre is not None:
            scenario.expected_yield_per_acre = payload.expected_yield_per_acre
        if payload.expected_selling_price_per_qtl is not None:
            scenario.expected_selling_price_per_qtl = payload.expected_selling_price_per_qtl
        if payload.parameters is not None:
            scenario.parameters = payload.parameters

        db.commit()
        db.refresh(scenario)

        # Verified: Never modifies the actual Farm or FarmField!
        return cls._to_response(scenario)

    @classmethod
    def delete_scenario(
        cls, db: Session, user: User, scenario_id: uuid.UUID
    ) -> Dict[str, str]:
        scenario = db.query(WhatIfScenario).filter(
            WhatIfScenario.id == scenario_id,
            WhatIfScenario.user_id == user.id
        ).first()
        if not scenario:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Scenario not found or access denied."
            )
        db.delete(scenario)
        db.commit()
        return {"message": "Scenario deleted successfully."}

    @classmethod
    def duplicate_scenario(
        cls, db: Session, user: User, scenario_id: uuid.UUID
    ) -> WhatIfScenarioResponse:
        original = db.query(WhatIfScenario).filter(
            WhatIfScenario.id == scenario_id,
            WhatIfScenario.user_id == user.id
        ).first()
        if not original:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Original scenario not found or access denied."
            )

        new_scenario = WhatIfScenario(
            id=uuid.uuid4(),
            user_id=user.id,
            farm_id=original.farm_id,
            plot_id=original.plot_id,
            name=f"{original.name} (Copy)",
            description=original.description,
            crop_type=original.crop_type,
            crop_variety=original.crop_variety,
            area_acres=original.area_acres,
            planting_date=original.planting_date,
            irrigation_type=original.irrigation_type,
            soil_type=original.soil_type,
            is_cost_per_acre=original.is_cost_per_acre,
            seed_cost=original.seed_cost,
            fertilizer_cost=original.fertilizer_cost,
            pesticide_cost=original.pesticide_cost,
            labour_cost=original.labour_cost,
            irrigation_cost=original.irrigation_cost,
            machinery_cost=original.machinery_cost,
            other_cost=original.other_cost,
            expected_yield_per_acre=original.expected_yield_per_acre,
            expected_selling_price_per_qtl=original.expected_selling_price_per_qtl,
            baseline_snapshot=original.baseline_snapshot,
            parameters=original.parameters,
        )

        db.add(new_scenario)
        db.commit()
        db.refresh(new_scenario)
        return cls._to_response(new_scenario)

    @classmethod
    def compare_scenarios(
        cls,
        db: Session,
        user: User,
        farm_id: uuid.UUID,
        plot_id: Optional[uuid.UUID],
        scenario_ids: List[uuid.UUID],
    ) -> ScenarioComparisonResponse:
        baseline = cls.get_farm_baseline(db, user, farm_id, plot_id)

        # Retrieve scenarios strictly for this user and farm
        scenarios_db = (
            db.query(WhatIfScenario)
            .filter(
                WhatIfScenario.user_id == user.id,
                WhatIfScenario.farm_id == farm_id,
                WhatIfScenario.id.in_(scenario_ids),
            )
            .all()
        )

        scenarios_responses = [cls._to_response(s) for s in scenarios_db]

        # Calculate exact differences against baseline
        baseline_area = baseline.plot_area_acres or baseline.total_acres
        baseline_cost = baseline.financial_baseline.get("allocated_expenses", 0.0)
        baseline_duration = baseline.agronomic_baseline.get("typical_duration_days", 110)
        baseline_gdd = baseline.agronomic_baseline.get("total_gdd_maturity", 1500.0)

        differences = []
        for s in scenarios_responses:
            s_cost = s.calculated_metrics.get("total_expenses", 0.0) if s.calculated_metrics else 0.0
            s_duration = s.agronomic_timeline.get("typical_duration_days", 110) if s.agronomic_timeline else 110
            s_gdd = s.agronomic_timeline.get("total_gdd_maturity", 1500.0) if s.agronomic_timeline else 1500.0

            delta_area = round(s.area_acres - baseline_area, 2)
            delta_cost = round(s_cost - baseline_cost, 2)
            delta_duration = int(s_duration - baseline_duration)
            delta_gdd = round(s_gdd - baseline_gdd, 1)

            differences.append({
                "scenario_id": str(s.id),
                "scenario_name": s.name,
                "crop_type": s.crop_type,
                "delta_area_acres": delta_area,
                "delta_total_expenses_inr": delta_cost,
                "delta_duration_days": delta_duration,
                "delta_gdd_maturity": delta_gdd,
                "is_cost_higher": delta_cost > 0,
                "is_duration_longer": delta_duration > 0,
            })

        # Economic ranking among scenarios with net profit calculations
        profitable_scenarios = [
            s for s in scenarios_responses
            if s.calculated_metrics and s.calculated_metrics.get("net_profit") is not None
        ]

        economic_summary = None
        if profitable_scenarios:
            ranked_by_profit = sorted(
                profitable_scenarios,
                key=lambda x: x.calculated_metrics["net_profit"],
                reverse=True
            )
            best_profit = ranked_by_profit[0]
            economic_summary = {
                "highest_profit_scenario": best_profit.name,
                "highest_profit_crop": best_profit.crop_type,
                "highest_net_profit": best_profit.calculated_metrics["net_profit"],
                "profit_per_acre": best_profit.calculated_metrics.get("profit_per_acre"),
                "roi_percentage": best_profit.calculated_metrics.get("roi_percentage"),
            }

        return ScenarioComparisonResponse(
            baseline=baseline,
            scenarios=scenarios_responses,
            differences=differences,
            economic_summary=economic_summary,
            transparency_notes={
                "baseline_data": "Actual stored farm & plot records from PostgreSQL.",
                "financial_data": "Historical farm expenses aggregated from Member 3 ledger (proportional estimate).",
                "phenology_growth": "Scientific thermal units (GDD) from ICAR/FAO models. Not an ML prediction.",
                "ml_status": "Member 2 ML models (Yield, Water, Risk) are pending. Explicitly marked.",
            },
        )

    @classmethod
    def _to_response(cls, s: WhatIfScenario) -> WhatIfScenarioResponse:
        costs = CostBreakdownSchema(
            seed_cost=float(s.seed_cost or 0.0),
            fertilizer_cost=float(s.fertilizer_cost or 0.0),
            pesticide_cost=float(s.pesticide_cost or 0.0),
            labour_cost=float(s.labour_cost or 0.0),
            irrigation_cost=float(s.irrigation_cost or 0.0),
            machinery_cost=float(s.machinery_cost or 0.0),
            other_cost=float(s.other_cost or 0.0),
        )

        economics = _calculate_scenario_economics(
            crop_name=s.crop_type,
            area_acres=float(s.area_acres),
            costs=costs,
            is_cost_per_acre=s.is_cost_per_acre,
            expected_yield_per_acre=float(s.expected_yield_per_acre) if s.expected_yield_per_acre is not None else None,
            expected_selling_price_per_qtl=float(s.expected_selling_price_per_qtl) if s.expected_selling_price_per_qtl is not None else None,
        )

        timeline = _calculate_agronomic_timeline(
            crop_name=s.crop_type,
            planting_date=s.planting_date,
        )

        return WhatIfScenarioResponse(
            id=s.id,
            user_id=s.user_id,
            farm_id=s.farm_id,
            plot_id=s.plot_id,
            name=s.name,
            description=s.description,
            crop_type=s.crop_type,
            crop_variety=s.crop_variety,
            area_acres=float(s.area_acres),
            planting_date=s.planting_date,
            irrigation_type=s.irrigation_type,
            soil_type=s.soil_type,
            is_cost_per_acre=s.is_cost_per_acre,
            costs=costs,
            expected_yield_per_acre=float(s.expected_yield_per_acre) if s.expected_yield_per_acre is not None else None,
            expected_selling_price_per_qtl=float(s.expected_selling_price_per_qtl) if s.expected_selling_price_per_qtl is not None else None,
            baseline_snapshot=s.baseline_snapshot,
            parameters=s.parameters,
            calculated_metrics=economics,
            agronomic_timeline=timeline,
            ml_predictions=_get_pending_ml_predictions(),
            created_at=s.created_at,
            updated_at=s.updated_at,
        )

    @classmethod
    def simulate_saved_scenario(
        cls, db: Session, user: User, scenario_id: uuid.UUID
    ) -> Dict[str, Any]:
        """
        Runs full agricultural growth simulation for a saved scenario.
        Enforces user ownership, acquires farm GPS coordinates, and computes
        crop development across historical, forecast, and climatological horizons.
        """
        scenario = cls._verify_scenario_ownership(db, user, scenario_id)
        farm = db.query(Farm).filter(Farm.id == scenario.farm_id).first()
        lat, lon = cls._extract_farm_coordinates(farm)

        soil = scenario.soil_type
        if scenario.plot_id and not soil:
            plot = db.query(FarmField).filter(FarmField.id == scenario.plot_id).first()
            if plot and plot.soil_type:
                soil = plot.soil_type

        return GrowthPredictionService.simulate_crop_growth(
            crop_type=scenario.crop_type,
            crop_variety=scenario.crop_variety,
            planting_date=scenario.planting_date,
            latitude=lat,
            longitude=lon,
            irrigation_type=scenario.irrigation_type,
            soil_type=soil,
            area_acres=float(scenario.area_acres),
            scenario_id=str(scenario.id),
            scenario_name=scenario.name,
            farm_id=str(scenario.farm_id),
            plot_id=str(scenario.plot_id) if scenario.plot_id else None,
        )

    @classmethod
    def simulate_adhoc_scenario(
        cls, db: Session, user: User, payload: ScenarioSimulationRequest
    ) -> Dict[str, Any]:
        """
        Runs agricultural growth simulation for an unsaved/ad-hoc hypothetical scenario.
        Validates farm ownership to secure GPS microclimate data.
        Never mutates the database.
        """
        farm = cls._verify_farm_ownership(db, user, payload.farm_id)
        lat, lon = cls._extract_farm_coordinates(farm)

        soil = payload.soil_type
        if payload.plot_id and not soil:
            plot = db.query(FarmField).filter(FarmField.id == payload.plot_id, FarmField.farm_id == farm.id).first()
            if plot and plot.soil_type:
                soil = plot.soil_type

        return GrowthPredictionService.simulate_crop_growth(
            crop_type=payload.crop_type,
            crop_variety=payload.crop_variety,
            planting_date=payload.planting_date,
            latitude=lat,
            longitude=lon,
            irrigation_type=payload.irrigation_type,
            soil_type=soil,
            area_acres=payload.area_acres,
            scenario_id=str(payload.scenario_id) if payload.scenario_id else None,
            scenario_name=f"Hypothetical Simulation: {payload.crop_type}",
            farm_id=str(farm.id),
            plot_id=str(payload.plot_id) if payload.plot_id else None,
        )

    @classmethod
    def compare_scenario_growth(
        cls,
        db: Session,
        user: User,
        farm_id: uuid.UUID,
        scenario_ids: List[uuid.UUID],
        plot_id: Optional[uuid.UUID] = None,
    ) -> Dict[str, Any]:
        """
        Compares agricultural phenology and harvest windows between baseline and multiple scenarios.
        """
        farm = cls._verify_farm_ownership(db, user, farm_id)
        lat, lon = cls._extract_farm_coordinates(farm)

        # 1. Baseline Farm/Plot conditions
        baseline_crop = "Maize"
        baseline_variety = None
        baseline_planting_date = None
        baseline_irrigation = "Drip Irrigation"
        baseline_soil = "Medium Black Clay Loam"

        if plot_id:
            plot = db.query(FarmField).filter(FarmField.id == plot_id, FarmField.farm_id == farm.id).first()
            if plot:
                baseline_crop = plot.crop_type or baseline_crop
                baseline_variety = plot.crop_variety
                baseline_planting_date = plot.planting_date
                baseline_irrigation = plot.irrigation_type or baseline_irrigation
                baseline_soil = plot.soil_type or baseline_soil

        baseline_sim = GrowthPredictionService.simulate_crop_growth(
            crop_type=baseline_crop,
            crop_variety=baseline_variety,
            planting_date=baseline_planting_date,
            latitude=lat,
            longitude=lon,
            irrigation_type=baseline_irrigation,
            soil_type=baseline_soil,
            farm_id=str(farm.id),
            plot_id=str(plot_id) if plot_id else None,
        )

        # 2. Simulate each scenario
        scenarios_sims: List[Dict[str, Any]] = []
        for s_id in scenario_ids:
            scen = cls._verify_scenario_ownership(db, user, s_id)
            s_sim = GrowthPredictionService.simulate_crop_growth(
                crop_type=scen.crop_type,
                crop_variety=scen.crop_variety,
                planting_date=scen.planting_date,
                latitude=lat,
                longitude=lon,
                irrigation_type=scen.irrigation_type,
                soil_type=scen.soil_type,
                area_acres=float(scen.area_acres),
                scenario_id=str(scen.id),
                scenario_name=scen.name,
                farm_id=str(farm.id),
                plot_id=str(scen.plot_id) if scen.plot_id else None,
            )
            scenarios_sims.append(s_sim)

        # 3. Construct comparison summaries
        timeline_comp = []
        for s in scenarios_sims:
            timeline_comp.append({
                "scenario_id": s["scenario_id"],
                "scenario_name": s["scenario_name"],
                "crop_type": s["crop_type"],
                "planting_date": s["planting_date"],
                "growth_status": s["growth_status"],
                "current_growth_stage": s["current_growth_stage"],
                "visual_3d_stage": s["visual_3d_stage"],
                "accumulated_gdd": s["thermal_parameters"]["accumulated_gdd"],
                "required_maturity_gdd": s["thermal_parameters"]["required_maturity_gdd"],
                "progress_pct": s["growth_progress_pct"],
                "days_after_planting": s["days_after_planting"],
                "days_until_planting": s["days_until_planting"],
                "daily_gdd_rate": s["thermal_parameters"]["daily_gdd_rate"],
            })

        harvest_comp = []
        base_dur = baseline_sim["harvest_window"]["total_crop_duration_days"]
        base_harvest_st = baseline_sim["harvest_window"]["start_date"]

        for s in scenarios_sims:
            s_dur = s["harvest_window"]["total_crop_duration_days"]
            s_harvest_st = s["harvest_window"]["start_date"]
            dur_diff = s_dur - base_dur
            harvest_comp.append({
                "scenario_id": s["scenario_id"],
                "scenario_name": s["scenario_name"],
                "crop_type": s["crop_type"],
                "harvest_start_date": s_harvest_st,
                "harvest_end_date": s["harvest_window"]["end_date"],
                "days_until_harvest": s["harvest_window"]["days_until_harvest"],
                "total_crop_duration_days": s_dur,
                "duration_delta_vs_baseline_days": dur_diff,
                "harvest_delta_summary": (
                    f"{abs(dur_diff)} days {'longer' if dur_diff > 0 else 'shorter'} lifecycle than baseline"
                    if dur_diff != 0 else "Identical duration to baseline"
                ),
            })

        return {
            "baseline_crop": baseline_crop,
            "baseline_stage": baseline_sim["current_growth_stage"],
            "baseline_harvest_start": base_harvest_st,
            "baseline_duration_days": base_dur,
            "scenario_simulations": scenarios_sims,
            "timeline_comparison": timeline_comp,
            "harvest_comparison": harvest_comp,
            "transparency_notes": {
                "phenology_method": "Scientifically calibrated Growing Degree Days (GDD) with Open-Meteo multi-tiered telemetry.",
                "ml_status": "Member 2 ML models (yield, water requirement, risk) pending integration — not simulated.",
                "data_integrity": "Hypothetical simulations are non-destructive and do not alter stored farm or plot data.",
            },
        }

