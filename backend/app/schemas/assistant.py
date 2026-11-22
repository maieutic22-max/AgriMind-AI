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

class AssistantMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    role: str = Field(..., description="Message role: 'user' or 'assistant'")
    content: str = Field(..., description="Text content of the message")
    tools_executed: Optional[List[ToolExecutionRecord]] = Field(default_factory=list)
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class AssistantChatData(BaseModel):
    conversation_id: str
    reply: str
    tools_executed: List[ToolExecutionRecord] = Field(default_factory=list)
    provider: str = Field(..., description="Inference engine: 'google-gemini' or 'gemini-agent-fallback'")
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class AssistantChatResponse(BaseModel):
    success: bool = True
    data: AssistantChatData
    message: str = "Assistant turn completed"

class ConversationHistoryResponse(BaseModel):
    success: bool = True
    conversation_id: str
    messages: List[AssistantMessage]
    total_messages: int
