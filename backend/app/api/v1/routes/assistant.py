"""
FastAPI Routes for Central Agentic AI Assistant (Member 4 - D27/D28).

Endpoints:
- POST   /api/v1/assistant/chat: Executes agentic chat turn with tool dispatch.
- GET    /api/v1/assistant/conversations: Lists persistent conversations.
- POST   /api/v1/assistant/conversations: Creates a new conversation.
- GET    /api/v1/assistant/conversations/{conversation_id}: Retrieves complete message history.
- PATCH  /api/v1/assistant/conversations/{conversation_id}: Renames conversation title.
- DELETE /api/v1/assistant/conversations/{conversation_id}: Deletes conversation and history.
- GET    /api/v1/assistant/history/{conversation_id}: Backward-compatible history retrieval.
- POST   /api/v1/assistant/reset: Clears session history.
"""

from typing import Optional, List
from fastapi import APIRouter, Depends, Header, Query, HTTPException, status

from app.schemas.assistant import (
    AssistantChatRequest,
    AssistantChatResponse,
    ConversationHistoryResponse,
    ConversationCreateRequest,
    ConversationUpdateRequest,
    ConversationSummary,
    ConversationListResponse
)
from app.schemas.farmer_memory import (
    MemoryItem,
    MemoryCreateRequest,
    MemoryUpdateRequest,
    MemoryListResponse,
    MemorySettings,
    MemorySettingsUpdate
)
from app.modules.ai_assistant.assistant_service import assistant_service
from app.modules.ai_assistant.memory_service import memory_service
from app.core.security import decode_access_token

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])


def get_optional_current_user_id(
    authorization: Optional[str] = Header(None),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id")
) -> Optional[str]:
    """
    Extracts authenticated user_id from Bearer token or X-User-Id header if provided.
    Does not reject unauthenticated exploratory requests for developer/farmer convenience.
    """
    if x_user_id:
        return x_user_id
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
    - Persists conversation & messages in database
    - Evaluates intent and executes native tools over agricultural records
    - Synthesizes grounded farming guidance
    - Returns structured reply, tools executed, and session conversation_id
    """
    effective_user_id = payload.user_id or user_id or "default-farmer"
    chat_data = assistant_service.process_chat_turn(
        prompt=payload.prompt,
        conversation_id=payload.conversation_id,
        farm_id=payload.farm_id,
        user_id=effective_user_id,
        language=payload.language or "en",
        input_mode=payload.input_mode or "text"
    )

    return AssistantChatResponse(
        success=True,
        data=chat_data,
        message="Assistant turn completed successfully"
    )


@router.get(
    "/conversations",
    response_model=ConversationListResponse,
    summary="List Stored Conversations (ChatGPT-style Sidebar)"
)
def list_conversations(
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Retrieves all stored conversations in chronological order (most recently updated first).
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    conversations = assistant_service.list_conversations(user_id=effective_user_id)
    return ConversationListResponse(
        success=True,
        conversations=conversations,
        total=len(conversations)
    )


@router.post(
    "/conversations",
    response_model=ConversationSummary,
    summary="Create New Conversation Session",
    status_code=status.HTTP_201_CREATED
)
def create_conversation(
    payload: Optional[ConversationCreateRequest] = None,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Explicitly starts a new conversation session.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    title = payload.title if payload else None
    return assistant_service.create_conversation(title=title, user_id=effective_user_id)


@router.get(
    "/conversations/{conversation_id}",
    response_model=ConversationHistoryResponse,
    summary="Retrieve Full Conversation & Message History"
)
def get_conversation_details(conversation_id: str):
    """
    Loads all messages, citations, and metadata for a specific conversation session.
    """
    title, messages = assistant_service.get_conversation_history(conversation_id)
    return ConversationHistoryResponse(
        success=True,
        conversation_id=conversation_id,
        title=title,
        messages=messages,
        total_messages=len(messages)
    )


@router.patch(
    "/conversations/{conversation_id}",
    summary="Rename Conversation Title"
)
def rename_conversation(
    conversation_id: str,
    payload: ConversationUpdateRequest
):
    """
    Updates the display title of an existing conversation.
    """
    success = assistant_service.rename_conversation(conversation_id, payload.title)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Conversation '{conversation_id}' not found or could not be updated."
        )
    return {
        "success": True,
        "conversation_id": conversation_id,
        "title": payload.title.strip(),
        "message": "Conversation renamed successfully"
    }


@router.delete(
    "/conversations/{conversation_id}",
    summary="Delete Conversation and History"
)
def delete_conversation(conversation_id: str):
    """
    Permanently deletes a conversation and all its messages.
    """
    success = assistant_service.delete_conversation(conversation_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Conversation '{conversation_id}' not found."
        )
    return {
        "success": True,
        "conversation_id": conversation_id,
        "message": "Conversation deleted successfully"
    }


@router.get(
    "/history/{conversation_id}",
    response_model=ConversationHistoryResponse,
    summary="Retrieve Conversation Session History (Backward-compatible)"
)
def get_history(conversation_id: str):
    """
    Retrieves all past user and assistant messages for a given session.
    """
    title, messages = assistant_service.get_conversation_history(conversation_id)
    return ConversationHistoryResponse(
        success=True,
        conversation_id=conversation_id,
        title=title,
        messages=messages,
        total_messages=len(messages)
    )


@router.post(
    "/reset",
    summary="Reset Conversation Context"
)
def reset_session(conversation_id: str):
    """
    Clears the context and records for a conversation session.
    """
    cleared = assistant_service.reset_conversation(conversation_id)
    return {
        "success": True,
        "conversation_id": conversation_id,
        "cleared": cleared,
        "message": "Conversation context cleared"
    }


# ---------------------------------------------------------------------------
# Farmer Memory Endpoints (Member 4 - D29)
# ---------------------------------------------------------------------------

@router.get(
    "/memory",
    response_model=MemoryListResponse,
    summary="List Saved Farmer Memories"
)
def list_farmer_memories(
    category: Optional[str] = None,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Retrieves all persistent memories for the authorized farmer,
    grouped by category (farm_details, crop_details, farming_preferences, agricultural_history).
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    memories = memory_service.get_memories(effective_user_id, category=category)

    # Group by category for farmer-friendly UI
    grouped: dict = {}
    for m in memories:
        grouped.setdefault(m.category, []).append(m)

    return MemoryListResponse(
        success=True,
        memories=memories,
        total=len(memories),
        categories=grouped
    )


@router.post(
    "/memory",
    response_model=MemoryItem,
    summary="Manually Save or Update a Farmer Memory"
)
def create_farmer_memory(
    payload: MemoryCreateRequest,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Allows a farmer or administrator to record a specific agricultural detail.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    mem = memory_service.upsert_memory(
        user_id=effective_user_id,
        category=payload.category,
        key=payload.key,
        value=payload.value,
        source_conversation_id=payload.source_conversation_id,
        verification_status="USER_MANUAL"
    )
    if not mem:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to save memory. Please ensure key and value are provided."
        )
    return mem


@router.put(
    "/memory/{memory_id}",
    response_model=MemoryItem,
    summary="Update an Existing Farmer Memory"
)
def update_farmer_memory(
    memory_id: str,
    payload: MemoryUpdateRequest,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Updates the value or category of an existing farmer memory.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    existing = memory_service.get_memory_by_id(effective_user_id, memory_id)
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Memory '{memory_id}' not found for current farmer."
        )

    updated = memory_service.upsert_memory(
        user_id=effective_user_id,
        category=payload.category or existing.category,
        key=existing.key,
        value=payload.value,
        verification_status="USER_CORRECTED"
    )
    return updated


@router.delete(
    "/memory/{memory_id}",
    summary="Delete an Individual Farmer Memory"
)
def delete_farmer_memory(
    memory_id: str,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Permanently deletes a single memory item.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    success = memory_service.delete_memory(effective_user_id, memory_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Memory '{memory_id}' not found or could not be deleted."
        )
    return {
        "success": True,
        "memory_id": memory_id,
        "message": "Memory deleted successfully"
    }


@router.delete(
    "/memory",
    summary="Clear All Farmer Memories"
)
def clear_all_farmer_memories(
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Permanently clears all memories for the current farmer.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    count = memory_service.clear_all_memories(effective_user_id)
    return {
        "success": True,
        "cleared_count": count,
        "message": f"Successfully cleared {count} memories."
    }


@router.get(
    "/memory/settings",
    response_model=MemorySettings,
    summary="Get Farmer Memory Settings"
)
def get_farmer_memory_settings(
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Returns automatic memory collection preferences.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    return memory_service.get_settings(effective_user_id)


@router.patch(
    "/memory/settings",
    response_model=MemorySettings,
    summary="Update Farmer Memory Settings"
)
def update_farmer_memory_settings(
    payload: MemorySettingsUpdate,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_current_user_id)
):
    """
    Enables or disables automatic extraction of agricultural memories from chats.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    return memory_service.update_settings(effective_user_id, payload.auto_memory_enabled)
    """
    Enables or disables automatic extraction of agricultural memories from chats.
    """
    effective_user_id = user_id or "default-farmer"
    return memory_service.update_settings(effective_user_id, payload.auto_memory_enabled)

