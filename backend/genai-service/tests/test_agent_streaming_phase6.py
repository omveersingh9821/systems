import pytest
from unittest.mock import patch

from app.agents.config import AgentConfig
from app.agents.registry import ToolRegistry
from app.agents.runner import AgentRunner
from app.agents.schemas import ExecutionEventType
from app.api.sse import format_sse
from app.api.deps import CurrentUser, EffectivePermissions, get_current_user, get_effective_permissions
from app.main import app
from datetime import datetime, timezone
from app.agents.schemas import AgentEventStatus, AgentExecutionEvent
from app.llm.schemas import LLMStreamChunk


class StreamingLLM:
    async def generate_stream(self, messages, *, task, tools=None):
        yield LLMStreamChunk(content="Employees ", model="test")
        yield LLMStreamChunk(content="receive 18 days.", model="test")


@pytest.mark.asyncio
async def test_agent_stream_emits_ordered_output_and_completion():
    events = [event async for event in AgentRunner(
        llm_service=StreamingLLM(), registry=ToolRegistry([]),
        config=AgentConfig(max_iterations=2, max_tool_calls=2, timeout_seconds=2, parallel_tools=False),
    ).run_stream("How many?", owner_id="u1", thread_id="thread-1")]
    assert [event.step_number for event in events] == list(range(1, len(events) + 1))
    assert events[0].event_type == ExecutionEventType.EXECUTION_STARTED
    assert any(event.event_type == ExecutionEventType.OUTPUT_CHUNK for event in events)
    assert events[-1].event_type == ExecutionEventType.EXECUTION_COMPLETED
    assert all(event.execution_id == events[0].execution_id for event in events)
    assert all(event.thread_id == "thread-1" for event in events)


def test_sse_formatter_preserves_event_and_json_payload():
    frame = format_sse("OUTPUT_CHUNK", {"sequence": 2, "content": "hello"})
    assert frame.startswith("event: output_chunk\n")
    assert '"sequence":2' in frame and frame.endswith("\n\n")


def test_stream_endpoint_returns_event_stream(client, auth_headers):
    class FakeService:
        async def stream(self, *args, **kwargs):
            yield AgentExecutionEvent(request_id="r1", execution_id="r1", thread_id="t1", step_number=1,
                iteration=0, type="agent_started", event_type=ExecutionEventType.EXECUTION_STARTED,
                status=AgentEventStatus.STARTED, timestamp=datetime.now(timezone.utc))

    app.dependency_overrides[get_current_user] = lambda: CurrentUser(userId="u1", email="u", name="User")
    app.dependency_overrides[get_effective_permissions] = lambda: EffectivePermissions(permissions=["genai:agents:use"])
    try:
        with patch("app.api.routes.agents.AgentService", return_value=FakeService()):
            response = client.post("/api/v1/agents/execute/stream", json={"question": "hello"}, headers=auth_headers)
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        assert "execution_started" in response.text
    finally:
        app.dependency_overrides.clear()
