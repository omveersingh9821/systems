"""API schemas for persisted AI conversations."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class ConversationMessage(BaseModel):
    role: str
    content: str
    sources: list[dict] = Field(default_factory=list)
    model: Optional[str] = None
    created_at: datetime


class ConversationSummary(BaseModel):
    conversation_id: str
    title: str
    message_count: int
    created_at: datetime
    updated_at: datetime


class ConversationDetail(ConversationSummary):
    messages: list[ConversationMessage]


class ConversationListResponse(BaseModel):
    conversations: list[ConversationSummary]
    total: int
