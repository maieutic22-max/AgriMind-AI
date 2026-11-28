from fastapi import APIRouter
from app.api.v1.routes.health import router as health_router
from app.api.v1.routes.system import router as system_router
from app.api.v1.routes.auth import router as auth_router
from app.modules.digital_twin.router import router as digital_twin_router
from app.modules.digital_twin.scenario_routes import router as scenario_router
from app.api.v1.routes.finance import router as finance_router
from app.api.v1.routes.profitability import router as profitability_router
from app.api.v1.routes.market import router as market_router
from app.api.v1.routes.fpo import router as fpo_router
from app.api.v1.routes.assistant import router as assistant_router
from app.api.v1.routes.rag import router as rag_router
from app.api.v1.routes.equipment import router as equipment_router
from app.api.v1.routes.crops import router as crops_router
from app.api.v1.routes.yield_prediction import router as yield_router
from app.api.v1.routes.inventory import router as inventory_router
from app.api.v1.routes.schemes import router as schemes_router
from app.api.v1.routes.experts import router as experts_router
from app.api.v1.routes.labour import router as labour_router
from app.api.v1.routes.harvest import router as harvest_router
from app.api.v1.routes.forecast import router as forecast_router
from app.api.v1.routes.fertilizer import router as fertilizer_router

api_v1_router = APIRouter()

api_v1_router.include_router(health_router)
api_v1_router.include_router(system_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(digital_twin_router)
api_v1_router.include_router(scenario_router)
api_v1_router.include_router(crops_router)
api_v1_router.include_router(yield_router)
api_v1_router.include_router(fertilizer_router)
api_v1_router.include_router(finance_router)
api_v1_router.include_router(profitability_router)
api_v1_router.include_router(market_router)
api_v1_router.include_router(fpo_router)
api_v1_router.include_router(assistant_router)
api_v1_router.include_router(rag_router)
api_v1_router.include_router(equipment_router)
api_v1_router.include_router(inventory_router)
api_v1_router.include_router(schemes_router)
api_v1_router.include_router(experts_router)
api_v1_router.include_router(labour_router)
api_v1_router.include_router(harvest_router)
api_v1_router.include_router(forecast_router)
