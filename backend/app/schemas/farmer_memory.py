"""
Pydantic Schemas for Farmer Memory (Member 4 - D29).
"""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class MemoryItem(BaseModel):
    id: str
    user_id: str
    category: str
    key: str
    value: str
    source_conversation_id: Optional[str] = None
    confidence: float = 1.0
    verification_status: str = "VERIFIED"
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class MemoryCreateRequest(BaseModel):
    category: str = Field(..., description="Category: farm_details, crop_details, farming_preferences, etc.")
    key: str = Field(..., min_length=1, max_length=100, description="Memory key: land_area, cultivated_crops, etc.")
    value: str = Field(..., min_length=1, description="Memory value: 2 acres, Tomato, etc.")
    source_conversation_id: Optional[str] = None


class MemoryUpdateRequest(BaseModel):
    value: str = Field(..., min_length=1, description="Updated memory value")
    category: Optional[str] = None


class MemoryListResponse(BaseModel):
    success: bool = True
    memories: List[MemoryItem]
    total: int
    categories: Dict[str, List[MemoryItem]] = Field(default_factory=dict)


class MemorySettings(BaseModel):
    user_id: str
    auto_memory_enabled: bool = True
    updated_at: Optional[str] = None


class MemorySettingsUpdate(BaseModel):
    auto_memory_enabled: bool
