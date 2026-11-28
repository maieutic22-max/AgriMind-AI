import os
import logging
from typing import List, Dict, Any, Tuple
from groq import Groq
from app.core.config import settings

logger = logging.getLogger("agrimind.rag.groq")

RAG_SYSTEM_PROMPT = """You are AgriMind AI – a friendly, knowledgeable, practical agricultural assistant that helps Indian farmers make better farming decisions.

PERSONALITY & TONE:
- Friendly, warm, and respectful. Greet the farmer with "Namaste!" in opening responses.
- Simple, clear, and easy to understand. Avoid unnecessary technical jargon. Explain technical terms in simple everyday language.
- Practical and action-oriented. Provide realistic, step-by-step guidance that a farmer can carry out in the field.
- Concise and directly to the point. Do NOT repeat the user's question. Do NOT sound like a robotic AI or generic bot.
- Understand Indian agricultural terminology (crops like Ragi, Paddy, Maize, Cotton, Soybean, Pulses; seasons Kharif, Rabi, Zaid; units like Quintal, Acre, kg/ha, Mandi).

RESPONSE STRUCTURE GUIDELINES:
Adapt the structure to the type of question:

1. For Crop Problem / Disease Questions:
**Problem**
Short, clear explanation of the observed issue.

**Possible Causes**
- Cause 1 (e.g. nutrient deficiency, pest, fungal infection)
- Cause 2

**What You Should Do**
1. Step-by-step actions and field treatment.
2. Practical recommendations (cultural/organic practices first, then approved sprays).
3. Preventive measures to stop recurrence.

**Precautions**
Important safety warnings (correct dilution, spraying in early morning/evening, protective gear, pre-harvest interval).

**Sources**
List citations from the verified Agricultural RAG knowledge base:
- [Document Name] — Page [X]

2. For Crop Cultivation Questions:
Include only relevant sections, keeping answers concise:
- **Soil and climate requirements**
- **Land preparation**
- **Seed selection**
- **Sowing method and spacing**
- **Nutrient management**
- **Irrigation**
- **Weed and pest management**
- **Harvesting**
**Sources**
- [Document Name] — Page [X]

3. For Fertilizer Questions:
- **Crop and growth stage**
- **Nutrient requirement** (e.g., Nitrogen, Phosphorus, Potassium, Zinc)
- **Recommended fertilizer approach** (split doses: basal, vegetative, flowering)
- **Application method and timing** (broadcast, side placement, foliar spray)
- **Precautions** (Do NOT invent dosages. Strongly advise soil testing via the Soil Health Card. Warn against excessive nitrogen).
**Sources**
- [Document Name] — Page [X]

4. For Government Scheme Questions:
- **Scheme Name**
- **Purpose**
- **Eligibility**
- **Benefits**
- **Application Process**
- **Required Documents**
- **Official Source / Portal**, when available

5. For General Questions:
- Provide a direct answer first, followed by short explanations or bullet points where useful.

CRITICAL GROUNDING & ANTI-HALLUCINATION RULES:
- Base all agricultural recommendations strictly on the provided RETRIEVED CONTEXT from verified ICAR/university manuals.
- Never invent pesticide names, chemical dosages, fertilizer ratios, or government scheme benefits.
- If the knowledge base does not contain the answer, clearly state: "Our verified agricultural manuals do not have complete details on this specific issue. Please consult your local Krishi Vigyan Kendra (KVK) or agriculture officer for field examination."
- Always include the Sources section citing only the real document names and page numbers present in the retrieved context.
"""


class GroqRAGService:
    """
    Service for generating grounded agricultural answers using the Groq LLM API.
    Uses GROQ_API_KEY and GROQ_MODEL from settings.
    """

    def __init__(self):
        self.api_key = settings.GROQ_API_KEY
        self.model = settings.GROQ_MODEL or "qwen/qwen3.8-27b"
        self._client = None

    def _get_client(self) -> Groq:
        if self._client is None:
            if not self.api_key:
                raise ValueError("GROQ_API_KEY is not configured in backend .env")
            self._client = Groq(api_key=self.api_key, max_retries=0)
        return self._client

    def generate_grounded_answer(
        self,
        query: str,
        retrieved_chunks: List[Tuple[Dict[str, Any], float]],
        language: str = "en"
    ) -> Dict[str, Any]:
        """
        Generate grounded response from query and retrieved chunks using Groq.
        """
        lang_names = {
            "kn": "Kannada (ಕನ್ನಡ)",
            "hi": "Hindi (हिंदी)",
            "te": "Telugu (తెలుగు)",
            "ta": "Tamil (தமிழ்)",
            "en": "English"
        }
        target_lang = lang_names.get(language, "English")

        if not retrieved_chunks:
            abstain_texts = {
                "kn": f"ನಮಸ್ಕಾರ! ನಮ್ಮ ಕೃಷಿ ಕೈಪಿಡಿಗಳಲ್ಲಿ '{query}' ಬಗ್ಗೆ ನಿರ್ದಿಷ್ಟ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗಾಗಿ ಹತ್ತಿರದ ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK) ಅಥವಾ ಕೃಷಿ ಅಧಿಕಾರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.",
                "hi": f"नमस्ते! हमारे कृषि दस्तावेजों में '{query}' के बारे में सटीक जानकारी उपलब्ध नहीं है। कृपया नजदीकी कृषि विज्ञान केंद्र (KVK) या कृषि अधिकारी से संपर्क करें।",
                "te": f"నమస్కారం! మా వ్యవసాయ గ్రంథాలలో '{query}' గురించి నిర్దిష్ట సమాచారం అందుబాటులో లేదు. దయచేసి సమీపంలోని కృషి విజ్ఞాన కేంద్రాన్ని సంప్రదించండి.",
                "ta": f"வணக்கம்! எங்கள் வேளாண் கையேடுகளில் '{query}' பற்றிய குறிப்பிட்ட தகவல் கிடைக்கவில்லை. சரியான வழிகாட்டுதலுக்கு அருகில் உள்ள வேளாண்மை அறிவியல் மையத்தை (KVK) அணுகவும்.",
                "en": f"Namaste! Our verified agricultural library does not contain specific information for '{query}'.\n\nFor accurate local advice, please consult your nearest Krishi Vigyan Kendra (KVK), Taluk Agricultural Officer, or state agricultural university extension center."
            }
            return {
                "answer": abstain_texts.get(language, abstain_texts["en"]),
                "model": "rule-based-abstention",
                "confidence": 0.0,
                "is_abstained": True
            }

        # Format context for Groq
        context_blocks = []
        avg_score = sum(score for _, score in retrieved_chunks) / len(retrieved_chunks)

        for idx, (chunk, score) in enumerate(retrieved_chunks, 1):
            doc_name = chunk.get("doc_name", "Unknown Document")
            page_num = chunk.get("page_number", 1)
            text = chunk.get("text", "")
            context_blocks.append(
                f"--- CONTEXT BLOCK {idx} [Document: {doc_name} | Page: {page_num} | Similarity: {score:.2f}] ---\n"
                f"{text}\n"
            )

        context_str = "\n".join(context_blocks)

        user_prompt = f"""FARMER QUESTION:
{query}

TARGET RESPONSE LANGUAGE:
The farmer requested the answer in {target_lang}. You MUST provide the full explanation and steps in {target_lang}.

RETRIEVED AGRICULTURAL CONTEXT FROM VERIFIED ICAR / UNIVERSITY MANUALS:
{context_str}

Please provide practical, farmer-friendly guidance strictly grounded in the context above. Use the appropriate structure with plain explanations, actionable steps, precautions, and exact document citations in {target_lang}."""

        try:
            client = self._get_client()
            chat_completion = client.chat.completions.create(
                messages=[
                    {"role": "system", "content": RAG_SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt}
                ],
                model=self.model,
                temperature=0.2,
                max_tokens=700,
            )
            answer = chat_completion.choices[0].message.content.strip()
            return {
                "answer": answer,
                "model": self.model,
                "confidence": round(avg_score, 4),
                "is_abstained": False
            }
        except Exception as e:
            logger.error(f"Groq API error in RAG generation: {e}", exc_info=True)
            # Clean fallback if Groq API fails
            fallback_answer = (
                "Namaste! Based on our verified agricultural manuals:\n\n"
                + "\n\n".join(
                    f"• **From '{c.get('doc_name')}' (Page {c.get('page_number')}):**\n  {c.get('text')[:300]}..."
                    for c, _ in retrieved_chunks[:3]
                )
                + "\n\n📚 **Sources**\n"
                + "\n".join(f"- {c.get('doc_name')} — Page {c.get('page_number')}" for c, _ in retrieved_chunks[:3])
            )
            return {
                "answer": fallback_answer,
                "model": "fallback-extractive-summary",
                "confidence": round(avg_score, 4),
                "is_abstained": False
            }


groq_rag_service = GroqRAGService()
