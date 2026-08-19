"""Request correlation backed by contextvars and active OTel context."""
from contextvars import ContextVar, Token
from uuid import uuid4
from opentelemetry import trace

_request_id: ContextVar[str | None] = ContextVar("request_id", default=None)

def new_request_id(value: str | None = None) -> tuple[str, Token]:
    request_id = value or str(uuid4())
    return request_id, _request_id.set(request_id)

def reset_request_id(token: Token) -> None: _request_id.reset(token)
def get_request_id() -> str | None: return _request_id.get()

def get_trace_id() -> str | None:
    context = trace.get_current_span().get_span_context()
    return format(context.trace_id, "032x") if context.is_valid else None

def correlation() -> dict[str, str]:
    return {key: value for key, value in {"request_id": get_request_id(), "trace_id": get_trace_id()}.items() if value}
