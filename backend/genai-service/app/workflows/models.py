from datetime import datetime, timezone
from typing import Any
from pydantic import BaseModel, Field

class WorkflowNode(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    type: str = Field(min_length=1, max_length=64)
    data: dict[str, Any] = Field(default_factory=dict)
    configuration: dict[str, Any] = Field(default_factory=dict)
    position: dict[str, float] | None = None

class WorkflowEdge(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    source: str
    target: str
    source_handle: str | None = None
    target_handle: str | None = None

class WorkflowDefinition(BaseModel):
    id: str
    name: str
    description: str = ""
    version: int = Field(default=1, ge=1)
    nodes: list[WorkflowNode]
    edges: list[WorkflowEdge] = Field(default_factory=list)
    settings: dict[str, Any] = Field(default_factory=dict)

class ExecutionStep(BaseModel):
    node_id: str
    node_type: str
    dependencies: list[str] = Field(default_factory=list)
    config: dict[str, Any] = Field(default_factory=dict)
    outputs: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)

class ExecutionStage(BaseModel):
    stage_number: int
    steps: list[ExecutionStep]
    parallelizable: bool = False

class ExecutionPlan(BaseModel):
    workflow_id: str
    workflow_version: int
    compiler_version: str
    compiled_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    entry_node_id: str
    stages: list[ExecutionStage]
    metadata: dict[str, Any] = Field(default_factory=dict)
