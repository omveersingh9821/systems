from datetime import datetime,timezone
from enum import StrEnum
from typing import Any
from pydantic import BaseModel,Field

class ExecutionType(StrEnum): INGESTION="INGESTION";QUERY="QUERY"
class ExecutionStatus(StrEnum): PENDING="PENDING";RUNNING="RUNNING";SUCCESS="SUCCESS";FAILED="FAILED"
class TraceView(StrEnum): USER_VIEW="USER_VIEW";DEBUG_VIEW="DEBUG_VIEW";ADMIN_VIEW="ADMIN_VIEW"

class PipelineStep(BaseModel):
    step_id:str
    type:str
    status:ExecutionStatus
    started_at:datetime|None=None
    completed_at:datetime|None=None
    duration_ms:float|None=None
    input_summary:dict[str,Any]=Field(default_factory=dict)
    output_summary:dict[str,Any]=Field(default_factory=dict)
    debug_data:dict[str,Any]=Field(default_factory=dict)
    error:str|None=None

class PipelineExecution(BaseModel):
    execution_id:str
    trace_id:str|None=None
    request_id:str|None=None
    type:ExecutionType
    status:ExecutionStatus=ExecutionStatus.RUNNING
    view_level:TraceView=TraceView.USER_VIEW
    started_at:datetime=Field(default_factory=lambda:datetime.now(timezone.utc))
    completed_at:datetime|None=None
    original_query:str|None=None
    final_answer:str|None=None
    document_id:str|None=None
    steps:list[PipelineStep]=Field(default_factory=list)

class PipelineQueryRequest(BaseModel):
    question:str=Field(min_length=1,max_length=10000)
    top_k:int=Field(default=5,ge=1,le=20)
    document_id:str|None=None
    view_level:TraceView=TraceView.USER_VIEW
