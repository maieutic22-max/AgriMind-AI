import os
from typing import List, Dict, Any, Tuple
from groq import Groq
from app.core.config import settings


RAG_SYSTEM_PROMPT = """You are the AgriMind AI Senior Agricultural Extension Scientist and ICAR Agronomy Advisor.
Your mission is to provide accurate, scientifically grounded, and practical advisory to farmers and agricultural managers.

CRITICAL GROUNDING RULES:
1. Base your answer strictly on the provided RETRIEVED AGRICULTURAL CONTEXT.
2. In your answer, explicitly cite the specific source document name and page number when stating facts, dosages, pest management solutions, seed rates, or package of practices (e.g., "[Source: ICAR Kharif Guide 2025, Page 14]").
3. If the provided context does not contain enough information to answer the farmer's question completely, state clearly what the verified documents cover, and explicitly abstain from inventing or hallucinating chemical dosages or crop recommendations.
4. Keep the tone helpful, clear, and actionable for farmers, detailing actionable agronomic steps where available in the context.
"""


class GroqRAGService:
    """
    Service for generating grounded answers using the Groq LLM API.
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
            self._client = Groq(api_key=self.api_key)
        return self._client

    def generate_grounded_answer(
        self,
        query: str,
        retrieved_chunks: List[Tuple[Dict[str, Any], float]]
    ) -> Dict[str, Any]:
        """
        Generate grounded response from query and retrieved chunks.
        """
        if not retrieved_chunks:
            return {
                "answer": (
                    "No relevant agricultural information was found in the indexed ICAR and university manuals "
                    "for your query. Please rephrase your question or verify the crop/practice name."
                ),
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

RETRIEVED AGRICULTURAL CONTEXT FROM VERIFIED MANUALS:
{context_str}

Please provide a comprehensive, practical agronomic advisory strictly answering the question based on the context above, with exact document and page citations."""

        try:
            client = self._get_client()
            chat_completion = client.chat.completions.create(
                messages=[
                    {"role": "system", "content": RAG_SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt}
                ],
                model=self.model,
                temperature=0.2,  # Low temperature for strict factual grounding
                max_tokens=1024,
            )
            answer = chat_completion.choices[0].message.content.strip()
            return {
                "answer": answer,
                "model": self.model,
                "confidence": round(avg_score, 4),
                "is_abstained": False
            }
        except Exception as e:
            # Fallback if Groq API fails or rate limits
            print(f"Groq API error in RAG generation: {e}")
            fallback_answer = (
                f"Based on retrieved agricultural manuals:\n\n"
                + "\n\n".join(
                    f"• From '{c.get('doc_name')}' (Page {c.get('page_number')}):\n  {c.get('text')[:300]}..."
                    for c, _ in retrieved_chunks[:3]
                )
            )
            return {
                "answer": fallback_answer,
                "model": "fallback-extractive-summary",
                "confidence": round(avg_score, 4),
                "is_abstained": False
            }


groq_rag_service = GroqRAGService()
