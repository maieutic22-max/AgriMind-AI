"""
Google Gemini API integration and agentic reasoning loop for AgriMind AI (Member 4 - D27).

Orchestrates multi-turn reasoning, native tool calling over registered agricultural tools,
and grounded response synthesis. Includes deterministic fallback execution for development,
sandboxed, or uncredentialed test environments.
"""

import json
import logging
from typing import List, Dict, Any, Tuple, Optional
from datetime import datetime, timezone

from app.core.config import settings
from app.modules.ai_assistant.tools import (
    TOOL_SCHEMAS,
    AVAILABLE_TOOLS,
    execute_tool
)
from app.schemas.assistant import ToolExecutionRecord

logger = logging.getLogger("agrimind.ai_assistant.gemini")

SYSTEM_INSTRUCTION = """You are the AgriMind AI Farm Manager, an expert agentic agricultural assistant for Indian farmers.
Your goal is to provide accurate, context-aware agronomic and farm operational assistance.

Core Operating Principles:
1. When asked about farm finances, plot statuses, input stock, crop recommendations, weather advisories, machinery rental, or What-If simulations, ALWAYS call the appropriate tools.
2. Synthesize tool results clearly into practical farming advice, quoting specific numbers (e.g., cash balances in INR, quintals, kilograms).
3. Be completely transparent: highlight when data originates from development mock adapters.
4. Maintain a respectful, encouraging, and supportive tone for rural agricultural producers.
"""


class AgenticGeminiService:
    def __init__(self):
        self.api_key = settings.GEMINI_API_KEY
        self.client = None
        self._init_client()

    def _init_client(self):
        if self.api_key and self.api_key.strip() != "" and not self.api_key.startswith("your-gemini"):
            try:
                from google import genai
                self.client = genai.Client(api_key=self.api_key)
                logger.info("Google GenAI client initialized successfully.")
            except Exception as exc:
                logger.warning(f"Could not initialize Google GenAI Client: {exc}. Using agentic fallback.")
                self.client = None
        else:
            logger.info("No active GEMINI_API_KEY detected. Agentic service operating in deterministic test mode.")

    def run_turn(
        self,
        prompt: str,
        conversation_history: List[Dict[str, str]],
        farm_id: Optional[str] = None
    ) -> Tuple[str, List[ToolExecutionRecord], str]:
        """
        Executes one turn of the agentic assistant loop.
        Returns (synthesized_reply, tools_executed, provider_name).
        """
        # Try live Gemini tool calling if client is active
        if self.client:
            try:
                return self._run_gemini_turn(prompt, conversation_history, farm_id)
            except Exception as exc:
                logger.warning(f"Live Gemini invocation failed ({exc}); falling back to deterministic agent.", exc_info=True)
                return self._run_fallback_turn(prompt, conversation_history, farm_id)

        # Deterministic agentic fallback
        return self._run_fallback_turn(prompt, conversation_history, farm_id)

    def _run_gemini_turn(
        self,
        prompt: str,
        conversation_history: List[Dict[str, str]],
        farm_id: Optional[str] = None
    ) -> Tuple[str, List[ToolExecutionRecord], str]:
        """Runs multi-turn tool calling with the official Google GenAI SDK."""
        from google.genai import types

        tools_executed: List[ToolExecutionRecord] = []

        # Convert tool schemas to Gemini types.Tool declarations
        function_declarations = []
        for s in TOOL_SCHEMAS:
            function_declarations.append(
                types.FunctionDeclaration(
                    name=s["name"],
                    description=s["description"],
                    parameters=s.get("parameters")
                )
            )

        gemini_tools = [types.Tool(function_declarations=function_declarations)]

        # Assemble contents from history
        contents = []
        for msg in conversation_history[-6:]:  # Keep recent turns
            role = "user" if msg.get("role") == "user" else "model"
            contents.append(types.Content(role=role, parts=[types.Part.from_text(text=msg.get("content", ""))]))

        # Add current user prompt
        contents.append(types.Content(role="user", parts=[types.Part.from_text(text=prompt)]))

        config = types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            tools=gemini_tools,
            temperature=0.2
        )

        model_name = "gemini-1.5-flash"
        response = self.client.models.generate_content(
            model=model_name,
            contents=contents,
            config=config
        )

        # Check for tool call requests in response
        if response.function_calls:
            for call in response.function_calls:
                fn_name = call.name
                fn_args = dict(call.args) if call.args else {}
                tool_result = execute_tool(fn_name, fn_args)

                tools_executed.append(
                    ToolExecutionRecord(
                        tool=fn_name,
                        status="SUCCESS" if tool_result.get("status") == "success" else "FAILED",
                        parameters=fn_args,
                        result=tool_result
                    )
                )

                # Feed function response back to Gemini for final synthesis
                function_response_content = types.Content(
                    role="tool",
                    parts=[
                        types.Part.from_function_response(
                            name=fn_name,
                            response={"result": tool_result}
                        )
                    ]
                )
                contents.append(function_response_content)

            # Second generation pass with observations
            followup = self.client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config
            )
            return (followup.text or "I processed your request using the farm records.", tools_executed, "google-gemini")

        return (response.text or "I have processed your query.", tools_executed, "google-gemini")

    def _run_fallback_turn(
        self,
        prompt: str,
        conversation_history: List[Dict[str, str]],
        farm_id: Optional[str] = None
    ) -> Tuple[str, List[ToolExecutionRecord], str]:
        """
        Deterministic agentic dispatcher:
        Evaluates intent keywords from user natural language, executes registered tools,
        and constructs a grounded synthesis.
        """
        lower = prompt.lower()
        tools_executed: List[ToolExecutionRecord] = []
        reply_parts = []

        # Intent 1: Financial & Cash Balance
        if any(w in lower for w in ["finance", "afford", "cash", "balance", "money", "rupees", "cost", "margin", "profit", "expense"]):
            fin_result = execute_tool("get_farm_finances", {"farm_id": farm_id})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="get_farm_finances",
                    status="SUCCESS",
                    parameters={"farm_id": farm_id},
                    result=fin_result
                )
            )
            d = fin_result["data"]
            reply_parts.append(
                f"Your current farm cash balance is ₹{d['cash_balance']:,.2f} with total year-to-date expenses of ₹{d['total_expenses_ytd']:,.2f} "
                f"and revenues of ₹{d['total_revenues_ytd']:,.2f} (Net Margin: ₹{d['net_margin']:,.2f})."
            )

        # Intent 2: Inventory & Seeds / Fertilizers
        if any(w in lower for w in ["inventory", "stock", "seed", "fertilizer", "urea", "dap", "bags", "pesticide"]):
            cat = "Seeds" if "seed" in lower else ("Fertilizers" if "fertilizer" in lower or "urea" in lower else None)
            inv_result = execute_tool("check_inventory", {"category": cat})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="check_inventory",
                    status="SUCCESS",
                    parameters={"category": cat},
                    result=inv_result
                )
            )
            alerts = inv_result.get("low_stock_alerts", [])
            if alerts:
                reply_parts.append(f"⚠️ Inventory Alert: {', '.join(alerts)} is critically low or out of stock.")
            items_str = ", ".join([f"{i['item_name']} ({i['quantity']} {i['unit']})" for i in inv_result.get("items", [])[:3]])
            reply_parts.append(f"Current stock on record: {items_str}.")

        # Intent 3: Plot Details
        if any(w in lower for w in ["plot", "field", "acre", "land", "north", "central", "south"]):
            plot_id = "1" if "plot 1" in lower or "north" in lower else ("2" if "plot 2" in lower or "central" in lower else None)
            plot_result = execute_tool("get_plot_details", {"plot_id": plot_id})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="get_plot_details",
                    status="SUCCESS",
                    parameters={"plot_id": plot_id},
                    result=plot_result
                )
            )
            if "plot" in plot_result:
                p = plot_result["plot"]
                reply_parts.append(f"{p['name']} (Plot {p['plot_id']}) covers {p['area_acres']} acres, currently planted with {p['crop']} on {p['soil_type']} with {p['irrigation']}.")
            elif "plots" in plot_result:
                summary = "; ".join([f"{p['name']}: {p['area_acres']} ac ({p['crop']})" for p in plot_result["plots"]])
                reply_parts.append(f"Your farm has {plot_result['total_plots']} registered plots: {summary}.")

        # Intent 4: Crop Recommendation & Agronomy
        if any(w in lower for w in ["recommend", "which crop", "what to grow", "suggest crop", "suitability"]):
            crop_result = execute_tool("get_crop_recommendation", {"season": "Kharif"})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="get_crop_recommendation",
                    status="SUCCESS",
                    parameters={"season": "Kharif"},
                    result=crop_result
                )
            )
            recs = crop_result.get("recommendations", [])
            if recs:
                top = recs[0]
                reply_parts.append(
                    f"Recommended crop: {top['crop']} ({top['variety']}) with a suitability score of {top['suitability_score']:.2f}. "
                    f"Expected yield: {top['estimated_yield_quintals_acre']} qtl/acre ({top['rationale']})."
                )

        # Intent 5: What-If Simulation
        if any(w in lower for w in ["simulate", "what if", "switch crop", "change crop", "alternative"]):
            sim_result = execute_tool("simulate_crop_scenario", {
                "current_crop": "Maize",
                "simulated_crop": "Soybean",
                "area_acres": 3.0
            })
            tools_executed.append(
                ToolExecutionRecord(
                    tool="simulate_crop_scenario",
                    status="SUCCESS",
                    parameters={"current_crop": "Maize", "simulated_crop": "Soybean", "area_acres": 3.0},
                    result=sim_result
                )
            )
            comp = sim_result["simulation"]["comparison"]
            reply_parts.append(
                f"What-If Simulation (3.0 acres Maize ➔ Soybean): Expected profit delta of +₹{comp['profit_delta_inr']:,.2f} "
                f"with estimated water savings of {comp['water_savings_liters']:,} liters."
            )

        # Intent 6: Weather
        if any(w in lower for w in ["weather", "rain", "temperature", "forecast", "cloud"]):
            weather_result = execute_tool("get_weather_advisory", {})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="get_weather_advisory",
                    status="SUCCESS",
                    parameters={},
                    result=weather_result
                )
            )
            f = weather_result["forecast"]
            reply_parts.append(
                f"Local weather in {weather_result['location']}: {f['temperature_celsius']}°C ({f['conditions']}), {f['rainfall_chance_pct']}% rain chance. {f['advisory']}"
            )

        # Intent 7: Equipment & Machinery Rental
        if any(w in lower for w in ["tractor", "equipment", "rental", "tiller", "machinery", "rotavator"]):
            eq_result = execute_tool("get_equipment_availability", {})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="get_equipment_availability",
                    status="SUCCESS",
                    parameters={},
                    result=eq_result
                )
            )
            listings = eq_result.get("available_listings", [])
            if listings:
                summary = ", ".join([f"{l['title']} at ₹{l['rate_per_hour_inr']}/hr" for l in listings[:2]])
                reply_parts.append(f"Available equipment for rental: {summary}.")

        # Intent 8: Agricultural Knowledge RAG (Deliverable D28)
        if any(w in lower for w in [
            "pest", "disease", "weed", "spray", "icar", "manual", "package of practice",
            "control", "cultivation", "sowing", "seed rate", "nutrient", "symptom", "blight",
            "rot", "borer", "rust", "grape", "chilli", "maize", "paddy", "wheat", "cotton",
            "mustard", "millet", "intercropping", "harvest"
        ]):
            rag_result = execute_tool("query_agricultural_rag", {"query": prompt, "top_k": 3})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="query_agricultural_rag",
                    status="SUCCESS" if rag_result.get("status") == "success" else "FAILED",
                    parameters={"query": prompt, "top_k": 3},
                    result=rag_result
                )
            )
            if rag_result.get("status") == "success" and rag_result.get("answer"):
                reply_parts.append(f"\n\n📚 Agricultural Advisory:\n{rag_result['answer']}")

        # If no specific tools were triggered by keywords, run plot & finance overview as baseline context
        if not tools_executed:
            fin_result = execute_tool("get_farm_finances", {"farm_id": farm_id})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="get_farm_finances",
                    status="SUCCESS",
                    parameters={"farm_id": farm_id},
                    result=fin_result
                )
            )
            reply_parts.append(
                f"Hello! I am your AgriMind AI Farm Manager. Your farm currently has ₹{fin_result['data']['cash_balance']:,.2f} in available liquidity. "
                "I can help you inspect plots, check seed and fertilizer inventory, simulate crop scenarios, or search for shared machinery rentals."
            )

        full_reply = " ".join(reply_parts)
        return (full_reply, tools_executed, "gemini-agent-fallback")


# Singleton instance
gemini_service = AgenticGeminiService()
