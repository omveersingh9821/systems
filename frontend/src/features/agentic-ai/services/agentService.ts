import axios from 'axios';
import type {AgentExecutionEvent,AgentState,AgentToolDefinition} from '../types/agent';
const BASE='http://localhost:8000/api/v1/agents';
export const agentService={
 run:async(question:string,maxIterations=5,threadId?:string):Promise<AgentState>=>(await axios.post(`${BASE}/runs`,{question,max_iterations:maxIterations,thread_id:threadId})).data,
 execution:async(executionId:string):Promise<AgentState>=>(await axios.get(`${BASE}/executions/${executionId}`)).data,
 thread:async(threadId:string)=>(await axios.get(`${BASE}/threads/${threadId}`)).data,
 stream:async(question:string,onEvent:(event:AgentExecutionEvent)=>void,signal?:AbortSignal,threadId?:string,maxIterations=5,executionMode:'single_agent'|'multi_agent'='single_agent'):Promise<void>=>{
  const token=localStorage.getItem('dropbox_jwt'); const response=await fetch(`${BASE}/execute/stream`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({question,max_iterations:maxIterations,execution_mode:executionMode,...(threadId?{thread_id:threadId}:{})}),signal});
  if(response.status===401||response.status===403)throw new Error('Your session is not authorized. Please sign in again.');
  if(!response.ok||!response.body)throw new Error('The agent streaming service is unavailable.');
  const reader=response.body.getReader();const decoder=new TextDecoder();let buffer='';
  while(true){const {done,value}=await reader.read();buffer+=decoder.decode(value,{stream:!done});const frames=buffer.split('\n\n');buffer=frames.pop()??'';for(const frame of frames){const data=frame.split('\n').find(line=>line.startsWith('data: '));if(data)onEvent(JSON.parse(data.slice(6)) as AgentExecutionEvent)}if(done)break;}
 },
 tools:async():Promise<AgentToolDefinition[]>=>(await axios.get(`${BASE}/tools`)).data,
 health:async():Promise<{status:string;tools:AgentToolDefinition[]}>=>(await axios.get(`${BASE}/tools/health`)).data,
 approval:async(approvalId:string)=>(await axios.get(`${BASE}/approvals/${approvalId}`)).data,
 approve:async(approvalId:string)=>(await axios.post(`${BASE}/approvals/${approvalId}/approve`,{})).data,
 reject:async(approvalId:string)=>(await axios.post(`${BASE}/approvals/${approvalId}/reject`,{})).data,
};
