import type {AgentExecutionEvent,AgentState} from '../../agentic-ai/types/agent';

export type ExecutionNode='START'|'AGENT'|'TOOL'|'END';
export type NodeVisualStatus='pending'|'running'|'completed'|'failed'|'skipped';
export interface ExecutionVisualState{executionId:string;status:AgentState['status'];currentNode:ExecutionNode;nodes:Record<ExecutionNode,NodeVisualStatus>;events:AgentExecutionEvent[];lastSequence:number;error?:string|null}

export const initialExecutionVisualState=(executionId=''):ExecutionVisualState=>({executionId,status:'PENDING',currentNode:'START',nodes:{START:'pending',AGENT:'pending',TOOL:'pending',END:'pending'},events:[],lastSequence:0,error:null});

export function reduceExecution(state:ExecutionVisualState,event:AgentExecutionEvent):ExecutionVisualState{
  if(event.request_id!==state.executionId||event.step_number<=state.lastSequence||state.events.some(item=>item.id===event.id)) return state;
  const next={...state,nodes:{...state.nodes},events:[...state.events,event],lastSequence:event.step_number};
  const node=(event.node||'').toUpperCase() as ExecutionNode;
  if(event.event_type==='EXECUTION_STARTED'){next.status='RUNNING';next.currentNode='START';next.nodes.START='completed';}
  if(event.event_type==='NODE_STARTED'){next.currentNode=node==='AGENT'?'AGENT':node;next.nodes[next.currentNode]='running';}
  if(event.event_type==='NODE_COMPLETED'){next.nodes[node==='AGENT'?'AGENT':node]='completed';}
  if(event.event_type==='TOOL_REQUESTED'){next.currentNode='TOOL';next.nodes.TOOL='running';}
  if(event.event_type==='TOOL_STARTED'){next.currentNode='TOOL';next.nodes.TOOL='running';}
  if(event.event_type==='TOOL_COMPLETED'){next.nodes.TOOL=event.status==='FAILED'?'failed':'completed';}
  if(event.event_type==='EXECUTION_COMPLETED'){next.status='COMPLETED';next.currentNode='END';next.nodes.END='completed';}
  if(event.event_type==='EXECUTION_FAILED'){next.status='FAILED';next.currentNode=node==='TOOL'?'TOOL':'END';next.nodes[next.currentNode]='failed';next.error=typeof event.metadata.error==='string'?event.metadata.error:'Execution failed';}
  return next;
}

export function reduceExecutionEvents(state:ExecutionVisualState,events:AgentExecutionEvent[]){return [...events].sort((a,b)=>a.step_number-b.step_number).reduce(reduceExecution,state)}
