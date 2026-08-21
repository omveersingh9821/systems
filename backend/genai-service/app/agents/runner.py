import asyncio, json, time
from datetime import datetime, timezone
from pydantic import ValidationError
from app.agents.config import AgentConfig, get_agent_config
from app.agents.exceptions import AgentToolError
from app.agents.registry import ToolRegistry
from app.agents.schemas import AgentEventStatus, AgentExecutionEvent, AgentMessage, AgentState, AgentStatus, AgentToolCall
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
        state.events.append(AgentExecutionEvent(request_id=state.request_id, step_number=len(state.events) + 1,
            iteration=state.current_iteration, type=event_type, status=status, metadata=metadata))

    async def _execute_call(self, state: AgentState, raw_call, owner_id: str):
        started = time.perf_counter()
        call = AgentToolCall(id=raw_call.id, tool_name=raw_call.name, arguments=raw_call.arguments)
        state.tool_calls.append(call)
        self._event(state, "tool_started", AgentEventStatus.STARTED, tool_name=call.tool_name,
            tool_call_id=call.id, arguments=call.arguments)
        try:
            tool = self.registry.resolve(call.tool_name)
            self._event(state, "tool_registry_resolved", tool_name=call.tool_name)
            arguments = tool.arguments_schema.model_validate(call.arguments)
            self._event(state, "tool_arguments_validated", tool_name=call.tool_name)
            result = await tool.execute(arguments, owner_id=owner_id)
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

    async def run(self, question: str, *, owner_id: str, conversation_id: str | None = None,
                  max_iterations: int | None = None) -> AgentState:
        limit = min(max_iterations or self.config.max_iterations, self.config.max_iterations)
        state = AgentState(conversation_id=conversation_id, max_iterations=limit,
            messages=[AgentMessage(role="system", content=SYSTEM_PROMPT), AgentMessage(role="user", content=question)])
        state.status = AgentStatus.RUNNING
        self._event(state, "agent_started", AgentEventStatus.STARTED)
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
                            return state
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
                            await asyncio.gather(*(self._execute_call(state, call, owner_id) for call in result.tool_calls))
                        else:
                            for call in result.tool_calls:
                                await self._execute_call(state, call, owner_id)
                        self._event(state, "agent_state_updated", message_count=len(state.messages), tool_call_count=tool_count)
                state.status = AgentStatus.MAX_ITERATIONS
                state.termination_reason = "max_iterations"
                state.answer = "I could not complete the request within the safe iteration limit."
                self._event(state, "max_iterations_reached", AgentEventStatus.FAILED)
                return state
            except TimeoutError:
                state.status = AgentStatus.FAILED
                state.termination_reason = "timeout"
                state.answer = "The agent took too long to complete the request."
                self._event(state, "agent_failed", AgentEventStatus.FAILED, reason="timeout")
                return state
            except Exception:
                state.status = AgentStatus.FAILED
                state.termination_reason = "runtime_error"
                state.answer = "The agent is temporarily unavailable."
                self._event(state, "agent_failed", AgentEventStatus.FAILED, reason="runtime_error")
                return state
