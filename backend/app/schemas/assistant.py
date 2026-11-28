import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field

class ToolExecutionRecord(BaseModel):
    tool: str = Field(..., description="Name of the executed tool")
    status: str = Field(default="SUCCESS", description="Execution status: SUCCESS or FAILED")
    parameters: Optional[Dict[str, Any]] = Field(default=None, description="Input arguments passed to the tool")
    result: Optional[Dict[str, Any]] = Field(default=None, description="Structured result returned by the tool")

class AssistantChatRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=2000, description="Farmer natural language query")
    conversation_id: Optional[str] = Field(default=None, description="Active session conversation UUID")
    farm_id: Optional[str] = Field(default=None, description="Optional associated farm UUID for plot-level context")
    user_id: Optional[str] = Field(default=None, description="Optional user identification for memory scoping")
    language: Optional[str] = Field(default="en", description="Target conversation language: en, kn, hi, te, ta")
    input_mode: Optional[str] = Field(default="text", description="Input mode: text or voice")

class AssistantMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    role: str = Field(..., description="Message role: 'user' or 'assistant'")
    content: str = Field(..., description="Text content of the message")
    tools_executed: Optional[List[ToolExecutionRecord]] = Field(default_factory=list)
    citations: Optional[List[Dict[str, Any]]] = Field(default_factory=list)
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class AssistantChatData(BaseModel):
    conversation_id: str
    reply: str
    speech_text: Optional[str] = Field(default=None, description="Clean conversational speech version of reply without markdown or symbols")
    language: str = Field(default="en", description="Response language")
    input_mode: str = Field(default="text", description="Input method used: text or voice")
    tools_executed: List[ToolExecutionRecord] = Field(default_factory=list)
    citations: Optional[List[Dict[str, Any]]] = Field(default_factory=list)
    provider: str = Field(..., description="Inference engine: 'google-gemini' or 'gemini-agent-fallback'")
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class AssistantChatResponse(BaseModel):
    success: bool = True
    data: AssistantChatData
    message: str = "Assistant turn completed"

class ConversationHistoryResponse(BaseModel):
    success: bool = True
    conversation_id: str
    title: Optional[str] = None
    messages: List[AssistantMessage]
    total_messages: int

class ConversationCreateRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=255, description="Initial conversation title")

class ConversationUpdateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255, description="New title for the conversation")

class ConversationSummary(BaseModel):
    id: str
    title: str
    created_at: str
    updated_at: str
    message_count: int

class ConversationListResponse(BaseModel):
    success: bool = True
    conversations: List[ConversationSummary]
    total: int
