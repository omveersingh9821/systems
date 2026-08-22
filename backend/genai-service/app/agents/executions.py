"""Bounded execution inspection store for the current process.

Phase 3 deliberately avoids a second database or streaming transport. The
existing agent response remains authoritative; this store makes completed
executions inspectable by the Studio until a durable execution history phase.
"""

from collections import OrderedDict
from threading import Lock

from app.agents.schemas import AgentState

_MAX_EXECUTIONS = 100
_executions: OrderedDict[str, AgentState] = OrderedDict()
_owners: dict[str, str] = {}
_lock = Lock()


def save_execution(state: AgentState, owner_id: str) -> AgentState:
    with _lock:
        execution_id = state.execution_id or state.request_id
        _executions[execution_id] = state
        _owners[execution_id] = owner_id
        _executions.move_to_end(execution_id)
        while len(_executions) > _MAX_EXECUTIONS:
            expired_id, _ = _executions.popitem(last=False)
            _owners.pop(expired_id, None)
    return state


def get_execution(execution_id: str, owner_id: str) -> AgentState | None:
    with _lock:
        if _owners.get(execution_id) != owner_id:
            return None
        return _executions.get(execution_id)
