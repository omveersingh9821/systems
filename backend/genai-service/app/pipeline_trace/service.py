import time,uuid
from opentelemetry import trace
from datetime import datetime,timezone
from app.observability import correlation
from app.observability.context import get_request_id
from app.pipeline_trace.schemas import ExecutionStatus,ExecutionType,PipelineExecution,PipelineStep,TraceView

class PipelineTraceBuilder:
    def __init__(self,kind:ExecutionType,view:TraceView,*,original_query=None,document_id=None):
        ids=correlation();self.execution=PipelineExecution(execution_id=str(uuid.uuid4()),trace_id=ids.get("trace_id"),
            request_id=get_request_id(),type=kind,view_level=view,original_query=original_query,document_id=document_id)
        current_span=trace.get_current_span()
        if current_span.is_recording():current_span.set_attribute("rag.execution.id",self.execution.execution_id)
    def add(self,step_type,*,status=ExecutionStatus.SUCCESS,input_summary=None,output_summary=None,debug_data=None,error=None,duration_ms=None):
        now=datetime.now(timezone.utc);step=PipelineStep(step_id=f"{step_type.lower()}-{len(self.execution.steps)+1}",type=step_type,status=status,
            started_at=now,completed_at=now if status!=ExecutionStatus.RUNNING else None,duration_ms=duration_ms,
            input_summary=input_summary or {},output_summary=output_summary or {},debug_data=debug_data or {},error=error)
        self.execution.steps.append(step);return step
    def finish(self,answer=None,failed=False):
        self.execution.status=ExecutionStatus.FAILED if failed else ExecutionStatus.SUCCESS
        self.execution.final_answer=answer;self.execution.completed_at=datetime.now(timezone.utc);return self.public()
    def public(self):
        result=self.execution.model_copy(deep=True)
        if result.view_level==TraceView.USER_VIEW:
            for step in result.steps:step.debug_data={};step.error="Pipeline stage failed." if step.error else None
        return result

class timed_step:
    def __init__(self,builder,step_type,**kwargs):self.builder=builder;self.step_type=step_type;self.kwargs=kwargs
    def __enter__(self):self.started=time.perf_counter();return self
    def __exit__(self,exc_type,exc,_tb):
        self.builder.add(self.step_type,status=ExecutionStatus.FAILED if exc else ExecutionStatus.SUCCESS,
            duration_ms=(time.perf_counter()-self.started)*1000,error=type(exc).__name__ if exc else None,**self.kwargs)
