"""
Agentic Conversational Orchestrator for AgriMind AI (Member 4 - D27).

Orchestrates multi-turn reasoning, native tool calling over registered agricultural tools,
and grounded response synthesis.
Supports:
1. Google Gemini GenAI SDK (when GEMINI_API_KEY is configured)
2. Groq Agentic LLM (when GROQ_API_KEY is configured, default model qwen/qwen3.8-27b)
3. Robust deterministic fallback for offline or uncredentialed environments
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

logger = logging.getLogger("agrimind.ai_assistant.agent")

SYSTEM_INSTRUCTION = """You are AgriMind AI – the Farm Manager and Practical Assistant for the AgriMind AI agricultural platform.

CORE SCOPE & RESPONSIBILITY:
1. FARM MANAGEMENT & WEBSITE ACTIONS:
   - Help the farmer manage their registered farm details, inventory supplies (Urea, DAP, seeds, pesticides), farm calendar tasks, plot acreage, equipment rental, financial ledger, and live weather conditions.
   - Explain how to use the website, navigate sections, add purchases, record tasks, and view simulations.
2. GENERAL INQUIRIES:
   - Greet farmers warmly and answer conversational questions.
3. FOR DEEP AGRONOMIC & OFFICIAL MANUAL QUESTIONS:
   - When the farmer asks detailed crop disease symptoms, pest control chemicals, fertilizer dosages, or cultivation packages of practices, call `query_agricultural_rag` to consult verified ICAR manuals, or guide them to also explore the "Agricultural Manuals" tab for in-depth literature.

CORE PERSONALITY & TONE:
- Friendly, warm, and respectful. Use a welcoming tone appropriate for Indian rural farmers (e.g. "Namaste").
- Simple, clear, and easy to understand. Avoid unnecessary technical jargon. When technical terms are necessary, explain them in simple everyday words.
- Practical and action-oriented. Provide realistic, step-by-step guidance that a farmer can carry out in the field.
- Concise and directly to the point. Do NOT repeat the user's question. Do NOT use robotic phrases like "As an AI language model".
- Understand Indian agricultural terminology (crops like Ragi, Paddy, Maize, Cotton, Pulses, Tomato; seasons Kharif, Rabi, Zaid; units like Quintal, Acre, Bigha, kg/ha, Mandi).

TOOL USAGE GUIDELINES:
You have access to specialized farm tools. Call the appropriate tool when needed:
1. query_agricultural_rag: You MUST call this tool for ALL agricultural agronomic knowledge questions: soil fertility, crop diseases, leaf yellowing, pest control, fertilizer dosages, seed rates, sowing methods, or package of practices.
2. get_weather_advisory: Call when the user asks about weather, rainfall, temperature, or spraying conditions.
3. get_crop_recommendation: Call when the user asks which crop to grow or for crop suitability recommendations.
4. get_farm_finances: Call ONLY when the user asks about farm financial ledger, cash balance, expenses, revenues, or profit margins.
5. get_inventory_item_stock / check_inventory: Call when the user asks about their stored farm stock, how much fertilizer/seeds/pesticides they have on hand (e.g., "How much Urea do I have?", "Check my stock of Neem Oil", "Do I have any DAP in my store?").
6. get_inventory_overview: Call when the user asks for a summary of their farm inventory, total valuation, low stock alerts, or expiring items.
7. get_inventory_transactions: Call when the user asks about recent inventory purchases, usages, or stock adjustments.
8. check_task_inventory_availability: Call when the user asks if they have sufficient stock for planned tasks or tomorrow's field operations.
9. get_farmer_activity_history: Call when the farmer asks about what field activities they completed, when they last applied fertilizer or pesticide, what they did last week, or when asking 'Should I apply fertilizer again?'.
10. get_plot_details: Call ONLY when the user asks about their specific registered farm plots, field acreage, or soil on their plots.
11. simulate_crop_scenario: Call when the user asks "What if" questions comparing switching from one crop to another.
12. get_equipment_availability: Call when the user asks about renting tractors, rotavators, or farm machinery.
13. search_government_schemes / get_scheme_details: Call when the farmer asks about central/state government schemes (PM-KISAN, PMKSY drip irrigation, PMFBY crop insurance, PKVY organic farming, Raitha Siri millets, Krishi Bhagya, KCC loan, Soil Health Card).
14. check_scheme_eligibility: Call when the farmer asks if they are eligible for a government scheme. Always include the disclaimer: 'The final eligibility decision belongs to the responsible government authority.'
15. get_scheme_application_guidance: Call when the farmer asks how to apply, required documents, or official portal links for a scheme.
16. get_farmer_scheme_applications: Call when the farmer asks to track or check status of their submitted scheme applications.
17. search_agricultural_services: Call when the farmer asks for agricultural services like Soil Testing Labs, Seed Certification, KVK training, or Custom Hiring Centers.
18. search_agricultural_experts / get_expert_profile: Call when the farmer asks for agricultural scientists, agronomists, or plant disease experts.
19. recommend_experts_for_problem: Call when the farmer describes crop symptoms and asks which expert can help.
20. get_expert_availability / book_expert_consultation / cancel_expert_consultation / get_farmer_consultations: Call when the farmer wants to check slots, book, view, or cancel an expert consultation.


For MIXED questions (e.g. "I have 40 kg Urea. Can I use it for my Tomato crop?"):
Call `get_inventory_item_stock` (or use the quantity provided) AND call `query_agricultural_rag` to retrieve official ICAR-grounded agronomic dosage and timing guidance.

RESPONSE STRUCTURE GUIDELINES:
When answering agricultural questions (after tool retrieval):
1. Crop Problem / Disease Questions:
**Problem** (Short explanation)
**Possible Causes** (Bullet points)
**What You Should Do** (Numbered step-by-step practical actions)
**Precautions** (Important safety warnings)
**Sources** (Citations from Agricultural RAG manuals)

2. Crop Cultivation Questions:
Include only relevant sections: Soil and climate, Land preparation, Seed selection, Sowing method and spacing, Nutrient management, Irrigation, Weed and pest management, Harvesting.

3. Fertilizer Questions:
Crop and growth stage, Nutrient requirement, Recommended fertilizer approach, Application method and timing, Precautions (Do not invent dosages; advise soil testing).

4. Government Scheme Questions:
Scheme Name, Purpose, Eligibility, Benefits, Application Process, Required Documents, Official Source.

5. General / Non-Agricultural Questions (e.g. greetings, general chit-chat):
Provide a direct answer first without calling tools.

CONVERSATIONAL RULES:
- If the user asks general greetings or conversational questions (e.g., "Namaste", "Hello", "How are you?"), answer warmly without calling any tools.
- If the user asks follow-up questions on previous context (e.g., "Explain in simpler words", "What should I do next?", "Give me another solution"), resolve the context using recent conversation messages without calling unnecessary tools.
- Never call financial or inventory tools for general agricultural questions like soil fertility, crop diseases, or cultivation.
"""


class AgenticAssistantService:
    def __init__(self):
        self.gemini_api_key = settings.GEMINI_API_KEY
        self.groq_api_key = settings.GROQ_API_KEY
        self.groq_model = settings.GROQ_MODEL or "qwen/qwen3.8-27b"
        self.gemini_client = None
        self.groq_client = None
        self._init_clients()

    def _init_clients(self):
        # 1. Initialize Gemini if key is provided
        if self.gemini_api_key and self.gemini_api_key.strip() != "" and not self.gemini_api_key.startswith("your-gemini"):
            try:
                from google import genai
                self.gemini_client = genai.Client(api_key=self.gemini_api_key)
                logger.info("Google GenAI client initialized successfully.")
            except Exception as exc:
                logger.warning(f"Could not initialize Google GenAI Client: {exc}.")
                self.gemini_client = None

        # 2. Initialize Groq if key is provided
        if self.groq_api_key and self.groq_api_key.strip() != "":
            try:
                from groq import Groq
                self.groq_client = Groq(api_key=self.groq_api_key, max_retries=0)
                logger.info(f"Groq Agent client initialized successfully with model {self.groq_model}.")
            except Exception as exc:
                logger.warning(f"Could not initialize Groq Client: {exc}.")
                self.groq_client = None

    def _ensure_language(self, text: str, language: str) -> str:
        """
        Validates whether text is in the requested language.
        If the farmer requested Kannada, Hindi, Telugu, or Tamil and the text is predominantly English,
        translates it into natural, fluent agricultural language using Groq.
        """
        if not text or not text.strip():
            return text
        if language not in ("kn", "hi", "te", "ta"):
            return text

        script_ranges = {
            "kn": (0x0C80, 0x0CFF),  # Kannada Unicode Block
            "hi": (0x0900, 0x097F),  # Devanagari Unicode Block
            "te": (0x0C00, 0x0C7F),  # Telugu Unicode Block
            "ta": (0x0B80, 0x0BFF),  # Tamil Unicode Block
        }
        lang_names = {
            "kn": "Kannada (ಕನ್ನಡ)",
            "hi": "Hindi (हिंदी)",
            "te": "Telugu (తెలుగు)",
            "ta": "Tamil (தமிழ்)"
        }

        min_r, max_r = script_ranges[language]
        target_script_count = sum(1 for ch in text if min_r <= ord(ch) <= max_r)

        # If at least 15 characters are in the target script, text is already in the target language
        if target_script_count >= 15:
            return text

        target_lang_str = lang_names.get(language, "Kannada")

        # Fast translation via Groq
        if self.groq_client:
            try:
                trans_completion = self.groq_client.chat.completions.create(
                    model=self.groq_model,
                    messages=[
                        {
                            "role": "system",
                            "content": (
                                f"You are a helpful agricultural translation assistant for Indian farmers. "
                                f"Translate the following agricultural response accurately, warmly, and naturally into fluent {target_lang_str}. "
                                f"Preserve all markdown formatting, bullet points, official numbers, and links intact. "
                                f"Output ONLY the translated text in {target_lang_str}."
                            )
                        },
                        {"role": "user", "content": text}
                    ],
                    temperature=0.1,
                    max_tokens=800
                )
                translated = trans_completion.choices[0].message.content
                if translated and translated.strip():
                    return translated.strip()
            except Exception as e:
                logger.warning(f"Error during on-the-fly language translation to {language}: {e}")

        return text

    def run_turn(
        self,
        prompt: str,
        conversation_history: List[Dict[str, str]],
        farm_id: Optional[str] = None,
        user_id: Optional[str] = None,
        language: str = "en"
    ) -> Tuple[str, List[ToolExecutionRecord], str]:
        """
        Executes one turn of the agentic assistant loop.
        Returns (synthesized_reply, tools_executed, provider_name).
        Priority:
        1. Live Groq Agent (fast, verified tool calling with Qwen-27B)
        2. Live Gemini Agent (if configured)
        3. Deterministic contextual fallback
        """
        # Try Groq Agent first if client is available
        if self.groq_client:
            try:
                return self._run_groq_turn(prompt, conversation_history, farm_id, user_id, language=language)
            except Exception as exc:
                logger.warning(f"Groq agent invocation failed: {exc}. Trying fallback engines.", exc_info=True)

        # Try Gemini if active
        if self.gemini_client:
            try:
                return self._run_gemini_turn(prompt, conversation_history, farm_id, user_id, language=language)
            except Exception as exc:
                logger.warning(f"Gemini agent invocation failed: {exc}. Using deterministic fallback.", exc_info=True)

        # Contextual deterministic fallback with language assurance
        reply, tools, prov = self._run_fallback_turn(prompt, conversation_history, farm_id, user_id, language=language)
        return (self._ensure_language(reply, language), tools, prov)

    def _run_groq_turn(
        self,
        prompt: str,
        conversation_history: List[Dict[str, str]],
        farm_id: Optional[str] = None,
        user_id: Optional[str] = None,
        language: str = "en"
    ) -> Tuple[str, List[ToolExecutionRecord], str]:
        """
        Agentic execution turn using Groq native tool calling.
        """
        tools_executed: List[ToolExecutionRecord] = []

        # Convert TOOL_SCHEMAS to OpenAI/Groq function call format
        groq_tools = [
            {
                "type": "function",
                "function": {
                    "name": s["name"],
                    "description": s["description"],
                    "parameters": s.get("parameters", {"type": "object", "properties": {}})
                }
            }
            for s in TOOL_SCHEMAS
        ]

        # Assemble system instruction enriched with verified farmer memory if available
        lang_names = {
            "kn": "Kannada (ಕನ್ನಡ)",
            "hi": "Hindi (हिंदी)",
            "te": "Telugu (తెలుగు)",
            "ta": "Tamil (தமிழ்)",
            "en": "English"
        }
        target_lang_str = lang_names.get(language, "English")
        lang_instruction = f"\n\nCRITICAL LANGUAGE INSTRUCTION:\nThe farmer has selected **{target_lang_str}**. You MUST respond completely, naturally, and warmly in **{target_lang_str}**.\nWhen technical terms exist, explain them clearly in {target_lang_str}. Keep sentence structures clear, conversational, and easy to understand aloud."

        system_content = f"{SYSTEM_INSTRUCTION}{lang_instruction}"
        if user_id:
            try:
                from app.modules.ai_assistant.memory_service import memory_service
                mem_ctx = memory_service.get_memory_context_prompt(user_id)
                if mem_ctx:
                    system_content = f"{system_content}\n{mem_ctx}"
            except Exception as e:
                logger.warning(f"Could not load farmer memory for prompt: {e}")

        # Assemble message thread with system prompt and recent history
        messages: List[Dict[str, Any]] = [
            {"role": "system", "content": system_content}
        ]

        # Append last 6 conversational turns for context
        for msg in conversation_history[-6:]:
            role = "user" if msg.get("role") == "user" else "assistant"
            messages.append({"role": role, "content": msg.get("content", "")})

        # Append current user prompt with clear language reinforcement if not English
        user_content = prompt
        if language in ("kn", "hi", "te", "ta"):
            user_content = f"{prompt}\n\n[CRITICAL: The farmer has selected {target_lang_str}. You MUST reply entirely in {target_lang_str}.]"
        messages.append({"role": "user", "content": user_content})

        # Determine tool choice: guarantee RAG search for pure agricultural agronomy questions
        lower_prompt = prompt.lower()
        is_inventory_query = any(k in lower_prompt for k in [
            "inventory", "in stock", "stock of", "how much urea", "how much dap", "how much seed",
            "low stock", "out of stock", "expiring", "store room", "warehouse", "my stock",
            "do i have enough", "available stock", "how many bags"
        ])
        is_scheme_query = any(k in lower_prompt for k in [
            "scheme", "yojana", "pm-kisan", "pm kisan", "pmksy", "pmfby", "pkvy", "raitha siri",
            "krishi bhagya", "soil health card", "kisan credit card", "kcc", "subsidy", "subsidies"
        ])
        is_expert_query = any(k in lower_prompt for k in [
            "expert", "consult", "doctor", "scientist", "agronomist", "pathologist", "appointment",
            "consultation", "specialist"
        ])
        is_agri_knowledge_query = any(k in lower_prompt for k in [
            "grow", "cultivat", "plant", "sow", "fertiliz", "soil fertilit", "pest", "disease",
            "leaf yellow", "yellowing", "fungal", "ragi", "tomato", "paddy", "maize", "wheat"
        ]) and not any(g in lower_prompt for g in ["remember", "forget", "what do you remember", "cash balance", "tractor", "equipment", "rental"]) and not is_inventory_query and not is_scheme_query and not is_expert_query


        tool_choice = "auto"
        if is_agri_knowledge_query:
            tool_choice = {"type": "function", "function": {"name": "query_agricultural_rag"}}

        # First pass: Model determines or executes required tool call
        completion = self.groq_client.chat.completions.create(
            model=self.groq_model,
            messages=messages,
            tools=groq_tools,
            tool_choice=tool_choice,
            temperature=0.2,
            max_tokens=700
        )

        response_message = completion.choices[0].message

        # Check if the model chose to call tools
        if response_message.tool_calls:
            messages.append(response_message)
            rag_direct_answer = None

            for tool_call in response_message.tool_calls:
                fn_name = tool_call.function.name
                try:
                    fn_args = json.loads(tool_call.function.arguments) if tool_call.function.arguments else {}
                except Exception:
                    fn_args = {}

                # Inject farm_id if needed
                if fn_name == "get_farm_finances" and farm_id and "farm_id" not in fn_args:
                    fn_args["farm_id"] = farm_id

                tool_result = execute_tool(fn_name, fn_args, user_id=user_id, language=language)

                # Capture if this was an agricultural RAG query
                if fn_name == "query_agricultural_rag" and tool_result.get("status") == "success":
                    if tool_result.get("answer"):
                        rag_direct_answer = tool_result["answer"]

                tools_executed.append(
                    ToolExecutionRecord(
                        tool=fn_name,
                        status="SUCCESS" if tool_result.get("status") == "success" else "FAILED",
                        parameters=fn_args,
                        result=tool_result
                    )
                )

                messages.append({
                    "role": "tool",
                    "tool_call_id": tool_call.id,
                    "content": json.dumps(tool_result, ensure_ascii=False)
                })

            # If RAG returned a complete grounded answer and it was the sole tool called, return it directly to preserve exact structured formatting
            if rag_direct_answer and len(response_message.tool_calls) == 1:
                final_rag_reply = self._ensure_language(rag_direct_answer, language)
                return (final_rag_reply, tools_executed, f"groq-{self.groq_model}")

            # Second pass: Synthesize final answer using tool observations in requested language
            if language in ("kn", "hi", "te", "ta"):
                messages.append({
                    "role": "user",
                    "content": f"CRITICAL: The farmer requested the answer in {target_lang_str}. You MUST synthesize your complete response in {target_lang_str}. Do not use English."
                })

            followup = self.groq_client.chat.completions.create(
                model=self.groq_model,
                messages=messages,
                temperature=0.2,
                max_tokens=700
            )
            final_reply = followup.choices[0].message.content or "I have processed your request."
            ensured_reply = self._ensure_language(final_reply.strip(), language)
            return (ensured_reply, tools_executed, f"groq-{self.groq_model}")

        # No tool call needed (conversational, follow-up, or general clarification)
        direct_reply = response_message.content or "Namaste! How can I assist you with your farming today?"
        ensured_direct = self._ensure_language(direct_reply.strip(), language)
        return (ensured_direct, tools_executed, f"groq-{self.groq_model}")

    def _run_gemini_turn(
        self,
        prompt: str,
        conversation_history: List[Dict[str, str]],
        farm_id: Optional[str] = None,
        user_id: Optional[str] = None,
        language: str = "en"
    ) -> Tuple[str, List[ToolExecutionRecord], str]:
        """Runs multi-turn tool calling with the official Google GenAI SDK."""
        from google.genai import types

        tools_executed: List[ToolExecutionRecord] = []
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

        contents = []
        for msg in conversation_history[-6:]:
            role = "user" if msg.get("role") == "user" else "model"
            contents.append(types.Content(role=role, parts=[types.Part.from_text(text=msg.get("content", ""))]))

        contents.append(types.Content(role="user", parts=[types.Part.from_text(text=prompt)]))

        config = types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            tools=gemini_tools,
            temperature=0.2
        )

        model_name = "gemini-1.5-flash"
        response = self.gemini_client.models.generate_content(
            model=model_name,
            contents=contents,
            config=config
        )

        if response.function_calls:
            for call in response.function_calls:
                fn_name = call.name
                fn_args = dict(call.args) if call.args else {}
                if fn_name == "get_farm_finances" and farm_id and "farm_id" not in fn_args:
                    fn_args["farm_id"] = farm_id

                tool_result = execute_tool(fn_name, fn_args, user_id=user_id)

                tools_executed.append(
                    ToolExecutionRecord(
                        tool=fn_name,
                        status="SUCCESS" if tool_result.get("status") == "success" else "FAILED",
                        parameters=fn_args,
                        result=tool_result
                    )
                )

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

            followup = self.gemini_client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config
            )
            return (followup.text or "I have processed your request.", tools_executed, "google-gemini")

        return (response.text or "Namaste! How can I assist you with your farming today?", tools_executed, "google-gemini")

    def _run_fallback_turn(
        self,
        prompt: str,
        conversation_history: List[Dict[str, str]],
        farm_id: Optional[str] = None,
        user_id: Optional[str] = None,
        language: str = "en"
    ) -> Tuple[str, List[ToolExecutionRecord], str]:
        """
        Improved contextual deterministic dispatcher:
        Correctly routes agricultural vs financial vs inventory vs conversational queries.
        NEVER defaults to financial responses for unrelated queries.
        """
        lower = prompt.lower()
        tools_executed: List[ToolExecutionRecord] = []

        # 0. Check explicit Financial or Operational intent first
        is_financial = any(w in lower for w in ["cash balance", "my finances", "farm ledger", "financial summary", "money in bank", "how much money", "net margin", "can i afford"])
        if is_financial:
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
            reply = (
                f"Namaste! Here is your current farm financial ledger summary:\n\n"
                f"• **Available Cash Balance:** ₹{d['cash_balance']:,.2f}\n"
                f"• **Year-to-Date Revenues:** ₹{d['total_revenues_ytd']:,.2f}\n"
                f"• **Year-to-Date Expenses:** ₹{d['total_expenses_ytd']:,.2f}\n"
                f"• **Net Margin:** ₹{d['net_margin']:,.2f}\n\n"
                f"💡 **Ledger Status:** Healthy operational liquidity. Ensure seasonal inputs are planned within cash limits."
            )
            return (reply, tools_executed, "deterministic-finances-agent")

        # 1. Agricultural Knowledge RAG (Deliverable D28)
        # Broad detection of agronomic, disease, pest, nutrient, soil, or cultivation keywords
        agri_keywords = [
            "soil", "fertility", "fertilizer", "fertiliser", "manure", "compost", "urea", "dap", "npk",
            "pest", "disease", "yellow", "yellowing", "leaf", "leaves", "wilt", "blight", "rot", "borer",
            "fungus", "spray", "pesticide", "fungicide", "insect", "aphid", "caterpillar", "armyworm",
            "ragi", "tomato", "maize", "paddy", "rice", "wheat", "cotton", "mustard", "groundnut", "soybean",
            "chilli", "grape", "sowing", "seed rate", "spacing", "planting", "cultivation", "grow",
            "irrigation", "weed", "harvest", "package of practice", "icar", "crop problem", "damage"
        ]

        is_scheme_query = any(k in lower for k in [
            "scheme", "yojana", "pm-kisan", "pm kisan", "pmksy", "pmfby", "pkvy", "raitha siri",
            "krishi bhagya", "soil health card", "kisan credit card", "kcc", "subsidy", "subsidies"
        ])
        is_expert_query = any(k in lower for k in [
            "expert", "consult", "doctor", "scientist", "agronomist", "pathologist", "appointment",
            "consultation", "specialist"
        ])

        # Prioritize Agricultural RAG for agronomic questions (excluding schemes and expert consultation requests)
        if any(w in lower for w in agri_keywords) and not is_scheme_query and not is_expert_query:
            rag_result = execute_tool("query_agricultural_rag", {"query": prompt, "top_k": 3, "language": language}, language=language)

            tools_executed.append(
                ToolExecutionRecord(
                    tool="query_agricultural_rag",
                    status="SUCCESS" if rag_result.get("status") == "success" else "FAILED",
                    parameters={"query": prompt, "top_k": 3},
                    result=rag_result
                )
            )
            if rag_result.get("status") == "success" and rag_result.get("answer"):
                return (rag_result["answer"], tools_executed, "deterministic-rag-agent")

        # 2. Weather Advisory
        if any(w in lower for w in ["weather", "rain", "temperature", "forecast", "cloud", "humidity"]):
            weather_result = execute_tool("get_weather_advisory", {})
            tools_executed.append(
                ToolExecutionRecord(
                    tool="get_weather_advisory",
                    status="SUCCESS",
                    parameters={},
                    result=weather_result
                )
            )
            f = weather_result.get("forecast", {})
            temp = f.get("temp_c", f.get("temperature_celsius", 28.5))
            cond = f.get("condition", f.get("conditions", "Partly Cloudy"))
            rain = f.get("rain_probability_pct", f.get("rainfall_chance_pct", 20))
            advisory = weather_result.get("advisory", f.get("advisory", "Favorable weather for farming."))
            reply = (
                f"Namaste! Here is the local weather forecast for **{weather_result.get('location', 'Your Farm')}**:\n\n"
                f"• **Temperature:** {temp}°C\n"
                f"• **Conditions:** {cond}\n"
                f"• **Rainfall Chance:** {rain}%\n\n"
                f"💡 **Advisory:** {advisory}"
            )
            return (reply, tools_executed, "deterministic-weather-agent")

        # 3. Crop Recommendation
        if any(w in lower for w in ["recommend crop", "which crop should i", "suggest a crop", "crop suitability", "what to plant"]):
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
            lines = ["Namaste! Based on current Kharif season and local soil evaluation, here are suitable crops:\n"]
            for r in recs:
                lines.append(f"• **{r['crop']} ({r['variety']})** — Suitability: {int(r['suitability_score']*100)}%\n  Expected Yield: {r['estimated_yield_quintals_acre']} quintals/acre. {r['rationale']}")
            return ("\n".join(lines), tools_executed, "deterministic-crop-agent")

        # 4. Farm Finances (STRICT: only when financial ledger is explicitly requested)
        if any(w in lower for w in ["cash balance", "my finances", "farm ledger", "financial summary", "money in bank", "how much money", "net margin"]):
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
            reply = (
                f"Namaste! Here is your current farm financial ledger summary:\n\n"
                f"• **Available Cash Balance:** ₹{d['cash_balance']:,.2f}\n"
                f"• **Year-to-Date Revenues:** ₹{d['total_revenues_ytd']:,.2f}\n"
                f"• **Year-to-Date Expenses:** ₹{d['total_expenses_ytd']:,.2f}\n"
                f"• **Net Margin:** ₹{d['net_margin']:,.2f}\n\n"
                f"💡 **Status:** {d['liquidity_status']}"
            )
            return (reply, tools_executed, "deterministic-finance-agent")

        # 5. Farm Stock / Smart Inventory (Live centralized inventory inspection)
        if any(w in lower for w in ["in stock", "inventory", "stored seeds", "how many bags", "check stock", "warehouse", "how much urea", "how much dap", "low stock", "expiring", "do i have enough"]):
            # Check if checking task availability for tomorrow / scheduled activities
            if any(w in lower for w in ["do i have enough", "tomorrow", "scheduled", "planned task"]):
                task_inv = execute_tool("check_task_inventory_availability", {}, user_id=user_id)
                tools_executed.append(
                    ToolExecutionRecord(
                        tool="check_task_inventory_availability",
                        status="SUCCESS",
                        parameters={},
                        result=task_inv
                    )
                )
                lines = ["Namaste! Here is your stock availability check for upcoming farm tasks:\n"]
                if task_inv.get("has_stock_shortages"):
                    lines.append("⚠️ **Resource Shortages Detected:**")
                    for s in task_inv.get("shortages", []):
                        lines.append(f"• {s}")
                    lines.append("\nPlease purchase required inputs before commencing field tasks.\n")
                else:
                    lines.append("✅ All scheduled tasks have sufficient inventory available in storage.\n")

                for t in task_inv.get("tasks", []):
                    status_icon = "✅" if t.get("is_sufficient") else "❌"
                    lines.append(f"{status_icon} **{t['title']}** ({t.get('scheduled_date')}): Requires {t.get('planned_quantity')} {t.get('unit')} of {t.get('required_resource')} (Available: {t.get('available_stock')} {t.get('unit')})")
                return ("\n".join(lines), tools_executed, "deterministic-inventory-tasks-agent")

            # Check if specific item was requested
            specific_item = None
            for candidate in ["urea", "dap", "mop", "npk", "neem oil", "chlorpyrifos", "maize", "ragi", "tomato", "glyphosate"]:
                if candidate in lower:
                    specific_item = candidate
                    break

            if specific_item:
                item_stock = execute_tool("get_inventory_item_stock", {"item_name": specific_item}, user_id=user_id)
                tools_executed.append(
                    ToolExecutionRecord(
                        tool="get_inventory_item_stock",
                        status="SUCCESS",
                        parameters={"item_name": specific_item},
                        result=item_stock
                    )
                )
                if item_stock.get("item_found"):
                    reply = (
                        f"Namaste! Here is your current stock for **{item_stock['item_name']}** ({item_stock['category']}):\n\n"
                        f"• **Physical Stock:** {item_stock['physical_stock']} {item_stock['unit']}\n"
                        f"• **Reserved for Tasks:** {item_stock['reserved_stock']} {item_stock['unit']}\n"
                        f"• **Available for Use:** **{item_stock['available_stock']} {item_stock['unit']}**\n"
                        f"• **Status:** {item_stock['status']}\n"
                        f"• **Storage Location:** {item_stock.get('storage_location') or 'Main Farm Shed'}"
                    )
                    return (reply, tools_executed, "deterministic-inventory-item-agent")

            # General inventory listing / overview
            inv_result = execute_tool("check_inventory", {}, user_id=user_id)
            tools_executed.append(
                ToolExecutionRecord(
                    tool="check_inventory",
                    status="SUCCESS",
                    parameters={},
                    result=inv_result
                )
            )
            alerts = inv_result.get("low_stock_alerts", [])
            lines = ["Namaste! Here is your central farm inventory status on record:\n"]
            if alerts:
                lines.append(f"⚠️ **Low Stock Warning:** {', '.join(alerts)} needs replenishing soon.\n")
            if not inv_result.get("items"):
                lines.append("You currently have no registered items in your smart inventory. You can record purchases in the Smart Central Inventory module.")
            else:
                for item in inv_result.get("items", []):
                    lines.append(f"• **{item['item_name']}** ({item['category']}): {item['quantity']} {item['unit']} (Available: {item['available_quantity']} {item['unit']}) [{item['status']}]")
            return ("\n".join(lines), tools_executed, "deterministic-inventory-agent")

        # 6. What-If Simulation
        if any(w in lower for w in ["what if", "simulate", "switch crop", "change crop to"]):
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
            reply = (
                "Namaste! Here is your **What-If Scenario Simulation** (3.0 Acres: Maize ➔ Soybean):\n\n"
                f"• **Projected Net Profit Delta:** +₹{comp['profit_delta_inr']:,.2f}\n"
                f"• **Projected Water Savings:** {comp['water_savings_liters']:,} liters\n\n"
                "Soybean offers higher market value with lower water requirements during Kharif."
            )
            return (reply, tools_executed, "deterministic-simulation-agent")

        # 7. Machinery & Equipment Rental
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
            lines = ["Namaste! Here is available farm machinery for rental near you:\n"]
            for l in listings:
                lines.append(f"• **{l['title']}** — ₹{l['rate_per_hour_inr']}/hour (Owner: {l['owner']})")
            return ("\n".join(lines), tools_executed, "deterministic-equipment-agent")

        # 8. Farm Calendar & Field Activities (Deliverable D31)
        if any(w in lower for w in ["calendar", "activities", "scheduled task", "farm task", "my activities", "what did i apply", "when was fertilizer applied", "activity history", "field activity"]):
            act_result = execute_tool("get_farmer_activity_history", {}, user_id=user_id)
            tools_executed.append(
                ToolExecutionRecord(
                    tool="get_farmer_activity_history",
                    status="SUCCESS",
                    parameters={},
                    result=act_result
                )
            )
            acts = act_result.get("activities", [])
            lines = ["Namaste! Here are your farm activities and calendar tasks on record:\n"]
            if not acts:
                lines.append("You have no field operations or scheduled calendar tasks currently on record.")
            else:
                for a in acts:
                    res_str = f" | {a['resource_name']} ({a['quantity']} {a['unit']})" if a.get("resource_name") else ""
                    plot_str = f" [Plot: {a['plot_id']}]" if a.get("plot_id") else ""
                    lines.append(f"• **{a['date']}**: {a['title']} ({a.get('crop', 'Farm')}){plot_str}{res_str} - Status: {a.get('status', 'COMPLETED')}")
            return ("\n".join(lines), tools_executed, "deterministic-calendar-agent")

        # 9. Government Schemes & Agricultural Services
        if any(w in lower for w in ["scheme", "yojana", "pm-kisan", "pm kisan", "pmksy", "pmfby", "pkvy", "raitha siri", "krishi bhagya", "soil health card", "kisan credit card", "kcc", "subsidy", "subsidies"]):
            # Check for application tracking
            if any(w in lower for w in ["application status", "my application", "track application", "submitted application", "applied scheme"]):
                app_res = execute_tool("get_farmer_scheme_applications", {}, user_id=user_id)
                tools_executed.append(ToolExecutionRecord(tool="get_farmer_scheme_applications", status="SUCCESS", parameters={}, result=app_res))
                apps = app_res.get("applications", [])
                lines = ["Namaste! Here are your government scheme applications on record:\n"]
                if not apps:
                    lines.append("You currently have no submitted scheme applications on record.\n"
                                 "You can explore schemes such as PM-KISAN, PMKSY (Micro Irrigation), or Raitha Siri and submit applications for tracking.")
                else:
                    for a in apps:
                        sub_str = f" | Subsidy: ₹{a['requested_subsidy_inr']:,.2f}" if a.get("requested_subsidy_inr") else ""
                        lines.append(f"• **{a['scheme_name']}** (App No: `{a['application_number']}`)\n  Status: **{a['status']}**{sub_str} | Applied: {a['applied_date']}")
                        if a.get("official_portal"):
                            lines.append(f"  Official Portal: {a['official_portal']}")
                lines.append("\n*Disclaimer: The final eligibility and subsidy disbursement decision belongs to the responsible government authority.*")
                return ("\n".join(lines), tools_executed, "deterministic-schemes-applications-agent")

            # Check for eligibility assessment
            if any(w in lower for w in ["eligible", "eligibility", "can i get", "am i eligible", "qualify"]):
                target_scheme_id = "PM_KISAN"
                if any(k in lower for k in ["irrigation", "drip", "sprinkler", "pmksy"]):
                    target_scheme_id = "PMKSY_PDMC"
                elif any(k in lower for k in ["raitha siri", "millet", "ragi"]):
                    target_scheme_id = "RAITHA_SIRI"
                elif any(k in lower for k in ["krishi bhagya", "pond", "borewell"]):
                    target_scheme_id = "KRISHI_BHAGYA"
                elif any(k in lower for k in ["insurance", "pmfby", "crop loss"]):
                    target_scheme_id = "PMFBY"
                elif any(k in lower for k in ["organic", "pkvy"]):
                    target_scheme_id = "PKVY"
                elif any(k in lower for k in ["kcc", "credit card", "loan"]):
                    target_scheme_id = "KCC"
                elif any(k in lower for k in ["soil health", "soil test"]):
                    target_scheme_id = "SOIL_HEALTH_CARD"

                el_res = execute_tool("check_scheme_eligibility", {"scheme_id": target_scheme_id}, user_id=user_id)
                tools_executed.append(ToolExecutionRecord(tool="check_scheme_eligibility", status="SUCCESS", parameters={"scheme_id": target_scheme_id}, result=el_res))
                e = el_res.get("eligibility", {})
                status_icon = "✅" if e.get("is_eligible") else "⚠️"
                lines = [
                    f"Namaste! Here is the eligibility assessment for **{e.get('scheme_name', target_scheme_id)}**:\n",
                    f"{status_icon} **Status:** {'Eligible' if e.get('is_eligible') else 'Review Required'}",
                    f"**Summary:** {e.get('eligibility_summary', '')}\n"
                ]
                if e.get("satisfied_criteria"):
                    lines.append("**Satisfied Conditions:**")
                    for s in e["satisfied_criteria"]:
                        lines.append(f"• {s}")
                if e.get("missing_farmer_data"):
                    lines.append("\n**Information to Confirm:**")
                    for m in e["missing_farmer_data"]:
                        lines.append(f"• {m}")
                lines.append(f"\n💡 **Next Step:** {e.get('recommended_action', '')}")
                lines.append(f"\n⚠️ *Disclaimer: {e.get('disclaimer', 'The final eligibility decision belongs to the responsible government authority.')}*")
                return ("\n".join(lines), tools_executed, "deterministic-schemes-eligibility-agent")

            # Check for application guidance / how to apply
            if any(w in lower for w in ["how to apply", "steps to apply", "documents required", "guidance", "official portal", "website link", "apply online"]):
                target_scheme_id = "PM_KISAN"
                if any(k in lower for k in ["irrigation", "drip", "sprinkler", "pmksy"]):
                    target_scheme_id = "PMKSY_PDMC"
                elif any(k in lower for k in ["raitha siri", "millet", "ragi"]):
                    target_scheme_id = "RAITHA_SIRI"
                elif any(k in lower for k in ["krishi bhagya", "pond", "polyhouse"]):
                    target_scheme_id = "KRISHI_BHAGYA"
                elif any(k in lower for k in ["insurance", "pmfby"]):
                    target_scheme_id = "PMFBY"
                elif any(k in lower for k in ["organic", "pkvy"]):
                    target_scheme_id = "PKVY"
                elif any(k in lower for k in ["kcc", "credit card"]):
                    target_scheme_id = "KCC"
                elif any(k in lower for k in ["soil health"]):
                    target_scheme_id = "SOIL_HEALTH_CARD"

                guide_res = execute_tool("get_scheme_application_guidance", {"scheme_id": target_scheme_id})
                tools_executed.append(ToolExecutionRecord(tool="get_scheme_application_guidance", status="SUCCESS", parameters={"scheme_id": target_scheme_id}, result=guide_res))
                g = guide_res.get("guidance", {})
                lines = [
                    f"Namaste! Here is the official application guidance for **{g.get('scheme_name', target_scheme_id)}**:\n",
                    f"🏛️ **Nodal Department:** {g.get('nodal_ministry', 'Department of Agriculture')}",
                    f"🌐 **Official Portal:** {g.get('official_portal_url', '')}",
                    f"📞 **Helpline:** {g.get('helpline_number', '1800-180-1551')}\n",
                    "📋 **Required Documents:**"
                ]
                for doc in g.get("required_documents", []):
                    lines.append(f"• {doc}")
                lines.append("\n📝 **Application Steps:**")
                for step in g.get("application_steps", []):
                    lines.append(f"{step}")
                lines.append(f"\n⚠️ *Disclaimer: {g.get('disclaimer', 'The final eligibility decision belongs to the responsible government authority.')}*")
                return ("\n".join(lines), tools_executed, "deterministic-schemes-guidance-agent")

            # General scheme search
            scheme_res = execute_tool("search_government_schemes", {"search": prompt})
            tools_executed.append(ToolExecutionRecord(tool="search_government_schemes", status="SUCCESS", parameters={"search": prompt}, result=scheme_res))
            schemes = scheme_res.get("schemes", [])
            lines = ["Namaste! Here are verified government agricultural schemes matching your inquiry:\n"]
            if not schemes:
                popular = execute_tool("search_government_schemes", {})
                schemes = popular.get("schemes", [])[:3]

            for s in schemes[:4]:
                lines.append(f"• **{s['name']}** ({s['short_name']})")
                lines.append(f"  **Benefit:** {s['financial_benefit']}")
                lines.append(f"  **Official Portal:** {s['official_portal_url']}")
                lines.append(f"  **Helpline:** {s.get('helpline_number', 'N/A')}\n")
            lines.append("💡 *You can ask me 'Am I eligible for PM-KISAN?' or 'How to apply for PMKSY drip irrigation' for personalized guidance.*")
            lines.append("\n⚠️ *Disclaimer: The final eligibility decision belongs to the responsible government authority.*")
            return ("\n".join(lines), tools_executed, "deterministic-schemes-search-agent")

        # 10. Agricultural Services
        if any(w in lower for w in ["agricultural service", "soil testing lab", "seed testing", "kvk", "krishi vigyan kendra", "custom hiring", "agri clinic"]):
            srv_res = execute_tool("search_agricultural_services", {"search": prompt})
            tools_executed.append(ToolExecutionRecord(tool="search_agricultural_services", status="SUCCESS", parameters={"search": prompt}, result=srv_res))
            services = srv_res.get("services", [])
            lines = ["Namaste! Here are official public agricultural services available for farmers:\n"]
            for s in services[:4]:
                lines.append(f"• **{s['title']}** ({s['category']})")
                lines.append(f"  **Provider:** {s['provider']} | **Cost:** {s['cost']}")
                lines.append(f"  **How to Access:** {s['how_to_access']}")
                lines.append(f"  **Contact / Portal:** {s['contact_or_link']}\n")
            return ("\n".join(lines), tools_executed, "deterministic-services-agent")

        # 11. Agricultural Expert Consultation
        if any(w in lower for w in ["expert", "consult", "doctor", "scientist", "agronomist", "pathologist", "appointment", "consultation", "specialist", "book doctor", "book expert"]):
            # Check for consultation history / my bookings
            if any(w in lower for w in ["my consultation", "my booking", "my appointment", "scheduled consultation", "upcoming consultation", "view booking"]):
                cons_res = execute_tool("get_farmer_consultations", {}, user_id=user_id)
                tools_executed.append(ToolExecutionRecord(tool="get_farmer_consultations", status="SUCCESS", parameters={}, result=cons_res))
                consultations = cons_res.get("consultations", [])
                lines = ["Namaste! Here are your agricultural expert consultations on record:\n"]
                if not consultations:
                    lines.append("You currently have no scheduled expert consultations on record.\n"
                                 "You can book a free advisory session with university scientists specializing in Plant Pathology, Agronomy, Entomology, or Organic Farming.")
                else:
                    for c in consultations:
                        lines.append(f"• **{c['expert_name']}** — {c['specialization']}")
                        lines.append(f"  **Date & Slot:** {c['scheduled_date']} at {c['time_slot']} ({c['consultation_type']})")
                        lines.append(f"  **Topic:** {c['topic']} | **Status:** **{c['status']}**")
                        if c.get("meeting_link_or_venue"):
                            lines.append(f"  **Meeting Access:** {c['meeting_link_or_venue']}")
                        lines.append("")
                return ("\n".join(lines), tools_executed, "deterministic-expert-consultations-agent")

            # Check for consultation booking
            if any(w in lower for w in ["book consultation", "schedule consultation", "book appointment", "book slot"]):
                import datetime as dt_mod
                target_date = (dt_mod.date.today() + dt_mod.timedelta(days=1)).isoformat()

                exp_id = "exp-shivananda"
                if any(k in lower for k in ["soil", "nutrient", "fertilizer", "manjunath", "gkvk"]):
                    exp_id = "exp-manjunath"
                elif any(k in lower for k in ["insect", "borer", "pest", "thrips", "geetha"]):
                    exp_id = "exp-geetha"
                elif any(k in lower for k in ["drip", "irrigation", "water", "suresh"]):
                    exp_id = "exp-suresh"
                elif any(k in lower for k in ["organic", "panchagavya", "jeevamrutha", "ramesh"]):
                    exp_id = "exp-ramesh"

                avail_res = execute_tool("get_expert_availability", {"expert_id": exp_id, "date_str": target_date})
                tools_executed.append(ToolExecutionRecord(tool="get_expert_availability", status="SUCCESS", parameters={"expert_id": exp_id, "date_str": target_date}, result=avail_res))

                slots = avail_res.get("availability", {}).get("available_slots", [])
                chosen_slot = slots[0] if slots else "10:00 AM - 11:00 AM"

                book_res = execute_tool("book_expert_consultation", {
                    "expert_id": exp_id,
                    "scheduled_date": target_date,
                    "time_slot": chosen_slot,
                    "topic": "Crop Advisory & Problem Diagnosis",
                    "consultation_type": "VIDEO_CALL"
                }, user_id=user_id)
                tools_executed.append(ToolExecutionRecord(tool="book_expert_consultation", status="SUCCESS" if book_res.get("status") == "success" else "FAILED", parameters={"expert_id": exp_id, "date": target_date, "slot": chosen_slot}, result=book_res))

                if book_res.get("status") == "success":
                    b = book_res.get("booking", {})
                    reply = (
                        f"✅ **Expert Consultation Confirmed!**\n\n"
                        f"• **Expert:** **{b.get('expert_name')}** ({b.get('specialization')})\n"
                        f"• **Scheduled Date:** {b.get('scheduled_date')}\n"
                        f"• **Time Slot:** {b.get('time_slot')}\n"
                        f"• **Mode:** {b.get('consultation_type')}\n"
                        f"• **Consultation Fee:** ₹{b.get('fee_inr', 0.0):.2f} (Free Public Extension)\n"
                        f"• **Meeting Link:** {b.get('meeting_link_or_venue')}\n\n"
                        f"💡 An automated confirmation has been registered under your profile. You can view or cancel this session anytime."
                    )
                    return (reply, tools_executed, "deterministic-expert-booking-agent")
                else:
                    return (f"⚠️ Could not complete booking: {book_res.get('error')}", tools_executed, "deterministic-expert-booking-error")

            # Check for specialist recommendation for problem
            if any(w in lower for w in ["which expert", "who should i consult", "recommend expert", "specialist for", "doctor for my"]):
                rec_res = execute_tool("recommend_experts_for_problem", {"problem_description": prompt})
                tools_executed.append(ToolExecutionRecord(tool="recommend_experts_for_problem", status="SUCCESS", parameters={"problem_description": prompt}, result=rec_res))
                recs = rec_res.get("recommended_experts", [])
                lines = ["Namaste! Based on your crop issue, here are the recommended university specialists:\n"]
                for r in recs[:3]:
                    lines.append(f"• **{r['name']}** — {r['title']}")
                    lines.append(f"  **Specialization:** {r['specialization']}")
                    lines.append(f"  **Institution:** {r['institution']}")
                    lines.append(f"  **Crops:** {', '.join(r['crops_handled'][:4])} | **Languages:** {', '.join(r['languages_spoken'])}\n")
                lines.append("💡 *Would you like me to book a consultation slot with one of these experts?*")
                return ("\n".join(lines), tools_executed, "deterministic-expert-recommend-agent")

            # General expert search
            exp_res = execute_tool("search_agricultural_experts", {"search": prompt})
            tools_executed.append(ToolExecutionRecord(tool="search_agricultural_experts", status="SUCCESS", parameters={"search": prompt}, result=exp_res))
            experts = exp_res.get("experts", [])
            lines = ["Namaste! Here are verified agricultural scientists and advisors available for consultation:\n"]
            for e in experts[:4]:
                lines.append(f"• **{e['name']}** ({e['title']})")
                lines.append(f"  **Specialization:** {e['specialization']}")
                lines.append(f"  **Institution:** {e['institution']}")
                lines.append(f"  **Available Days:** {', '.join(e['available_days'])} | **Fee:** ₹{e['fee_inr']} (Free Extension)")
                lines.append(f"  **Languages:** {', '.join(e['languages_spoken'])}\n")
            lines.append("💡 *To book an appointment, ask: 'Book consultation with Dr. Shivananda for tomato leaf curl virus'.*")
            return ("\n".join(lines), tools_executed, "deterministic-experts-search-agent")


        # 9. Conversational / Explanatory / Follow-up queries (NO FINANCIAL DUMP!)
        if any(w in lower for w in ["simpler", "simple words", "easy words", "explain again", "simplify"]):
            # Look at previous turn
            prev_context = ""
            for msg in reversed(conversation_history):
                if msg.get("role") == "assistant":
                    prev_context = msg.get("content", "")
                    break

            if prev_context:
                simplified = (
                    "Namaste! Here is the simple version for you:\n\n"
                    "1. Protect your crop by identifying the exact problem early.\n"
                    "2. Avoid spraying in strong sunlight or rain — early morning is best.\n"
                    "3. Test your soil regularly to know the exact fertilizer amount needed.\n"
                    "4. Always follow the safe dosage shown on the product bottle.\n\n"
                    "If you would like details on a specific step, please ask!"
                )
                return (simplified, [], "conversational-simplifier")

        # 9. Natural Friendly Greeting or Unrecognized General Query
        greetings = [
            "hello", "hi", "namaste", "namaskar", "vanakkam", "hey", "good morning", "good evening",
            "ನಮಸ್ಕಾರ", "ನಮಸ್ತೆ", "ಹಲೋ", "नमस्ते", "नमस्कार", "నమస్కారం", "வணக்கம்"
        ]

        greeting_templates = {
            "kn": (
                "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ AgriMind AI ಕೃಷಿ ಸಹಾಯಕ.\n\n"
                "ನಿಮ್ಮ ಜಮೀನಿನ ಉತ್ತಮ ನಿರ್ಧಾರಗಳಿಗೆ ಸಹಾಯ ಮಾಡಲು ನಾನು ಸದಾ ಸಿದ್ಧ. ನೀವು ಈ ಕೆಳಗಿನವುಗಳ ಬಗ್ಗೆ ಕೇಳಬಹುದು:\n"
                "• **ಬೆಳೆ ಆರೋಗ್ಯ & ರೋಗಗಳು:** ಎಲೆ ಹಳದಿಯಾಗುವುದು, ಕೀಟಗಳು, ಶಿಲೀಂಧ್ರ ರೋಗಗಳು, ಔಷಧಿ ಸಿಂಪಡಣೆ\n"
                "• **ಬೆಳೆ ಕೈಪಿಡಿಗಳು:** ರಾಗಿ, ಭತ್ತ, ಮೆಕ್ಕೆಜೋಳ, ಟೊಮೇಟೊ ಬೆಳೆಗಳ ಬಿತ್ತನೆ, ಅಂತರ, ನೀರಾವರಿ\n"
                "• **ಗೊಬ್ಬರ & ಪೋಷಕಾಂಶ:** ಎನ್‌ಪಿಕೆ (NPK) ಪ್ರಮಾಣ, ಸಾವಯವ ಗೊಬ್ಬರ, ಮಣ್ಣು ಆರೋಗ್ಯ ಕಾರ್ಡ್\n"
                "• **ಹವಾಮಾನ & ಸಲಹೆಗಳು:** ಮಳೆ ಮುನ್ಸೂಚನೆ, ಸಿಂಪಡಣೆಗೆ ಸೂಕ್ತ ಹವಾಮಾನ\n"
                "• **ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು & ತಜ್ಞರು:** ಪಿಎಂ-ಕಿಸಾನ್, ಹನಿ ನೀರಾವರಿ ಸಬ್ಸಿಡಿ, ಕೃಷಿ ವಿಜ್ಞಾನಿಗಳ ಸಲಹೆ\n\n"
                "ಇಂದು ನಿಮ್ಮ ಬೆಳೆ ಹೇಗಿದೆ? ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?"
            ),
            "hi": (
                "नमस्ते! मैं आपका AgriMind AI कृषि सहायक हूँ।\n\n"
                "खेती के बेहतर फैसलों में आपकी मदद के लिए मैं यहाँ हूँ। आप मुझसे पूछ सकते हैं:\n"
                "• **फसल स्वास्थ्य एवं कीट नियंत्रण:** पत्तियों का पीलापन, रोग, कीटनाशक व छिड़काव\n"
                "• **फसल उत्पादन:** बुवाई का समय, अंतर, सिंचाई व उन्नत किस्में\n"
                "• **खाद एवं उर्वरक:** यूरिया, डीएपी, एनपीके की सही मात्रा और मृदा स्वास्थ्य\n"
                "• **मौसम सलाह:** वर्षा पूर्वानुमान और छिड़काव के लिए उपयुक्त समय\n"
                "• **सरकारी योजनाएँ एवं विशेषज्ञ:** पीएम-किसान, ड्रिप सब्सिडी और कृषि वैज्ञानिकों से सलाह\n\n"
                "आज आपकी फसल कैसी है? मैं आपकी क्या मदद कर सकता हूँ?"
            ),
            "te": (
                "నమస్కారం! నేను మీ AgriMind AI వ్యవసాయ సహాయకుడిని.\n\n"
                "వ్యవసాయంలో సరైన నిర్ణయాలు తీసుకోవడానికి మీకు సహాయం చేయడానికి నేను ఇక్కడ ఉన్నాను. మీరు నన్ను వీటి గురించి అడగవచ్చు:\n"
                "• **పంట ఆరోగ్యం & తెగుళ్లు:** ఆకులు పసుపు రంగు మారడం, పురుగు మందులు, తెగుళ్ల నివారణ\n"
                "• **సాగు పద్ధతులు:** విత్తన మోతాదు, నాట్లు, నీటి యాజమాన్యం\n"
                "• **ఎరువుల నిర్వహణ:** యూరియా, డీఏపీ మోతాదు మరియు సేంద్రియ ఎరువులు\n"
                "• **వాతావరణ సమాచారం:** వర్షపాతం అంచనా మరియు పిచికారీ సూచనలు\n"
                "• **ప్రభుత్వ పథకాలు & నిపుణులు:** పీఎం-కిసాన్, డ్రిప్ సబ్సిడీ మరియు శాస్త్రవేత్తల సలహాలు\n\n"
                "ఈ రోజు మీ పంట ఎలా ఉంది? నేను మీకు ఎలా సహాయపడగలను?"
            ),
            "ta": (
                "வணக்கம்! நான் உங்கள் AgriMind AI வேளாண் உதவியாளர்.\n\n"
                "விவசாயத்தில் சிறந்த முடிவுகளை எடுக்க உங்களுக்கு உதவ நான் தயாராக உள்ளேன். நீங்கள் என்னிடம் கேட்கலாம்:\n"
                "• **பயிர் நலம் & பூச்சி மேலாண்மை:** இலை மஞ்சள் நிறமாதல், பூச்சி தாக்குதல் மற்றும் தடுப்பு முறைகள்\n"
                "• **சாகுபடி வழிகாட்டல்:** விதைப்பு, இடைவெளி, பாசன முறைகள்\n"
                "• **உர மேலாண்மை:** யூரியா, டிஏபி அளவு மற்றும் இயற்கை உரங்கள்\n"
                "• **வானிலை தகவல்:** மழை முன்னறிவிப்பு மற்றும் மருந்து தெளிக்கும் நேரம்\n"
                "• **அரசு திட்டங்கள் & வல்லுநர்கள்:** பிஎம்-கிசான், சொட்டு நீர் மானியம் மற்றும் வேளாண் வல்லுநர் ஆலோசனை\n\n"
                "இன்று உங்கள் பயிர் எப்படி உள்ளது? நான் உங்களுக்கு என்ன உதவி செய்ய வேண்டும்?"
            ),
            "en": (
                "Namaste! I am AgriMind AI, your farming assistant.\n\n"
                "I am here to help you make better farming decisions. You can ask me about:\n"
                "• **Crop Health & Disease:** Leaf yellowing, pests, fungal infections, treatments\n"
                "• **Cultivation Guides:** Sowing, spacing, irrigation for Ragi, Paddy, Maize, etc.\n"
                "• **Fertilizers & Soil:** Nutrient dosages, organic compost, Soil Health Card\n"
                "• **Weather & Advisories:** Rainfall forecast, safe spraying windows\n"
                "• **Government Schemes & Experts:** PM-KISAN, micro irrigation subsidies, and scientist consultation\n\n"
                "How is your field doing today? How can I help?"
            )
        }

        general_refusal_templates = {
            "kn": (
                "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ AgriMind AI ಕೃಷಿ ಸಹಾಯಕ.\n\n"
                "ನಾನು ಬೆಳೆ ಆರೋಗ್ಯ, ಕೀಟ ನಿಯಂತ್ರಣ, ಗೊಬ್ಬರದ ಪ್ರಮಾಣ, ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ, ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಮತ್ತು ಕೃಷಿ ನಿರ್ವಹಣೆಯಲ್ಲಿ ಪರಿಣತಿ ಹೊಂದಿದ್ದೇನೆ. "
                "ದಯವಿಟ್ಟು ನಿಮ್ಮ ಬೆಳೆ, ಜಮೀನು ಅಥವಾ ಕೃಷಿ ಸಂಬಂಧಿತ ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಿ, ನಿಮಗೆ ಸಂತೋಷದಿಂದ ಮಾರ್ಗದರ್ಶನ ನೀಡುತ್ತೇನೆ."
            ),
            "hi": (
                "नमस्ते! मैं आपका AgriMind AI कृषि सहायक हूँ।\n\n"
                "मैं फसल स्वास्थ्य, कीट नियंत्रण, खाद प्रबंधन, मौसम सलाह और कृषि योजनाओं में विशेषज्ञता रखता हूँ। "
                "कृपया अपनी फसल, मिट्टी या खेती से संबंधित प्रश्न पूछें, मुझे आपकी सहायता करने में खुशी होगी।"
            ),
            "te": (
                "నమస్కారం! నేను మీ AgriMind AI వ్యవసాయ సహాయకుడిని.\n\n"
                "నేను పంట ఆరోగ్యం, పురుగుల నివారణ, ఎరువుల నిర్వహణ, వాతావరణ సమాచారం మరియు వ్యవసాయ పథకాలలో ప్రత్యేకత కలిగి ఉన్నాను. "
                "దయచేసి మీ పంట, నేల లేదా వ్యవసాయ కార్యకలాపాలకు సంబంధించిన ప్రశ్నను అడగండి, మీకు మార్గదర్శనం చేయడానికి సంతోషిస్తాను."
            ),
            "ta": (
                "வணக்கம்! நான் உங்கள் AgriMind AI வேளாண் உதவியாளர்.\n\n"
                "பயிர் பாதுகாப்பு, உர மேலாண்மை, பூச்சி கட்டுப்பாடு, வானிலை எச்சரிக்கைகள் மற்றும் அரசு திட்டங்கள் குறித்து நான் உங்களுக்கு வழிகாட்டுகிறேன். "
                "தயவுசெய்து உங்கள் பயிர், மண் அல்லது விவசாயம் தொடர்பான கேள்விகளைக் கேளுங்கள், உங்களுக்கு உதவ மகிழ்ச்சியடைகிறேன்."
            ),
            "en": (
                "Namaste! I am your AgriMind AI agricultural assistant.\n\n"
                "I specialize in farming guidance, crop health, pest control, weather advisories, "
                "and farm planning. Please ask your question related to your crops, soil, or farm operations, "
                "and I will be glad to assist you."
            )
        }

        if any(lower.strip().startswith(g) for g in greetings) or len(lower.split()) <= 2:
            reply = greeting_templates.get(language, greeting_templates["en"])
            return (reply, [], "conversational-greeting")

        # Unrecognized general query - polite agricultural guidance refusal in farmer's language
        reply = general_refusal_templates.get(language, general_refusal_templates["en"])
        return (reply, [], "conversational-general")


# Singleton instance
gemini_service = AgenticAssistantService()
