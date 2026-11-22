"""
FastAPI Routes for Central Agentic AI Assistant (Member 4 - D27).

Endpoints:
- POST /api/v1/assistant/chat: Executes agentic chat turn with tool dispatch.
- GET  /api/v1/assistant/history/{conversation_id}: Retrieves multi-turn messages.
- POST /api/v1/assistant/reset: Clears session history.
"""

from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status

from app.schemas.assistant import (
    AssistantChatRequest,
    AssistantChatResponse,
    ConversationHistoryResponse
)
from app.modules.ai_assistant.assistant_service import assistant_service
from app.core.security import decode_access_token

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])

def get_optional_current_user_id(authorization: Optional[str] = Header(None)) -> Optional[str]:
    """
    Extracts authenticated user_id from Bearer token if provided.
    Does not reject unauthenticated exploratory requests for developer convenience.
    """
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ")[1]
    payload = decode_access_token(token)
    if payload:
        return payload.get("sub")
    return None


@router.post(
    "/chat",
    response_model=AssistantChatResponse,
    summary="Agentic AI Chat Turn with Tool Calling",
    status_code=status.HTTP_200_OK
)
def chat_turn(
    payload: AssistantChatRequest,
    user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Central Agentic AI Assistant entry point:
    - Parses natural language query
    - Evaluates intent and executes native tools over agricultural records
    - Synthesizes grounded farming guidance
    - Returns structured reply, tools executed, and session conversation_id
    """
    chat_data = assistant_service.process_chat_turn(
        prompt=payload.prompt,
        conversation_id=payload.conversation_id,
        farm_id=payload.farm_id,
        user_id=user_id
    )

    return AssistantChatResponse(
        success=True,
        data=chat_data,
        message="Assistant turn completed successfully"
    )


@router.get(
    "/history/{conversation_id}",
    response_model=ConversationHistoryResponse,
    summary="Retrieve Conversation Session History"
)
def get_history(conversation_id: str):
    """
    Retrieves all past user and assistant messages for a given session.
    """
    messages = assistant_service.get_session_history(conversation_id)
    return ConversationHistoryResponse(
        success=True,
        conversation_id=conversation_id,
        messages=messages,
        total_messages=len(messages)
    )


@router.post(
    "/reset",
    summary="Reset Conversation Context"
)
def reset_session(conversation_id: str):
    """
    Clears the in-memory context for a conversation session.
    """
    cleared = assistant_service.reset_conversation(conversation_id)
    return {
        "success": True,
        "conversation_id": conversation_id,
        "cleared": cleared,
        "message": "Conversation context cleared"
    }
