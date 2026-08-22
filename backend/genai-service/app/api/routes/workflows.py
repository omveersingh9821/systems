import structlog, asyncio
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from app.api.deps import CurrentUser, EffectivePermissions, get_current_user, require_permission
from app.workflows.compiler import WorkflowCompilationError, WorkflowCompiler
from app.workflows.models import ExecutionPlan, WorkflowDefinition
from app.workflows.repository import get_workflow_repository
from app.workflows.validator import WorkflowValidationError
from app.workflows.executor import WorkflowExecutor, get_execution, get_approval
from app.workflows.events import replay, subscribe, unsubscribe
from app.workflows.jobs import enqueue
log=structlog.get_logger(); router=APIRouter()
@router.post("/workflows",response_model=WorkflowDefinition)
async def save_workflow(body:WorkflowDefinition,user:CurrentUser=Depends(get_current_user),_permissions:EffectivePermissions=Depends(require_permission("genai:agents:use"))): return await get_workflow_repository().save(body,user.userId)
@router.post("/workflows/{workflow_id}/compile",response_model=ExecutionPlan)
async def compile_workflow(workflow_id:str,user:CurrentUser=Depends(get_current_user),_permissions:EffectivePermissions=Depends(require_permission("genai:agents:use"))):
 workflow=await get_workflow_repository().get(workflow_id,user.userId)
 if workflow is None: raise HTTPException(status_code=404,detail="Workflow was not found.")
 try:
  log.info("workflow.compilation_requested",workflow_id=workflow.id,workflow_version=workflow.version,node_count=len(workflow.nodes),edge_count=len(workflow.edges)); plan=WorkflowCompiler().compile(workflow); log.info("workflow.compilation_succeeded",workflow_id=workflow.id,stage_count=len(plan.stages),compiler_version=plan.compiler_version); return plan
 except (WorkflowValidationError,WorkflowCompilationError) as exc:
  log.warning("workflow.compilation_failed",workflow_id=workflow_id,error_type=type(exc).__name__); raise HTTPException(status_code=422,detail=str(exc)) from exc

@router.post("/workflows/{workflow_id}/execute")
async def execute_workflow(workflow_id:str, body:dict, user:CurrentUser=Depends(get_current_user), _permissions:EffectivePermissions=Depends(require_permission("genai:agents:use"))):
 workflow=await get_workflow_repository().get(workflow_id,user.userId)
 if workflow is None: raise HTTPException(status_code=404,detail="Workflow was not found.")
 try:
  from uuid import uuid4
  execution_id=str(uuid4()); await enqueue({'execution_id':execution_id,'workflow_id':workflow_id,'owner_id':user.userId,'input':body.get('input',{})}); return {'execution_id':execution_id,'workflow_id':workflow_id,'status':'QUEUED'}
 except Exception as exc: raise HTTPException(status_code=503,detail='Workflow queue is unavailable.') from exc

@router.get("/workflow-executions/{execution_id}")
async def get_workflow_execution(execution_id:str,user:CurrentUser=Depends(get_current_user), _permissions:EffectivePermissions=Depends(require_permission("genai:agents:use"))):
 execution=get_execution(execution_id,user.userId)
 if execution is None: raise HTTPException(status_code=404,detail="Workflow execution was not found.")
 return execution

@router.get("/workflow-executions/{execution_id}/events")
async def workflow_events(execution_id:str,request:Request,user:CurrentUser=Depends(get_current_user),_permissions:EffectivePermissions=Depends(require_permission("genai:agents:use"))):
 if get_execution(execution_id,user.userId) is None: raise HTTPException(status_code=404,detail='Workflow execution was not found.')
 try: after=int(request.headers.get('last-event-id','0'))
 except ValueError: after=0
 async def stream():
  queue=subscribe(execution_id)
  try:
   for event in replay(execution_id,after): yield f"id: {event.sequence}\nevent: {event.event_type}\ndata: {event.model_dump_json()}\n\n"
   while True:
    try: event=await asyncio.wait_for(queue.get(),timeout=15)
    except asyncio.TimeoutError: yield ': heartbeat\n\n'; continue
    yield f"id: {event.sequence}\nevent: {event.event_type}\ndata: {event.model_dump_json()}\n\n"
  finally: unsubscribe(execution_id,queue)
 return StreamingResponse(stream(),media_type='text/event-stream',headers={'Cache-Control':'no-cache','X-Accel-Buffering':'no'})

@router.post("/workflow-executions/{execution_id}/approvals/{approval_id}")
async def decide_workflow_approval(execution_id:str,approval_id:str,body:dict,user:CurrentUser=Depends(get_current_user),_permissions:EffectivePermissions=Depends(require_permission("genai:agents:use"))):
 execution=get_execution(execution_id,user.userId); approval=get_approval(approval_id,user.userId)
 if execution is None or approval is None or approval.get('execution_id')!=execution_id: raise HTTPException(status_code=404,detail='Approval or execution was not found.')
 decision=body.get('decision');
 if decision not in {'approved','rejected'}: raise HTTPException(status_code=422,detail='Decision must be approved or rejected.')
 try: return await WorkflowExecutor().resume(execution,approval_id,decision,user.userId)
 except ValueError as exc: raise HTTPException(status_code=409,detail=str(exc)) from exc
