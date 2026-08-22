"""Bounded sequential supervisor orchestration.

This is intentionally additive: the existing AgentRunner remains the
default execution path and specialists only use existing service/tool
boundaries.
"""
import json
from app.agents.schemas import AgentExecutionEvent, AgentEventStatus, AgentMessage, AgentState, AgentStatus
from app.agents.context import ToolExecutionContext
from app.agents.registry import ToolRegistry
from app.llm.service import LLMService


class MultiAgentService:
    def __init__(self, registry: ToolRegistry | None = None, llm: LLMService | None = None, max_steps: int = 3):
        self.registry = registry or ToolRegistry()
        self.llm = llm or LLMService()
        self.max_steps = max_steps

    def _event(self, state, event_type, agent_key, **metadata):
        state.events.append(AgentExecutionEvent(request_id=state.request_id,
            execution_id=state.execution_id, thread_id=state.thread_id,
            step_number=len(state.events)+1, iteration=state.current_iteration,
            type=event_type, status=AgentEventStatus.COMPLETED,
            event_type=None, node=agent_key, metadata={"agent_key": agent_key, **metadata}))
        return state.events[-1]

    async def run(self, question: str, *, owner_id: str, thread_id: str | None = None,
                  permissions: set[str] | None = None, max_iterations: int = 5) -> AgentState:
        state = AgentState(thread_id=thread_id, max_iterations=min(max_iterations, self.max_steps),
                           messages=[AgentMessage(role="user", content=question)], status=AgentStatus.RUNNING)
        state.execution_id = state.request_id
        self._event(state, "agent_started", "supervisor")
        # Bounded routing: knowledge retrieval is the only infrastructure-capable specialist.
        self._event(state, "delegation_started", "supervisor", target="knowledge_agent")
        knowledge = self.registry.resolve("search_knowledge_base")
        args = knowledge.arguments_schema.model_validate({"query": question, "top_k": 5})
        result = await self.registry.execute("search_knowledge_base", args,
            context=ToolExecutionContext(user_id=owner_id, execution_id=state.execution_id,
                                          permissions=permissions or {"genai:agents:use"}, authorization_required=False))
        summary = json.dumps(result, default=str)[:12000]
        self._event(state, "agent_completed", "knowledge_agent", status="SUCCESS")
        self._event(state, "delegation_completed", "supervisor", target="knowledge_agent")
        self._event(state, "delegation_started", "supervisor", target="analysis_agent")
        prompt = [{"role": "system", "content": "You are an analysis specialist. Answer only from delegated evidence."},
                  {"role": "user", "content": f"Question: {question}\nEvidence: {summary}"}]
        answer = await self.llm.generate_with_tools(prompt, [], task="agent")
        state.answer = answer.content
        state.messages.append(AgentMessage(role="assistant", content=state.answer))
        self._event(state, "agent_completed", "analysis_agent", status="SUCCESS")
        self._event(state, "delegation_completed", "supervisor", target="analysis_agent")
        state.status = AgentStatus.COMPLETED
        state.termination_reason = "multi_agent_complete"
        self._event(state, "agent_completed", "supervisor")
        return state
