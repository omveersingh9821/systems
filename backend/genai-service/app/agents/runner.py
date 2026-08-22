import asyncio, json, time
from datetime import datetime, timezone
from collections.abc import Awaitable, Callable
from pydantic import ValidationError
from app.agents.config import AgentConfig, get_agent_config
from app.agents.context import ToolExecutionContext
from app.agents.exceptions import AgentToolError
from app.agents.registry import ToolRegistry
from app.agents.schemas import AgentEventStatus, AgentExecutionEvent, AgentMessage, AgentState, AgentStatus, AgentToolCall, ExecutionEventType
from app.llm.service import LLMService
from app.observability import get_observability


SYSTEM_PROMPT = """You are a bounded knowledge-base agent. Use only registered tools when document evidence is needed. Never invent tool results. Return a concise final answer when sufficient evidence is available. Do not reveal hidden reasoning."""


class AgentRunner:
    def __init__(self, llm_service: LLMService | None = None, registry: ToolRegistry | None = None,
                 config: AgentConfig | None = None):
        self.llm = llm_service or LLMService()
        self.registry = registry or ToolRegistry()
        self.config = config or get_agent_config()

    def _event(self, state: AgentState, event_type: str, status=AgentEventStatus.COMPLETED, **metadata):
        normalized = {
            "agent_started": (ExecutionEventType.EXECUTION_STARTED, "START"),
            "agent_completed": (ExecutionEventType.EXECUTION_COMPLETED, "END"),
            "agent_failed": (ExecutionEventType.EXECUTION_FAILED, "END"),
            "llm_started": (ExecutionEventType.NODE_STARTED, "AGENT"),
            "llm_completed": (ExecutionEventType.NODE_COMPLETED, "AGENT"),
            "llm_final_answer": (ExecutionEventType.NODE_COMPLETED, "AGENT"),
            "llm_tool_calls": (ExecutionEventType.TOOL_REQUESTED, "AGENT"),
            "output_chunk": (ExecutionEventType.OUTPUT_CHUNK, "AGENT"),
            "tool_started": (ExecutionEventType.TOOL_STARTED, "TOOL"),
            "tool_completed": (ExecutionEventType.TOOL_COMPLETED, "TOOL"),
            "tool_failed": (ExecutionEventType.TOOL_COMPLETED, "TOOL"),
            "approval_required": (ExecutionEventType.APPROVAL_REQUIRED, "TOOL"),
            "approval_approved": (ExecutionEventType.APPROVAL_APPROVED, "TOOL"),
            "approval_rejected": (ExecutionEventType.APPROVAL_REJECTED, "TOOL"),
            "execution_resumed": (ExecutionEventType.EXECUTION_RESUMED, "AGENT"),
        }.get(event_type, (None, metadata.pop("node", None)))
        state.events.append(AgentExecutionEvent(request_id=state.request_id, step_number=len(state.events) + 1,
            iteration=state.current_iteration, type=event_type, status=status, metadata=metadata,
            event_type=normalized[0], node=normalized[1], execution_id=state.execution_id,
            thread_id=state.thread_id))

    async def _execute_call(self, state: AgentState, raw_call, owner_id: str, permissions: set[str] | None = None,
                            approval_callback=None, skip_approval: bool = False):
        started = time.perf_counter()
        call = AgentToolCall(id=raw_call.id, tool_name=raw_call.name, arguments=raw_call.arguments)
        state.tool_calls.append(call)
        try:
            tool = self.registry.resolve(call.tool_name)
            self._event(state, "tool_registry_resolved", tool_name=call.tool_name)
            self._event(state, "tool_validation_started", AgentEventStatus.STARTED, tool_name=call.tool_name,
                tool_call_id=call.id)
            arguments = tool.arguments_schema.model_validate(call.arguments)
            self._event(state, "tool_arguments_validated", tool_name=call.tool_name)
            if not skip_approval and getattr(tool, "approval_policy", "ALLOW") == "REQUIRE_APPROVAL":
                approval = await approval_callback(state, tool, call) if approval_callback else None
                if approval:
                    state.pending_approval_id = approval.approval_id
                    state.pending_tool_call = call
                    state.status = AgentStatus.WAITING_FOR_APPROVAL
                    state.termination_reason = "approval_required"
                    self._event(state, "approval_required", AgentEventStatus.STARTED,
                                approval_id=approval.approval_id, tool_name=call.tool_name,
                                risk_level=getattr(tool, "risk_level", "READ"),
                                input_summary=approval.input_summary, policy_summary=approval.policy_summary)
                    return False
            self._event(state, "tool_started", AgentEventStatus.STARTED, tool_name=call.tool_name,
                tool_call_id=call.id)
            result = await self.registry.execute(call.tool_name, arguments, context=ToolExecutionContext(
                user_id=owner_id, execution_id=state.execution_id or state.request_id,
                permissions=permissions or set(), authorization_required=permissions is not None))
            summary = json.dumps(result, default=str)[:12000]
            call.status = AgentEventStatus.COMPLETED
            call.result_summary = summary[:500]
            state.messages.append(AgentMessage(role="tool", content=summary, tool_call_id=call.id, name=call.tool_name))
            self._event(state, "tool_completed", tool_name=call.tool_name, tool_call_id=call.id,
                result_summary=call.result_summary)
        except (ValidationError, AgentToolError) as exc:
            call.status = AgentEventStatus.FAILED
            call.error = "Tool arguments or tool name were invalid."
            state.messages.append(AgentMessage(role="tool", content=call.error, tool_call_id=call.id, name=call.tool_name))
            self._event(state, "tool_failed", AgentEventStatus.FAILED, tool_name=call.tool_name, error=call.error)
        except Exception:
            call.status = AgentEventStatus.FAILED
            call.error = "The tool is temporarily unavailable."
            state.messages.append(AgentMessage(role="tool", content=call.error, tool_call_id=call.id, name=call.tool_name))
            self._event(state, "tool_failed", AgentEventStatus.FAILED, tool_name=call.tool_name, error=call.error)
        finally:
            call.completed_at = datetime.now(timezone.utc)
            call.duration_ms = round((time.perf_counter() - started) * 1000, 2)
        return True

    async def run_stream(self, question: str, *, owner_id: str, conversation_id: str | None = None,
                         max_iterations: int | None = None, permissions: set[str] | None = None,
                         thread_id: str | None = None, initial_messages: list[AgentMessage] | None = None,
                         checkpoint_callback: Callable[[AgentState], Awaitable[None]] | None = None,
                         approval_callback=None):
        """Yield the same execution events as ``run`` plus normalized output chunks."""
        limit = min(max_iterations or self.config.max_iterations, self.config.max_iterations)
        previous = [message for message in (initial_messages or []) if message.role != "system"]
        previous = previous[-self.config.context_max_messages:]
        state = AgentState(conversation_id=conversation_id, thread_id=thread_id, max_iterations=limit,
            messages=[AgentMessage(role="system", content=SYSTEM_PROMPT), *previous,
                      AgentMessage(role="user", content=question)])
        state.execution_id = state.request_id
        state.status = AgentStatus.RUNNING

        def emit(event_type: str, status=AgentEventStatus.COMPLETED, **metadata):
            self._event(state, event_type, status, **metadata)
            return state.events[-1]

        yield emit("agent_started", AgentEventStatus.STARTED)
        if checkpoint_callback:
            await checkpoint_callback(state)
        tool_count = 0
        try:
            async with asyncio.timeout(self.config.timeout_seconds):
                for iteration in range(1, limit + 1):
                    state.current_iteration = iteration
                    yield emit("llm_started", AgentEventStatus.STARTED)
                    content_parts: list[str] = []
                    tool_calls = []
                    async for chunk in self.llm.generate_stream(
                        [message.model_dump(exclude_none=True) for message in state.messages],
                        task="agent", tools=self.registry.definitions(),
                    ):
                        if chunk.content:
                            content_parts.append(chunk.content)
                            yield emit("output_chunk", node="AGENT", content=chunk.content)
                        if chunk.tool_calls:
                            tool_calls.extend(chunk.tool_calls)
                    if not tool_calls:
                        state.answer = "".join(content_parts)
                        state.messages.append(AgentMessage(role="assistant", content=state.answer))
                        yield emit("llm_final_answer", answer=state.answer)
                        state.status = AgentStatus.COMPLETED
                        state.termination_reason = "final_answer"
                        yield emit("agent_completed")
                        if checkpoint_callback:
                            await checkpoint_callback(state)
                        return
                    yield emit("llm_completed", tool_count=len(tool_calls))
                    yield emit("llm_tool_calls", tool_count=len(tool_calls), tools=[call.name for call in tool_calls])
                    state.messages.append(AgentMessage(role="assistant", content="".join(content_parts), tool_calls=[{
                        "id": call.id, "type": "function", "function": {"name": call.name, "arguments": json.dumps(call.arguments)}
                    } for call in tool_calls]))
                    if tool_count + len(tool_calls) > self.config.max_tool_calls:
                        state.status = AgentStatus.FAILED
                        state.termination_reason = "max_tool_calls"
                        yield emit("agent_failed", AgentEventStatus.FAILED, reason="max_tool_calls")
                        return
                    tool_count += len(tool_calls)
                    if self.config.parallel_tools and len(tool_calls) > 1:
                        before = len(state.events)
                        outcomes = await asyncio.gather(*(self._execute_call(state, call, owner_id, permissions, approval_callback) for call in tool_calls))
                    else:
                        before = len(state.events)
                        outcomes = []
                        for call in tool_calls:
                            outcomes.append(await self._execute_call(state, call, owner_id, permissions, approval_callback))
                    for event in state.events[before:]:
                        yield event
                    if False in outcomes:
                        if checkpoint_callback:
                            await checkpoint_callback(state)
                        return
                    yield emit("agent_state_updated", message_count=len(state.messages), tool_call_count=tool_count)
                    if checkpoint_callback:
                        await checkpoint_callback(state)
                state.status = AgentStatus.MAX_ITERATIONS
                state.termination_reason = "max_iterations"
                state.answer = "I could not complete the request within the safe iteration limit."
                yield emit("max_iterations_reached", AgentEventStatus.FAILED)
                if checkpoint_callback:
                    await checkpoint_callback(state)
        except asyncio.CancelledError:
            state.status = AgentStatus.FAILED
            state.termination_reason = "cancelled"
            yield emit("agent_failed", AgentEventStatus.FAILED, reason="cancelled")
            raise
        except Exception:
            state.status = AgentStatus.FAILED
            state.termination_reason = "runtime_error"
            state.answer = "The agent is temporarily unavailable."
            yield emit("agent_failed", AgentEventStatus.FAILED, reason="runtime_error")
            if checkpoint_callback:
                await checkpoint_callback(state)

    async def run(self, question: str, *, owner_id: str, conversation_id: str | None = None,
                  max_iterations: int | None = None, permissions: set[str] | None = None,
                  thread_id: str | None = None, initial_messages: list[AgentMessage] | None = None,
                  checkpoint_callback: Callable[[AgentState], Awaitable[None]] | None = None,
                  approval_callback=None) -> AgentState:
        limit = min(max_iterations or self.config.max_iterations, self.config.max_iterations)
        previous = [message for message in (initial_messages or []) if message.role != "system"]
        previous = previous[-self.config.context_max_messages:]
        state = AgentState(conversation_id=conversation_id, thread_id=thread_id, max_iterations=limit,
            messages=[AgentMessage(role="system", content=SYSTEM_PROMPT), *previous,
                      AgentMessage(role="user", content=question)])
        state.execution_id = state.request_id
        state.status = AgentStatus.RUNNING
        self._event(state, "agent_started", AgentEventStatus.STARTED)
        if checkpoint_callback:
            await checkpoint_callback(state)
        tool_count = 0
        with get_observability().span("agent.run", attributes={"agent.max_iterations": limit}) as span:
            try:
                async with asyncio.timeout(self.config.timeout_seconds):
                    for iteration in range(1, limit + 1):
                        state.current_iteration = iteration
                        self._event(state, "llm_started", AgentEventStatus.STARTED)
                        result = await self.llm.generate_with_tools(
                            [message.model_dump(exclude_none=True) for message in state.messages],
                            self.registry.definitions(), task="agent")
                        state.model = result.model
                        if not result.tool_calls:
                            state.answer = result.content
                            state.messages.append(AgentMessage(role="assistant", content=result.content))
                            self._event(state, "llm_final_answer", answer=result.content)
                            state.status = AgentStatus.COMPLETED
                            state.termination_reason = "final_answer"
                            self._event(state, "agent_completed")
                            span.set(iterations=iteration, tool_calls=tool_count, termination_reason="final_answer")
                            if checkpoint_callback:
                                await checkpoint_callback(state)
                            return state
                        self._event(state, "llm_completed", tool_count=len(result.tool_calls))
                        self._event(state, "llm_tool_calls", tool_count=len(result.tool_calls),
                            tools=[call.name for call in result.tool_calls])
                        state.messages.append(AgentMessage(role="assistant", content=result.content, tool_calls=[{
                            "id": call.id, "type": "function", "function": {
                                "name": call.name, "arguments": json.dumps(call.arguments)
                            }} for call in result.tool_calls]))
                        if tool_count + len(result.tool_calls) > self.config.max_tool_calls:
                            state.status = AgentStatus.FAILED
                            state.termination_reason = "max_tool_calls"
                            self._event(state, "agent_failed", AgentEventStatus.FAILED, reason="max_tool_calls")
                            return state
                        tool_count += len(result.tool_calls)
                        if self.config.parallel_tools and len(result.tool_calls) > 1:
                            outcomes = await asyncio.gather(*(self._execute_call(state, call, owner_id, permissions, approval_callback) for call in result.tool_calls))
                        else:
                            outcomes = []
                            for call in result.tool_calls:
                                outcomes.append(await self._execute_call(state, call, owner_id, permissions, approval_callback))
                        if False in outcomes:
                            if checkpoint_callback:
                                await checkpoint_callback(state)
                            return state
                        self._event(state, "agent_state_updated", message_count=len(state.messages), tool_call_count=tool_count)
                        if checkpoint_callback:
                            await checkpoint_callback(state)
                state.status = AgentStatus.MAX_ITERATIONS
                state.termination_reason = "max_iterations"
                state.answer = "I could not complete the request within the safe iteration limit."
                self._event(state, "max_iterations_reached", AgentEventStatus.FAILED)
                if checkpoint_callback:
                    await checkpoint_callback(state)
                return state
            except TimeoutError:
                state.status = AgentStatus.FAILED
                state.termination_reason = "timeout"
                state.answer = "The agent took too long to complete the request."
                self._event(state, "agent_failed", AgentEventStatus.FAILED, reason="timeout")
                if checkpoint_callback:
                    await checkpoint_callback(state)
                return state
            except Exception:
                state.status = AgentStatus.FAILED
                state.termination_reason = "runtime_error"
                state.answer = "The agent is temporarily unavailable."
                self._event(state, "agent_failed", AgentEventStatus.FAILED, reason="runtime_error")
                if checkpoint_callback:
                    await checkpoint_callback(state)
                return state
