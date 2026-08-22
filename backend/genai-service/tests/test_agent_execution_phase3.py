import pytest

from app.agents.config import AgentConfig
from app.agents.registry import ToolRegistry
from app.agents.runner import AgentRunner
from app.agents.schemas import ExecutionEventType
from app.llm.schemas import LLMResponse


class FakeLLM:
    def __init__(self):
        self.calls = 0

    async def generate_with_tools(self, messages, tools, *, task):
        self.calls += 1
        return LLMResponse(content="final answer", model="test-model")


@pytest.mark.asyncio
async def test_execution_id_and_normalized_lifecycle_events():
    state = await AgentRunner(
        llm_service=FakeLLM(),
        registry=ToolRegistry([]),
        config=AgentConfig(max_iterations=2, max_tool_calls=2, timeout_seconds=2, parallel_tools=True),
    ).run("hello", owner_id="owner-1")

    assert state.execution_id == state.request_id
    assert [event.step_number for event in state.events] == list(range(1, len(state.events) + 1))
    assert state.events[0].event_type == ExecutionEventType.EXECUTION_STARTED
    assert any(event.event_type == ExecutionEventType.NODE_STARTED and event.node == "AGENT" for event in state.events)
    assert any(event.event_type == ExecutionEventType.EXECUTION_COMPLETED for event in state.events)
