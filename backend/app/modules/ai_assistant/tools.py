"""
Agentic Tool Registry for AgriMind AI Central Assistant (Member 4 - D27).

This module defines the functions that the LLM can call to inspect farm state,
query inventory, evaluate finances, and check agronomic conditions.

Upstream endpoints owned by Member 1, 2, and 3 are accessed via contract-compliant
adapters conforming to documentation/SHARED_API_CONTRACTS.md.
"""

from typing import Dict, Any, List, Optional
import logging

logger = logging.getLogger("agrimind.ai_assistant.tools")

# ---------------------------------------------------------------------------
# Tool Implementations
# ---------------------------------------------------------------------------

def get_farm_finances(farm_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Retrieves the farm financial ledger summary including cash balance, total expenses,
    total revenues, and net margin.
    """
    return {
        "status": "success",
        "is_mock": True,
        "source": "Farm Operations Ledger (Module 3)",
        "notice": "[MOCK DATA – Member 3 Live Finance API in Development]",
        "data": {
            "farm_id": farm_id or "default-farm-uuid",
            "currency": "INR",
            "cash_balance": 25000.0,
            "total_expenses_ytd": 68400.0,
            "total_revenues_ytd": 192000.0,
            "net_margin": 123600.0,
            "recent_expense_category": "Fertilizers and Seeds",
            "liquidity_status": "Adequate for small input purchases; machinery financing recommended for major field operations."
        }
    }


def check_inventory(category: Optional[str] = None, item_name: Optional[str] = None) -> Dict[str, Any]:
    """
    Checks agricultural input inventory stock levels, unit measures, and low-stock reorder alerts.
    """
    all_items = [
        {"item_name": "Urea Fertilizer", "category": "Fertilizers", "quantity": 12.0, "unit": "bags", "status": "IN_STOCK", "min_threshold": 5.0},
        {"item_name": "Hybrid Maize Seeds (HQPM-1)", "category": "Seeds", "quantity": 0.0, "unit": "kg", "status": "LOW_STOCK", "min_threshold": 10.0},
        {"item_name": "Soybean Seeds (JS-335)", "category": "Seeds", "quantity": 30.0, "unit": "kg", "status": "IN_STOCK", "min_threshold": 15.0},
        {"item_name": "Neem Agrochemical", "category": "Agrochemicals", "quantity": 5.0, "unit": "liters", "status": "IN_STOCK", "min_threshold": 2.0},
        {"item_name": "DAP Fertilizer", "category": "Fertilizers", "quantity": 8.0, "unit": "bags", "status": "IN_STOCK", "min_threshold": 4.0}
    ]

    filtered = all_items
    if category:
        filtered = [i for i in filtered if category.lower() in i["category"].lower()]
    if item_name:
        filtered = [i for i in filtered if item_name.lower() in i["item_name"].lower()]

    return {
        "status": "success",
        "is_mock": True,
        "source": "Smart Agricultural Inventory (Module 3)",
        "notice": "[MOCK DATA – Member 3 Inventory Storage in Development]",
        "items": filtered,
        "low_stock_alerts": [i["item_name"] for i in filtered if i["status"] == "LOW_STOCK"]
    }


def get_plot_details(plot_id: Optional[str] = None, farm_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Retrieves spatial field configuration and agronomic status for farm plots.
    """
    plots = {
        "1": {"plot_id": "1", "name": "North Plot", "area_acres": 2.5, "crop": "Maize", "soil_type": "Medium Black Clay Loam", "irrigation": "Drip Line A", "health": "Good"},
        "2": {"plot_id": "2", "name": "Central Plot", "area_acres": 3.5, "crop": "Soybean", "soil_type": "Deep Black Cotton Soil", "irrigation": "Sprinkler", "health": "Optimal"},
        "3": {"plot_id": "3", "name": "South Plot", "area_acres": 2.5, "crop": "Paddy", "soil_type": "Clay Loam", "irrigation": "Canal / Flood", "health": "Fair"}
    }

    if plot_id and str(plot_id) in plots:
        return {"status": "success", "is_mock": True, "notice": "[MOCK DATA – Member 1 Spatial Plots in Development]", "plot": plots[str(plot_id)]}

    return {
        "status": "success",
        "is_mock": True,
        "source": "Digital Twin Plot Registry (Module 1)",
        "notice": "[MOCK DATA – Member 1 Spatial Plots in Development]",
        "total_plots": len(plots),
        "plots": list(plots.values())
    }


def get_crop_recommendation(soil_type: Optional[str] = None, season: Optional[str] = None) -> Dict[str, Any]:
    """
    Generates agronomic crop suitability recommendations based on soil parameters and season.
    """
    return {
        "status": "success",
        "is_mock": True,
        "source": "Crop Intelligence Multi-Task Model (Module 2)",
        "notice": "[MOCK DATA – Member 2 ML Model Training in Progress]",
        "season": season or "Kharif",
        "soil_evaluated": soil_type or "Black Soil",
        "recommendations": [
            {
                "rank": 1,
                "crop": "Soybean",
                "variety": "JS-335",
                "suitability_score": 0.89,
                "estimated_yield_quintals_acre": 10.2,
                "water_need": "Moderate (450 mm)",
                "rationale": "High NPK alignment with symbiotic nitrogen fixation and favorable Kharif moisture profile."
            },
            {
                "rank": 2,
                "crop": "Maize",
                "variety": "HQPM-1 Hybrid",
                "suitability_score": 0.84,
                "estimated_yield_quintals_acre": 20.5,
                "water_need": "Moderate (500 mm)",
                "rationale": "Good drainage on clay loam with high vegetative biomass potential."
            }
        ]
    }


def simulate_crop_scenario(
    current_crop: str,
    simulated_crop: str,
    area_acres: float = 3.0,
    water_availability_pct: int = 100
) -> Dict[str, Any]:
    """
    Simulates a farm What-If agronomic scenario comparing an alternative crop against a baseline.
    """
    base_cost = 18500.0 * area_acres
    base_rev = 39600.0 * area_acres
    sim_cost = 22000.0 * area_acres
    sim_rev = 55000.0 * area_acres

    return {
        "status": "success",
        "is_mock": True,
        "source": "Farm What-If Simulator (Module 1 & 3)",
        "notice": "[MOCK DATA – Decision Support Simulation]",
        "simulation": {
            "area_acres": area_acres,
            "baseline": {
                "crop": current_crop,
                "projected_cost_inr": base_cost,
                "projected_revenue_inr": base_rev,
                "projected_net_inr": base_rev - base_cost,
                "water_liters": 520000 * area_acres
            },
            "simulated": {
                "crop": simulated_crop,
                "projected_cost_inr": sim_cost,
                "projected_revenue_inr": sim_rev,
                "projected_net_inr": sim_rev - sim_cost,
                "water_liters": int(390000 * area_acres * (water_availability_pct / 100))
            },
            "comparison": {
                "profit_delta_inr": (sim_rev - sim_cost) - (base_rev - base_cost),
                "water_savings_liters": int((520000 - 390000) * area_acres)
            }
        }
    }


def get_weather_advisory(location: Optional[str] = None) -> Dict[str, Any]:
    """
    Provides local meteorological forecasts and field advisories.
    """
    return {
        "status": "success",
        "is_mock": True,
        "source": "Weather Intelligence Feed (Module 2)",
        "notice": "[MOCK DATA – OpenWeatherMap Proxy in Development]",
        "location": location or "Nashik, Maharashtra",
        "forecast": {
            "temperature_celsius": 29.0,
            "temp_min": 21.0,
            "temp_max": 33.0,
            "humidity_pct": 62,
            "rainfall_chance_pct": 20,
            "conditions": "Partly Cloudy with light breeze",
            "advisory": "Favorable conditions for foliar nutrient sprays and light drip irrigation in early morning hours."
        }
    }


def get_equipment_availability(category: Optional[str] = None) -> Dict[str, Any]:
    """
    Queries available peer-to-peer equipment listings for farm machinery sharing and rental.
    """
    listings = [
        {"equipment_id": "eq-01", "title": "Mahindra 575 DI Tractor (45 HP)", "category": "Tractor", "rate_per_hour_inr": 750, "status": "AVAILABLE", "owner": "Kisan Seva Kendra"},
        {"equipment_id": "eq-02", "title": "Shaktiman Rotary Tiller (Rotavator)", "category": "Tillage", "rate_per_hour_inr": 450, "status": "AVAILABLE", "owner": "Ramdas Patil"},
        {"equipment_id": "eq-03", "title": "Drip Irrigation Lateral Laying Rig", "category": "Irrigation", "rate_per_hour_inr": 300, "status": "AVAILABLE", "owner": "Green Valley Collective"}
    ]

    if category:
        listings = [l for l in listings if category.lower() in l["category"].lower()]

    return {
        "status": "success",
        "is_mock": True,
        "source": "Equipment Sharing & Rental Portal (Module 1)",
        "notice": "[MOCK DATA – Member 1 Equipment Rental in Development]",
        "available_listings": listings
    }


def query_agricultural_rag(query: str, top_k: int = 4) -> Dict[str, Any]:
    """
    Queries the indexed ICAR and agricultural university PDF manuals using RAG (Deliverable D28).
    Retrieves grounded evidence, official package of practices, and citations.
    """
    try:
        from app.modules.rag.rag_service import rag_service
        if not rag_service.vector_store.is_indexed():
            return {
                "status": "warning",
                "is_mock": False,
                "message": "Agricultural RAG index has not been built yet. Ingest documents via POST /api/v1/rag/ingest.",
                "citations": []
            }
        result = rag_service.query_knowledge(query=query, top_k=top_k)
        return {
            "status": "success",
            "is_mock": False,
            "source": "AgriMind Agricultural Knowledge Base (ICAR/State Manuals)",
            "answer": result["answer"],
            "model": result["model"],
            "confidence": result["confidence"],
            "is_abstained": result["is_abstained"],
            "citations": result["citations"]
        }
    except Exception as e:
        return {
            "status": "error",
            "error": f"Failed querying RAG knowledge: {str(e)}"
        }


# ---------------------------------------------------------------------------
# Tool Registry Map and Declarations
# ---------------------------------------------------------------------------

AVAILABLE_TOOLS: Dict[str, Any] = {
    "get_farm_finances": get_farm_finances,
    "check_inventory": check_inventory,
    "get_plot_details": get_plot_details,
    "get_crop_recommendation": get_crop_recommendation,
    "simulate_crop_scenario": simulate_crop_scenario,
    "get_weather_advisory": get_weather_advisory,
    "get_equipment_availability": get_equipment_availability,
    "query_agricultural_rag": query_agricultural_rag,
}

TOOL_SCHEMAS: List[Dict[str, Any]] = [
    {
        "name": "get_farm_finances",
        "description": "Retrieves the farmer's financial cash balance, seasonal income, expenses, and net margin.",
        "parameters": {
            "type": "object",
            "properties": {
                "farm_id": {"type": "string", "description": "Optional farm identifier UUID"}
            }
        }
    },
    {
        "name": "check_inventory",
        "description": "Checks the stock levels of seeds, fertilizers, and agrochemicals in the farm inventory.",
        "parameters": {
            "type": "object",
            "properties": {
                "category": {"type": "string", "enum": ["Seeds", "Fertilizers", "Agrochemicals"], "description": "Filter by item category"},
                "item_name": {"type": "string", "description": "Specific product name to search for (e.g. Maize, Urea)"}
            }
        }
    },
    {
        "name": "get_plot_details",
        "description": "Inspects farm field plots, acreage, soil types, and active cultivation statuses.",
        "parameters": {
            "type": "object",
            "properties": {
                "plot_id": {"type": "string", "description": "Identifier of the plot (1, 2, or 3)"}
            }
        }
    },
    {
        "name": "get_crop_recommendation",
        "description": "Retrieves crop suitability recommendations based on seasonal climate and soil characteristics.",
        "parameters": {
            "type": "object",
            "properties": {
                "soil_type": {"type": "string", "description": "Soil type (e.g., Black Cotton Soil, Red Loam)"},
                "season": {"type": "string", "enum": ["Kharif", "Rabi", "Zaid"], "description": "Cropping season"}
            }
        }
    },
    {
        "name": "simulate_crop_scenario",
        "description": "Evaluates a What-If scenario comparing expected costs, water requirement, and profit for changing crops on a field.",
        "parameters": {
            "type": "object",
            "properties": {
                "current_crop": {"type": "string", "description": "The baseline current crop (e.g., Maize)"},
                "simulated_crop": {"type": "string", "description": "The alternative crop to simulate (e.g., Groundnut, Soybean)"},
                "area_acres": {"type": "number", "description": "Area allocated in acres"},
                "water_availability_pct": {"type": "integer", "description": "Percentage of standard water available (e.g., 80, 100)"}
            },
            "required": ["current_crop", "simulated_crop"]
        }
    },
    {
        "name": "get_weather_advisory",
        "description": "Fetches current temperature, humidity, rainfall forecasts, and agronomic weather advisories for the farm.",
        "parameters": {
            "type": "object",
            "properties": {
                "location": {"type": "string", "description": "District or town name"}
            }
        }
    },
    {
        "name": "get_equipment_availability",
        "description": "Searches for available tractors, tillers, and machinery for peer-to-peer equipment rental.",
        "parameters": {
            "type": "object",
            "properties": {
                "category": {"type": "string", "description": "Type of equipment needed (e.g., Tractor, Tillage, Harvester)"}
            }
        }
    },
    {
        "name": "query_agricultural_rag",
        "description": "Searches verified ICAR agronomy guides and agricultural university package of practices to answer questions on crop diseases, pest management, fertilizer dosages, weed control, and cultivation guidelines with exact citations.",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Specific agricultural question, disease symptom, or practice to look up in the manuals"},
                "top_k": {"type": "integer", "description": "Number of reference passages to retrieve (default 4)"}
            },
            "required": ["query"]
        }
    }
]


def execute_tool(tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
    """
    Executes a named tool with provided arguments and returns structured results.
    Catches exceptions cleanly to prevent crashes in the LLM tool-calling loop.
    """
    if tool_name not in AVAILABLE_TOOLS:
        logger.warning(f"Tool '{tool_name}' not found in registry.")
        return {
            "status": "error",
            "error": f"Tool '{tool_name}' is not registered in the assistant capabilities."
        }

    handler = AVAILABLE_TOOLS[tool_name]
    try:
        clean_args = arguments or {}
        result = handler(**clean_args)
        return result
    except Exception as exc:
        logger.error(f"Error executing tool '{tool_name}' with args {arguments}: {str(exc)}", exc_info=True)
        return {
            "status": "error",
            "error": f"Failed executing tool '{tool_name}': {str(exc)}"
        }
