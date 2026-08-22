import re, time
from app.workflows.events import publish
from datetime import datetime, timezone
from uuid import uuid4
from typing import Any
from pydantic import BaseModel, Field
from app.agents.service import AgentService
from app.agents.context import ToolExecutionContext
from app.agents.registry import ToolRegistry
from app.workflows.compiler import WorkflowCompiler
from app.workflows.models import WorkflowDefinition

class NodeExecutionResult(BaseModel):
    node_id:str; status:str; output:Any=None; error:str|None=None; started_at:datetime=Field(default_factory=lambda:datetime.now(timezone.utc)); completed_at:datetime|None=None; duration_ms:float|None=None
class WorkflowExecution(BaseModel):
    execution_id:str; workflow_id:str; workflow_version:int; status:str="PENDING"; input:dict[str,Any]=Field(default_factory=dict); nodes:dict[str,NodeExecutionResult]=Field(default_factory=dict); final_output:Any=None; error:str|None=None; waiting_approval_id:str|None=None; current_stage:int=0; started_at:datetime=Field(default_factory=lambda:datetime.now(timezone.utc)); completed_at:datetime|None=None
_executions:dict[str,tuple[str,WorkflowExecution]]={}
_checkpoints:list[dict[str,Any]]=[]
_approvals:dict[str,dict[str,Any]]={}
def checkpoint(run):
    snapshot=run.model_dump(mode='json'); snapshot['checkpoint_schema_version']=1
    item={'checkpoint_id':str(uuid4()),'sequence_number':len([x for x in _checkpoints if x['execution_id']==run.execution_id])+1,'execution_id':run.execution_id,'workflow_id':run.workflow_id,'workflow_version':run.workflow_version,'state':snapshot}; _checkpoints.append(item); return item

def resolve(value:Any, context:WorkflowExecution)->Any:
    if not isinstance(value,str): return value
    match=re.fullmatch(r"\{\{\s*([^}]+?)\s*\}\}",value)
    if not match: return value
    path=match.group(1).split('.')
    if path[0]=='input': current=context.input; path=path[1:]
    elif path[0]=='nodes' and len(path)>=3:
        result=context.nodes.get(path[1]);
        if not result or result.status!='COMPLETED': raise ValueError(f"Missing node output: {match.group(1)}")
        current=result.output; path=path[2:]
    else: raise ValueError("Unsupported variable path.")
    for part in path:
        if isinstance(current,dict) and part in current: current=current[part]
        else: raise ValueError(f"Missing variable: {match.group(1)}")
    return current

class WorkflowExecutor:
    def __init__(self, agent_service=None, registry=None): self.agents=agent_service or AgentService(); self.registry=registry or ToolRegistry()
    async def execute(self, workflow:WorkflowDefinition, *, owner_id:str, input_data:dict[str,Any], execution_id:str|None=None)->WorkflowExecution:
        plan=WorkflowCompiler().compile(workflow); run=WorkflowExecution(execution_id=execution_id or str(uuid4()),workflow_id=workflow.id,workflow_version=workflow.version,input=input_data,status='RUNNING'); _executions[run.execution_id]=(owner_id,run); await publish(run.execution_id,'execution.started',{'workflow_id':workflow.id,'workflow_version':workflow.version})
        for stage in plan.stages:
            run.current_stage=stage.stage_number
            for step in stage.steps:
                if any(run.nodes.get(dep) and run.nodes[dep].status in {'FAILED','SKIPPED'} for dep in step.dependencies): run.nodes[step.node_id]=NodeExecutionResult(node_id=step.node_id,status='SKIPPED'); continue
                started=time.perf_counter(); result=NodeExecutionResult(node_id=step.node_id,status='RUNNING'); run.nodes[step.node_id]=result; await publish(run.execution_id,'node.started',{'node_id':step.node_id,'node_type':step.node_type,'stage_number':stage.stage_number})
                try:
                    result.output=await self._node(step.node_type,step.config,run,owner_id); result.status='COMPLETED'
                    if step.node_type in {'human_approval','approval'}:
                        approval_id=str(uuid4()); _approvals[approval_id]={'approval_id':approval_id,'execution_id':run.execution_id,'workflow_id':run.workflow_id,'workflow_version':run.workflow_version,'node_id':step.node_id,'status':'PENDING','requested_at':datetime.now(timezone.utc).isoformat()}; run.waiting_approval_id=approval_id; run.status='WAITING_FOR_APPROVAL'; checkpoint(run); return run
                except Exception: result.status='FAILED'; result.error='Workflow node execution failed.'; run.status='FAILED'; run.error=result.error; run.completed_at=datetime.now(timezone.utc); result.completed_at=run.completed_at; result.duration_ms=round((time.perf_counter()-started)*1000,2); return run
                result.completed_at=datetime.now(timezone.utc); result.duration_ms=round((time.perf_counter()-started)*1000,2); await publish(run.execution_id,'node.completed',{'node_id':step.node_id,'node_type':step.node_type,'duration_ms':result.duration_ms})
        run.status='COMPLETED'; run.final_output=next((n.output for n in reversed(list(run.nodes.values())) if n.status=='COMPLETED'),None); run.completed_at=datetime.now(timezone.utc); checkpoint(run); await publish(run.execution_id,'execution.completed',{}); return run
    async def _node(self,node_type,config,run,owner_id):
        if node_type in {'manual_trigger','chat_trigger','trigger'}: return run.input
        if node_type in {'human_approval','approval'}: return {'approval_required': True}
        if node_type=='agent':
            question=resolve(config.get('question','{{input.question}}'),run); state=await self.agents.run(question,owner_id=owner_id,thread_id=None,execution_mode='single_agent'); return {'answer':state.answer,'execution_id':state.execution_id}
        if node_type=='tool':
            args={key:resolve(value,run) for key,value in config.get('arguments',{}).items()}; tool=self.registry.resolve(config['tool_name']); validated=tool.arguments_schema.model_validate(args); return await self.registry.execute(config['tool_name'],validated,context=ToolExecutionContext(user_id=owner_id,execution_id=run.execution_id,permissions={'genai:agents:use'},authorization_required=False))
        if node_type=='condition':
            left=resolve(config.get('left'),run); right=resolve(config.get('right'),run); op=config.get('operator','equals'); checks={'equals':left==right,'not_equals':left!=right,'greater_than':left>right,'greater_than_or_equal':left>=right,'less_than':left<right,'less_than_or_equal':left<=right,'exists':left is not None,'not_exists':left is None};
            if op not in checks: raise ValueError('Unsupported condition operator.')
            return {'value':checks[op],'branch':'true' if checks[op] else 'false'}
        raise ValueError(f'Unsupported node type: {node_type}')

    async def resume(self, run, approval_id, decision, owner_id):
        approval=_approvals.get(approval_id)
        if not approval or approval['execution_id']!=run.execution_id or approval['status']!='PENDING': raise ValueError('Approval is not pending.')
        approval['status']='APPROVED' if decision=='approved' else 'REJECTED'; approval['decided_by']=owner_id; approval['decided_at']=datetime.now(timezone.utc).isoformat()
        run.waiting_approval_id=None
        if decision!='approved': run.status='REJECTED'; checkpoint(run); return run
        run.status='COMPLETED'; run.final_output={'approval':'approved'}; checkpoint(run); return run

def get_execution(execution_id:str, owner_id:str):
    item=_executions.get(execution_id); return item[1] if item and item[0]==owner_id else None
def get_approval(approval_id:str, owner_id:str):
    approval=_approvals.get(approval_id); run=_executions.get(approval.get('execution_id','')) if approval else None
    return approval if approval and run and run[0]==owner_id else None
