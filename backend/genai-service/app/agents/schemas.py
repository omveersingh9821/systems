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
    WAITING_FOR_APPROVAL = "WAITING_FOR_APPROVAL"
    CANCELLED = "CANCELLED"


class AgentEventStatus(StrEnum):
    STARTED = "STARTED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class ExecutionEventType(StrEnum):
    EXECUTION_STARTED = "EXECUTION_STARTED"
    NODE_STARTED = "NODE_STARTED"
    NODE_COMPLETED = "NODE_COMPLETED"
    TOOL_REQUESTED = "TOOL_REQUESTED"
    TOOL_STARTED = "TOOL_STARTED"
    TOOL_COMPLETED = "TOOL_COMPLETED"
    EXECUTION_COMPLETED = "EXECUTION_COMPLETED"
    EXECUTION_FAILED = "EXECUTION_FAILED"
    OUTPUT_CHUNK = "OUTPUT_CHUNK"
    APPROVAL_REQUIRED = "APPROVAL_REQUIRED"
    APPROVAL_APPROVED = "APPROVAL_APPROVED"
    APPROVAL_REJECTED = "APPROVAL_REJECTED"
    EXECUTION_RESUMED = "EXECUTION_RESUMED"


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
    event_type: ExecutionEventType | None = None
    node: str | None = None
    execution_id: str | None = None
    thread_id: str | None = None


class AgentState(BaseModel):
    request_id: str = Field(default_factory=lambda: str(uuid4()))
    execution_id: str | None = None
    thread_id: str | None = None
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
    pending_approval_id: str | None = None
    pending_tool_call: AgentToolCall | None = None


class AgentRunRequest(BaseModel):
    question: str = Field(min_length=1, max_length=10000)
    thread_id: str | None = Field(default=None, min_length=1, max_length=128,
                                   pattern=r"^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$")
    conversation_id: str | None = None
    max_iterations: int | None = Field(default=None, ge=1, le=20)
    execution_mode: Literal["single_agent", "multi_agent"] = "single_agent"


class ThreadCheckpointSummary(BaseModel):
    thread_id: str
    latest_execution_id: str | None = None
    message_count: int = 0
    status: str | None = None
    updated_at: Any | None = None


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
    risk_level: str = "READ"
    approval_policy: str = "ALLOW"


class ApprovalRequest(BaseModel):
    approval_id: str
    execution_id: str
    thread_id: str | None = None
    tool_name: str
    input_summary: dict[str, Any] = Field(default_factory=dict)
    risk_level: str
    policy_summary: str
    status: str
    requested_at: datetime
    decided_at: datetime | None = None
    decided_by: str | None = None


class ApprovalDecision(BaseModel):
    reason: str | None = Field(default=None, max_length=500)
