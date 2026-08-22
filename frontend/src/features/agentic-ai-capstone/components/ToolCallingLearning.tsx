import {ArrowDown,CheckCircle2,ShieldCheck,Wrench} from 'lucide-react';

const steps=[
  ['LLM request','The model requests a named tool; it never executes backend code.'],
  ['Validate','The registry resolves the tool and Pydantic validates untrusted arguments.'],
  ['Authorize','The authenticated backend context and existing permission boundary are applied.'],
  ['ToolRegistry','The allow-list resolves the provider-neutral tool definition dynamically.'],
  ['Execute','The existing tool calls its service boundary, such as SearchKnowledgeBaseTool → RAGService.'],
  ['Tool result','A bounded result or safe error is added to Agent State before the next LLM turn.'],
] as const;
export default function ToolCallingLearning(){return <section className="capstone-tool-learning"><div className="capstone-section-heading"><span><Wrench size={14}/> PHASE 4 · SAFE TOOL EXECUTION</span><h2>Request, validate, authorize, execute</h2><p>Tool calling is a controlled boundary between model intent and backend capabilities.</p></div><div className="capstone-tool-flow">{steps.map(([title,detail],index)=><div className="capstone-tool-step" key={title}><article><div><CheckCircle2 size={15}/></div><b>{title}</b><p>{detail}</p></article>{index<steps.length-1&&<ArrowDown className="capstone-tool-arrow" size={16}/>}</div>)}</div><div className="capstone-tool-note"><ShieldCheck size={16}/><span><b>Security rule:</b> the LLM can request a tool, but only the authenticated AgentRunner and ToolRegistry can execute it.</span></div></section>}
