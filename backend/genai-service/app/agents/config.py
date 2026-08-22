from pydantic import BaseModel, Field
from app.core.config import Settings, get_settings


class AgentConfig(BaseModel):
    enabled: bool = True
    max_iterations: int = Field(default=5, ge=1, le=20)
    max_tool_calls: int = Field(default=10, ge=1, le=50)
    timeout_seconds: float = Field(default=60, gt=0, le=300)
    parallel_tools: bool = True
    checkpoint_enabled: bool = True
    context_max_messages: int = Field(default=12, ge=2, le=50)


def get_agent_config(settings: Settings | None = None) -> AgentConfig:
    value = settings or get_settings()
    return AgentConfig(
        enabled=value.agent_enabled,
        max_iterations=value.max_agent_iterations,
        max_tool_calls=value.max_agent_tool_calls,
        timeout_seconds=value.agent_timeout_seconds,
        parallel_tools=value.agent_parallel_tools,
        checkpoint_enabled=value.agent_checkpoint_enabled,
        context_max_messages=value.agent_context_max_messages,
    )
