import structlog
from app.observability.context import correlation

def add_correlation(_logger, _method, event_dict):
    for key,value in correlation().items(): event_dict.setdefault(key,value)
    return event_dict

def configure_structured_logging() -> None:
    structlog.configure(processors=[add_correlation,structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.add_log_level,structlog.processors.JSONRenderer()])
