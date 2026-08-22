import {useMemo,useState} from 'react';
import {Activity,CheckCircle2,Circle,Loader2,Play,XCircle} from 'lucide-react';
import {agentService} from '../../agentic-ai/services/agentService';
import type {AgentState} from '../../agentic-ai/types/agent';
import {initialExecutionVisualState,reduceExecutionEvents,type ExecutionNode} from '../types/execution';

const nodes:ExecutionNode[]=['START','AGENT','TOOL','END'];
const statusIcon=(status:string)=>(status==='completed'?<CheckCircle2 size={16}/>:status==='failed'?<XCircle size={16}/>:status==='running'?<Loader2 className="animate-spin" size={16}/>:<Circle size={16}/>);

export default function ExecutionVisualizer(){
  const [question,setQuestion]=useState('How many paid leave days are available?');
  const [execution,setExecution]=useState<AgentState>();
  const [threadId,setThreadId]=useState('');
  const [loading,setLoading]=useState(false); const [error,setError]=useState('');
  const visual=useMemo(()=>execution?reduceExecutionEvents(initialExecutionVisualState(execution.execution_id||execution.request_id),execution.events):initialExecutionVisualState(),[execution]);
  async function run(){setLoading(true);setError('');try{const result=await agentService.run(question,5,threadId||undefined);setThreadId(result.thread_id||'');setExecution(result)}catch(e){setError(e instanceof Error?e.message:'Agent execution failed.')}finally{setLoading(false)}}
  return <section className="capstone-execution"><div className="capstone-section-heading"><span><Activity size={14}/> REAL AGENT EXECUTION</span><h2>State + event visualization</h2><p>Runs the existing bounded AgentRunner and renders its captured events. No frontend timers simulate progress.</p></div><div className="capstone-execution-controls"><input value={question} onChange={e=>setQuestion(e.target.value)} aria-label="Agent question"/><button onClick={run} disabled={loading||!question.trim()}><Play size={14}/>{loading?'Running…':'Run Agent'}</button></div>{error&&<p className="capstone-execution-error"><XCircle size={14}/>{error}</p>}{execution&&<><div className="capstone-execution-meta"><span>Thread <code>{execution.thread_id||threadId}</code></span><span>Execution <code>{execution.execution_id||execution.request_id}</code></span><span>Status <b>{execution.status}</b></span><span>Iteration <b>{execution.current_iteration}/{execution.max_iterations}</b></span></div><div className="capstone-agent-graph">{nodes.map((node,index)=><div className="capstone-agent-graph-step" key={node}><div className={`capstone-agent-node ${visual.nodes[node]}`}>{statusIcon(visual.nodes[node])}<b>{node}</b><small>{visual.nodes[node]}</small></div>{index<nodes.length-1&&<span className="capstone-agent-edge">↓</span>}</div>)}</div><div className="capstone-event-timeline"><h3>Ordered execution events</h3>{visual.events.map(event=><div className="capstone-event" key={event.id}><span>{event.step_number}</span><b>{event.event_type||event.type}</b><small>{event.node||'runtime'} · iteration {event.iteration}</small></div>)}</div>{execution.answer&&<div className="capstone-answer"><b>Final answer</b><p>{execution.answer}</p></div>}</>}</section>
}
