"""Checkpoint boundary for agent state persistence.

The concrete implementation reuses the existing MongoDB conversation
repository. A future LangGraph runtime can adapt the same boundary to its
official checkpointer without changing AgentService or API contracts.
"""

from typing import Protocol

from app.agents.schemas import AgentState
from app.agents.config import get_agent_config
from app.conversations.repository import ConversationRepository, get_conversation_repository


class CheckpointProvider(Protocol):
    async def load(self, *, owner_id: str, thread_id: str) -> dict | None: ...
    async def save(self, *, owner_id: str, thread_id: str, execution_id: str, state: AgentState) -> None: ...


class MongoCheckpointProvider:
    def __init__(self, repository: ConversationRepository | None = None):
        self.repository = repository or get_conversation_repository()

    async def load(self, *, owner_id: str, thread_id: str) -> dict | None:
        return await self.repository.load_checkpoint(owner_id=owner_id, thread_id=thread_id)

    async def save(self, *, owner_id: str, thread_id: str, execution_id: str, state: AgentState) -> None:
        # Checkpoints are internal state, not an API dump. Keep only bounded
        # execution data needed to restore recent conversation context.
        limit = get_agent_config().context_max_messages
        await self.repository.save_checkpoint(
            owner_id=owner_id, thread_id=thread_id, execution_id=execution_id,
            state={
                "messages": [message.model_dump(mode="json") for message in state.messages[-limit:]],
                "status": state.status,
                "current_iteration": state.current_iteration,
                "max_iterations": state.max_iterations,
                "answer": state.answer,
                "model": state.model,
                "termination_reason": state.termination_reason,
                "pending_approval_id": state.pending_approval_id,
                "pending_tool_call": state.pending_tool_call.model_dump(mode="json") if state.pending_tool_call else None,
            },
        )
