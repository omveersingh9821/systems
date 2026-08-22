import asyncio
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4
from pydantic import BaseModel, Field

class WorkflowExecutionEvent(BaseModel):
    event_id:str=Field(default_factory=lambda:str(uuid4())); execution_id:str; sequence:int; event_type:str; schema_version:int=1; timestamp:datetime=Field(default_factory=lambda:datetime.now(timezone.utc)); data:dict[str,Any]=Field(default_factory=dict)
_events:dict[str,list[WorkflowExecutionEvent]]={}; _subscribers:dict[str,list[asyncio.Queue]]={}
async def publish(execution_id:str,event_type:str,data:dict[str,Any]|None=None):
    event=WorkflowExecutionEvent(execution_id=execution_id,sequence=len(_events.get(execution_id,[]))+1,event_type=event_type,data=data or {}); _events.setdefault(execution_id,[]).append(event)
    for queue in list(_subscribers.get(execution_id,[])): await queue.put(event)
    return event
def replay(execution_id:str,after:int=0): return [event for event in _events.get(execution_id,[]) if event.sequence>after]
def subscribe(execution_id:str):
    queue=asyncio.Queue(); _subscribers.setdefault(execution_id,[]).append(queue); return queue
def unsubscribe(execution_id:str,queue):
    if queue in _subscribers.get(execution_id,[]): _subscribers[execution_id].remove(queue)
