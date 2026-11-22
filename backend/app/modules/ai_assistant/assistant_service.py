"""
Assistant Session Manager & Coordinator (Member 4 - D27).

Maintains session-based multi-turn conversation context, coordinates with
AgenticGeminiService, and formats structured message history.
"""

import uuid
import logging
from typing import Dict, List, Optional
from datetime import datetime, timezone

from app.schemas.assistant import (
    AssistantMessage,
    AssistantChatData,
    ToolExecutionRecord
)
from app.modules.ai_assistant.gemini_service import gemini_service

logger = logging.getLogger("agrimind.ai_assistant.service")

class AssistantService:
    def __init__(self):
        # In-memory session store: conversation_id -> list of AssistantMessage
        self._sessions: Dict[str, List[AssistantMessage]] = {}

    def get_or_create_conversation_id(self, conv_id: Optional[str] = None) -> str:
        """Returns valid conversation_id or generates a new UUID."""
        if conv_id and conv_id.strip():
            return conv_id
        return str(uuid.uuid4())

    def get_session_history(self, conversation_id: str) -> List[AssistantMessage]:
        """Returns message history for a given conversation."""
        return self._sessions.get(conversation_id, [])

    def process_chat_turn(
        self,
        prompt: str,
        conversation_id: Optional[str] = None,
        farm_id: Optional[str] = None,
        user_id: Optional[str] = None
    ) -> AssistantChatData:
        """
        Processes a single chat turn:
        1. Validates or initializes conversation_id
        2. Records incoming user message
        3. Retrieves recent conversation context
        4. Invokes AgenticGeminiService to run LLM reasoning and tool calls
        5. Records assistant message with executed tools
        6. Returns structured AssistantChatData
        """
        active_conv_id = self.get_or_create_conversation_id(conversation_id)
        if active_conv_id not in self._sessions:
            self._sessions[active_conv_id] = []

        now_str = datetime.now(timezone.utc).isoformat()

        # 1. Store user message in session history
        user_msg = AssistantMessage(
            id=str(uuid.uuid4()),
            role="user",
            content=prompt,
            tools_executed=[],
            created_at=now_str
        )
        self._sessions[active_conv_id].append(user_msg)

        # 2. Format history for LLM
        history_dicts = [
            {"role": m.role, "content": m.content}
            for m in self._sessions[active_conv_id][:-1]  # Exclude current prompt
        ]

        # 3. Execute reasoning and tool calling loop
        reply_text, tools_executed, provider = gemini_service.run_turn(
            prompt=prompt,
            conversation_history=history_dicts,
            farm_id=farm_id
        )

        # 4. Store assistant message in session history
        asst_msg = AssistantMessage(
            id=str(uuid.uuid4()),
            role="assistant",
            content=reply_text,
            tools_executed=tools_executed,
            created_at=datetime.now(timezone.utc).isoformat()
        )
        self._sessions[active_conv_id].append(asst_msg)

        logger.info(
            f"Chat turn completed for conv '{active_conv_id}': "
            f"{len(tools_executed)} tools executed via {provider}."
        )

        return AssistantChatData(
            conversation_id=active_conv_id,
            reply=reply_text,
            tools_executed=tools_executed,
            provider=provider,
            created_at=asst_msg.created_at
        )

    def reset_conversation(self, conversation_id: str) -> bool:
        """Clears memory for a specific conversation session."""
        if conversation_id in self._sessions:
            del self._sessions[conversation_id]
            return True
        return False


# Singleton instance
assistant_service = AssistantService()
