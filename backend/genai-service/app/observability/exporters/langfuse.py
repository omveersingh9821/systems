"""Langfuse v4 exporter adapter. The rest of the app never imports Langfuse."""
from contextlib import contextmanager
from typing import Protocol
from app.observability.schemas import SpanData

class Observation(Protocol):
    def update(self, **kwargs): ...

class NoOpObservation:
    def update(self, **kwargs): pass

class NoOpExporter:
    @contextmanager
    def span(self, data: SpanData): yield NoOpObservation()
    def flush(self): pass

class LangfuseExporter:
    def __init__(self, config):
        from langfuse import Langfuse
        from opentelemetry import trace
        self.client = Langfuse(public_key=config.langfuse_public_key,
            secret_key=config.langfuse_secret_key, base_url=config.langfuse_base_url,
            environment=config.environment, release=config.service_version,
            sample_rate=config.sample_rate, tracer_provider=trace.get_tracer_provider())

    @contextmanager
    def span(self, data: SpanData):
        kwargs = {"as_type": data.kind, "name": data.name, "metadata": data.attributes}
        if data.model: kwargs["model"] = data.model
        if data.content: kwargs.update(data.content)
        with self.client.start_as_current_observation(**kwargs) as observation:
            yield observation

    def flush(self): self.client.flush()
