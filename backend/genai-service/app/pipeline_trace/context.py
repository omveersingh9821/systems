from contextvars import ContextVar
from app.pipeline_trace.service import PipelineTraceBuilder
_current:ContextVar[PipelineTraceBuilder|None]=ContextVar("pipeline_trace",default=None)
def get_pipeline_trace():return _current.get()
def bind_pipeline_trace(value):return _current.set(value)
def reset_pipeline_trace(token):_current.reset(token)
