from fastapi import APIRouter
from app.api.v1.routes.health import router as health_router
from app.api.v1.routes.system import router as system_router
from app.api.v1.routes.auth import router as auth_router
from app.api.v1.routes.finance import router as finance_router
from app.api.v1.routes.profitability import router as profitability_router
from app.api.v1.routes.market import router as market_router
from app.api.v1.routes.fpo import router as fpo_router
from app.api.v1.routes.labour import router as labour_router
from app.api.v1.routes.harvest import router as harvest_router
from app.api.v1.routes.inventory import router as inventory_router
from app.api.v1.routes.forecast import router as forecast_router

api_v1_router = APIRouter()

api_v1_router.include_router(health_router)
api_v1_router.include_router(system_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(finance_router)
api_v1_router.include_router(profitability_router)
api_v1_router.include_router(market_router)
api_v1_router.include_router(fpo_router)
api_v1_router.include_router(labour_router)
api_v1_router.include_router(harvest_router)
api_v1_router.include_router(inventory_router)
api_v1_router.include_router(forecast_router)
