import {useMemo,useRef,useState} from 'react';
import {Bot,BrainCircuit,CheckCircle2,Database,GitBranch,MessageSquare,Play,RefreshCw,ShieldCheck,Wrench} from 'lucide-react';
import type {AgentState} from '../types/agent';

type NodeId='user'|'runtime'|'llm'|'decision'|'registry'|'validation'|'tool'|'result'|'state'|'answer';
type Point={x:number;y:number};
const defaults:Record<NodeId,Point>={user:{x:36,y:228},runtime:{x:210,y:228},llm:{x:390,y:92},decision:{x:575,y:92},registry:{x:575,y:242},validation:{x:575,y:385},tool:{x:760,y:385},result:{x:760,y:242},state:{x:390,y:242},answer:{x:760,y:92}};
const nodes:Array<{id:NodeId;label:string;description:string;icon:React.ElementType;tone:string}>=[
 {id:'user',label:'User Question',description:'Goal enters runtime',icon:MessageSquare,tone:'blue'},
 {id:'runtime',label:'Agent Runtime',description:'State · limits · loop',icon:BrainCircuit,tone:'purple'},
 {id:'llm',label:'LLM / LiteLLM',description:'Select action or answer',icon:Bot,tone:'violet'},
 {id:'decision',label:'Tool Needed?',description:'Structured decision',icon:GitBranch,tone:'amber'},
 {id:'registry',label:'Tool Registry',description:'Resolve allow-listed tool',icon:Database,tone:'cyan'},
 {id:'validation',label:'Validate Arguments',description:'Pydantic schema gate',icon:ShieldCheck,tone:'green'},
 {id:'tool',label:'Execute Tool',description:'Authenticated RAG call',icon:Wrench,tone:'orange'},
 {id:'result',label:'Tool Result',description:'Safe observation',icon:CheckCircle2,tone:'green'},
 {id:'state',label:'Update State',description:'Append tool message',icon:RefreshCw,tone:'cyan'},
 {id:'answer',label:'Final Answer',description:'Terminal response',icon:Play,tone:'blue'},
];
const edges:Array<{from:NodeId;to:NodeId;label?:string;loop?:boolean}>=[
 {from:'user',to:'runtime'},{from:'runtime',to:'llm'},{from:'llm',to:'decision'},
 {from:'decision',to:'answer',label:'NO'},{from:'decision',to:'registry',label:'YES'},
 {from:'registry',to:'validation'},{from:'validation',to:'tool'},{from:'tool',to:'result'},
 {from:'result',to:'state'},{from:'state',to:'llm',label:'NEXT ITERATION',loop:true},
];
const eventNode:Record<string,NodeId>={agent_started:'runtime',llm_started:'llm',llm_tool_calls:'decision',tool_registry_resolved:'registry',tool_arguments_validated:'validation',tool_started:'tool',tool_completed:'result',tool_failed:'result',agent_state_updated:'state',llm_final_answer:'answer',agent_completed:'answer',agent_failed:'runtime',max_iterations_reached:'runtime'};

function curve(a:Point,b:Point,loop=false){const ax=a.x+144,ay=a.y+34,bx=b.x,by=b.y+34;if(loop)return `M ${ax} ${ay} C ${ax-30} ${ay-155}, ${bx+185} ${by+170}, ${bx+72} ${by+42}`;const dx=Math.max(55,Math.abs(bx-ax)*.48);return `M ${ax} ${ay} C ${ax+dx} ${ay}, ${bx-dx} ${by}, ${bx} ${by}`}

export default function AgentFlowVisualizer({state,onSelect}:{state:AgentState;onSelect?:(id:string)=>void}){
 const [positions,setPositions]=useState(defaults);const [selected,setSelected]=useState<NodeId>();const [zoom,setZoom]=useState(1);const [pan,setPan]=useState({x:0,y:0});const drag=useRef<{id:NodeId;dx:number;dy:number}|null>(null);const canvasPan=useRef<{x:number;y:number;startX:number;startY:number}|null>(null);
 const latest=state.events[state.events.length-1];const active=eventNode[latest?.type]||'user';const visited=useMemo(()=>new Set(state.events.map(e=>eventNode[e.type]).filter(Boolean)),[state.events]);
 const activeEdge=(from:NodeId,to:NodeId)=>{const a=nodes.findIndex(n=>n.id===from),b=nodes.findIndex(n=>n.id===to);const current=nodes.findIndex(n=>n.id===active);return visited.has(from)&&visited.has(to)&&(current===b||current>b||to==='llm'&&active==='llm')&&a!==-1};
 const move=(event:React.PointerEvent<HTMLDivElement>)=>{const rect=event.currentTarget.getBoundingClientRect();if(drag.current){setPositions(p=>({...p,[drag.current!.id]:{x:Math.max(8,Math.min(820,(event.clientX-rect.left-pan.x)/zoom-drag.current!.dx/zoom)),y:Math.max(8,Math.min(475,(event.clientY-rect.top-pan.y)/zoom-drag.current!.dy/zoom))}}))}else if(canvasPan.current){setPan({x:canvasPan.current.x+event.clientX-canvasPan.current.startX,y:canvasPan.current.y+event.clientY-canvasPan.current.startY})}};
 const reset=()=>{setPositions(defaults);setPan({x:0,y:0});setZoom(1)};
 return <div className="agent-node-editor-shell"><div className="agent-editor-toolbar"><span><i/> Agent execution canvas</span><small>Drag nodes · drag empty canvas to pan · scroll to zoom · click to inspect</small><button onClick={()=>setZoom(z=>Math.max(.65,Math.min(1.5,z-.1)))} title="Zoom out">−</button><b className="agent-zoom-label">{Math.round(zoom*100)}%</b><button onClick={()=>setZoom(z=>Math.max(.65,Math.min(1.5,z+.1)))} title="Zoom in">+</button><button onClick={reset}>Reset layout</button></div><div className="agent-node-editor" onPointerMove={move} onPointerUp={()=>{drag.current=null;canvasPan.current=null}} onPointerLeave={()=>{drag.current=null;canvasPan.current=null}} onPointerDown={event=>{if(event.target===event.currentTarget){canvasPan.current={x:pan.x,y:pan.y,startX:event.clientX,startY:event.clientY}}}} onWheel={event=>{event.preventDefault();setZoom(z=>Math.max(.65,Math.min(1.5,z+(event.deltaY<0?.05:-.05))))}}>
  <div className="agent-canvas-world" style={{position:'absolute',inset:0,width:980,height:550,transformOrigin:'0 0',transform:`translate(${pan.x}px,${pan.y}px) scale(${zoom})`}}><div className="agent-editor-grid"/>
  <svg className="agent-editor-wires" viewBox="0 0 980 550" preserveAspectRatio="none"><defs><marker id="agent-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"/></marker></defs>{edges.map(edge=>{const lit=activeEdge(edge.from,edge.to);const path=curve(positions[edge.from],positions[edge.to],edge.loop);const midX=(positions[edge.from].x+positions[edge.to].x+144)/2;const midY=(positions[edge.from].y+positions[edge.to].y+68)/2;return <g key={`${edge.from}-${edge.to}`} className={lit?'wire-active':''}><path className="wire-hit" d={path}/><path className="wire-base" markerEnd="url(#agent-arrow)" d={path}/>{lit&&<path className="wire-pulse" d={path}/>} {edge.label&&<text x={midX} y={midY-7}>{edge.label}</text>}</g>})}</svg>
  {nodes.map(node=>{const Icon=node.icon;const isActive=active===node.id&&state.status==='RUNNING';const isDone=visited.has(node.id);return <button key={node.id} className={`agent-editor-node tone-${node.tone} ${isActive?'is-active':''} ${isDone?'is-complete':''} ${selected===node.id?'is-selected':''}`} style={{left:positions[node.id].x,top:positions[node.id].y}} onPointerDown={e=>{const rect=e.currentTarget.getBoundingClientRect();drag.current={id:node.id,dx:e.clientX-rect.left,dy:e.clientY-rect.top};e.currentTarget.setPointerCapture(e.pointerId)}} onClick={()=>{setSelected(node.id);onSelect?.(node.id)}}><span className="node-input-port"/><span className="node-icon"><Icon size={16}/></span><span className="node-copy"><strong>{node.label}</strong><small>{node.id==='runtime'?`Iteration ${state.current_iteration} / ${state.max_iterations}`:node.description}</small></span><span className="node-output-port"/>{isActive&&<span className="node-running">RUNNING</span>}{isDone&&!isActive&&<CheckCircle2 className="node-check" size={13}/>}</button>})}
  <div className="agent-editor-legend"><span><i className="pending"/>Pending</span><span><i className="running"/>Running</span><span><i className="done"/>Completed</span><span>↶ loop</span></div></div>
 </div>{selected&&<div className="agent-node-selection"><b>{nodes.find(n=>n.id===selected)?.label}</b><span>{nodes.find(n=>n.id===selected)?.description}</span><code>{selected===active?'Current execution step':visited.has(selected)?'Completed in this execution':'Waiting for execution'}</code></div>}</div>
}
