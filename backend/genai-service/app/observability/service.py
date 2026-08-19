"""Single observability facade for traces, metrics, errors and correlation."""
from contextlib import contextmanager
from typing import Any
from functools import wraps
from opentelemetry import metrics
from app.observability.config import ObservabilityConfig, get_observability_config
from app.observability.context import correlation
from app.observability.exporters import LangfuseExporter, NoOpExporter
from app.observability.schemas import SpanData, TelemetryValue

SAFE_ERROR_MESSAGES = {
    "TimeoutError": "operation timed out",
    "LLMTimeoutError": "AI provider timed out",
    "LLMRateLimitError": "AI provider rate limited the request",
}

class Span:
    def __init__(self, observation, attributes): self.observation=observation; self.attributes=dict(attributes)
    def set(self, **attributes):
        clean={k:v for k,v in attributes.items() if v is not None}
        self.attributes.update(clean)
        update={"metadata":self.attributes}
        if clean.get("gen_ai.response.model"): update["model"]=clean["gen_ai.response.model"]
        usage={key:value for key,value in {
            "input":clean.get("gen_ai.usage.input_tokens"),
            "output":clean.get("gen_ai.usage.output_tokens"),
        }.items() if value is not None}
        if usage:update["usage_details"]=usage
        if clean.get("llm.estimated_cost") is not None:update["cost_details"]={"total":clean["llm.estimated_cost"]}
        self.observation.update(**update)
    def error(self, exc: Exception):
        name=type(exc).__name__; message=SAFE_ERROR_MESSAGES.get(name, "operation failed")
        self.set(**{"error.type":name, "error.message":message})
        self.observation.update(level="ERROR", status_message=message)

class ObservabilityService:
    def __init__(self, config: ObservabilityConfig | None=None, exporter=None, meter=None):
        self.config=config or get_observability_config()
        self.exporter=exporter or (LangfuseExporter(self.config) if self.config.langfuse_enabled else NoOpExporter())
        self.meter=meter or metrics.get_meter("genai.observability", self.config.service_version)
        self.counters={name:self.meter.create_counter(name, unit="1") for name in
            ("rag_requests_total","rag_errors_total","llm_input_tokens","llm_output_tokens","retrieval_results","fallback_count","retry_count")}
        self.histograms={name:self.meter.create_histogram(name, unit="s" if "latency" in name else "1") for name in
            ("rag_latency","retrieval_latency","embedding_latency","llm_latency")}

    @contextmanager
    def span(self, name: str, *, kind="span", model=None, attributes: dict[str, TelemetryValue] | None=None,
             content: dict[str, Any] | None=None):
        safe={"deployment.environment.name":self.config.environment,"service.name":self.config.service_name,
            "service.version":self.config.service_version, **correlation(), **(attributes or {})}
        captured=content if self.config.capture_content else None
        with self.exporter.span(SpanData(name=name,kind=kind,attributes=safe,model=model,content=captured)) as observation:
            span=Span(observation,safe)
            try: yield span
            except Exception as exc: span.error(exc); raise

    def count(self, name: str, value=1, **attributes):
        self.counters[name].add(value, {k:v for k,v in attributes.items() if v is not None})
    def observe(self, name: str, value: float, **attributes):
        self.histograms[name].record(value, {k:v for k,v in attributes.items() if v is not None})
    def flush(self): self.exporter.flush()

_service: ObservabilityService | None = None
def get_observability() -> ObservabilityService:
    global _service
    if _service is None: _service=ObservabilityService()
    return _service
def set_observability(service: ObservabilityService | None):
    global _service; _service=service

def observe_operation(name: str, *, kind: str="span"):
    """Thin boundary decorator for request/application operations."""
    def decorator(function):
        @wraps(function)
        async def wrapped(*args,**kwargs):
            with get_observability().span(name,kind=kind):
                return await function(*args,**kwargs)
        return wrapped
    return decorator
