from datetime import datetime, timezone
from enum import StrEnum
from typing import Any, Literal
from uuid import uuid4
from pydantic import BaseModel, Field


class AgentStatus(StrEnum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    MAX_ITERATIONS = "MAX_ITERATIONS"


class AgentEventStatus(StrEnum):
    STARTED = "STARTED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class AgentMessage(BaseModel):
    role: Literal["system", "user", "assistant", "tool"]
    content: str = ""
    tool_call_id: str | None = None
    name: str | None = None
    tool_calls: list[dict[str, Any]] | None = None


class AgentToolCall(BaseModel):
    id: str
    tool_name: str
    arguments: dict[str, Any]
    status: AgentEventStatus = AgentEventStatus.STARTED
    started_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    completed_at: datetime | None = None
    duration_ms: float | None = None
    result_summary: str | None = None
    error: str | None = None


class AgentExecutionEvent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    request_id: str
    step_number: int
    iteration: int
    type: str
    status: AgentEventStatus
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    duration_ms: float | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class AgentState(BaseModel):
    request_id: str = Field(default_factory=lambda: str(uuid4()))
    conversation_id: str | None = None
    status: AgentStatus = AgentStatus.PENDING
    current_iteration: int = 0
    max_iterations: int
    messages: list[AgentMessage] = Field(default_factory=list)
    tool_calls: list[AgentToolCall] = Field(default_factory=list)
    events: list[AgentExecutionEvent] = Field(default_factory=list)
    answer: str | None = None
    model: str | None = None
    termination_reason: str | None = None


class AgentRunRequest(BaseModel):
    question: str = Field(min_length=1, max_length=10000)
    conversation_id: str | None = None
    max_iterations: int | None = Field(default=None, ge=1, le=20)


class AgentToolDefinition(BaseModel):
    name: str
    description: str
    input_schema: dict[str, Any]
    status: str = "AVAILABLE"
    health: str = "HEALTHY"
    execution_mode: str = "BOUNDED"
    permission: str = "knowledge_base.search"
    provider: str = "genai-service"
    tags: list[str] = Field(default_factory=list)
    owner_name: str = "GenAI Service Team"
