"""Credential-free tests for trace hierarchy, privacy, correlation and metrics."""
from contextlib import contextmanager
from types import SimpleNamespace
import pytest
from app.observability.config import ObservabilityConfig
from app.observability.context import get_request_id, new_request_id, reset_request_id
from app.observability.service import ObservabilityService

class FakeObservation:
    def __init__(self,record): self.record=record
    def update(self,**values): self.record.setdefault("updates",[]).append(values)

class FakeExporter:
    def __init__(self): self.records=[]; self.stack=[]; self.flushed=False
    @contextmanager
    def span(self,data):
        record={"name":data.name,"kind":data.kind,"attributes":data.attributes,"content":data.content,
            "parent":self.stack[-1]["name"] if self.stack else None}
        self.records.append(record);self.stack.append(record)
        try:yield FakeObservation(record)
        finally:self.stack.pop()
    def flush(self):self.flushed=True

class Instrument:
    def __init__(self,name):self.name=name;self.values=[]
    def add(self,value,attributes):self.values.append((value,attributes))
    def record(self,value,attributes):self.values.append((value,attributes))
class Meter:
    def __init__(self):self.instruments={}
    def create_counter(self,name,**kwargs):self.instruments[name]=Instrument(name);return self.instruments[name]
    def create_histogram(self,name,**kwargs):self.instruments[name]=Instrument(name);return self.instruments[name]

def config(**kwargs):return ObservabilityConfig(enabled=True,capture_content=kwargs.pop("capture_content",False),
    environment="test",service_name="genai-service",service_version="1",sample_rate=kwargs.pop("sample_rate",1),**kwargs)

def test_root_and_child_spans_preserve_hierarchy_and_hide_content():
    exporter=FakeExporter();service=ObservabilityService(config(),exporter,Meter())
    with service.span("rag.query",content={"input":"private question"}):
        with service.span("retrieval"):
            with service.span("embedding.generate",kind="embedding"):pass
            with service.span("vector.search"):pass
        with service.span("context.build"):pass
        with service.span("prompt.build"):pass
        with service.span("llm.generate",kind="generation",model="model-a"):pass
    assert exporter.records[0]["name"]=="rag.query"
    assert next(r for r in exporter.records if r["name"]=="embedding.generate")["parent"]=="retrieval"
    assert all(record["content"] is None for record in exporter.records)

def test_content_capture_requires_explicit_opt_in():
    exporter=FakeExporter();service=ObservabilityService(config(capture_content=True),exporter,Meter())
    with service.span("rag.query",content={"input":"allowed"}):pass
    assert exporter.records[0]["content"]=={"input":"allowed"}

def test_error_is_safely_recorded_without_exception_message():
    exporter=FakeExporter();service=ObservabilityService(config(),exporter,Meter())
    with pytest.raises(RuntimeError):
        with service.span("vector.search"):raise RuntimeError("secret document text")
    updates=exporter.records[0]["updates"]
    assert "secret document text" not in str(updates)
    assert any(update.get("level")=="ERROR" for update in updates)

def test_metrics_tokens_cost_retry_fallback_and_latency_metadata():
    meter=Meter();service=ObservabilityService(config(),FakeExporter(),meter)
    service.count("llm_input_tokens",10,model="m");service.count("llm_output_tokens",4,model="m")
    service.count("retry_count",2);service.count("fallback_count",1);service.observe("llm_latency",1.2,model="m")
    assert meter.instruments["llm_input_tokens"].values[0][0]==10
    assert meter.instruments["retry_count"].values[0][0]==2
    assert meter.instruments["fallback_count"].values[0][0]==1
    assert meter.instruments["llm_latency"].values[0][0]==1.2

def test_request_correlation_and_sampling_configuration():
    request_id,token=new_request_id("request-123")
    try:assert request_id==get_request_id()=="request-123"
    finally:reset_request_id(token)
    assert config(sample_rate=.25).sample_rate==.25
    with pytest.raises(ValueError):config(sample_rate=1.5)

def test_partial_langfuse_credentials_are_invalid():
    with pytest.raises(ValueError):config(langfuse_public_key="pk",langfuse_secret_key="")
