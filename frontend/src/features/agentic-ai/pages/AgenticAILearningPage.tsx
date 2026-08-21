import { useEffect, useMemo, useState } from 'react';
import { Activity, BookOpen, BrainCircuit, Database, FlaskConical, Radio, ShieldCheck } from 'lucide-react';
import TopicSidebar from '../components/TopicSidebar';
import FlowControls from '../components/FlowControls';
import AgentStatePanel from '../components/AgentStatePanel';
import MessageTimeline from '../components/MessageTimeline';
import ToolCallPanel from '../components/ToolCallPanel';
import ExecutionTrace from '../components/ExecutionTrace';
import TopicVisualization from '../components/TopicVisualizations';
import ToolRegistryLearning from '../components/ToolRegistryLearning';
import { agentTopics } from '../config/topics';
import { scenarios } from '../config/scenarios';
import { useAgentSimulation } from '../hooks/useAgentSimulation';
import { useAgentState } from '../hooks/useAgentState';
import { agentService } from '../services/agentService';
import type { AgentToolDefinition } from '../types/agent';

export default function AgenticAILearningPage() {
  const sim = useAgentSimulation(); const live = useAgentState();
  const [mode, setMode] = useState<'simulation' | 'live'>('simulation');
  const [subTab, setSubTab] = useState<'learning' | 'registry'>('learning');
  const [topicKey, setTopicKey] = useState(agentTopics[0].key); const [question, setQuestion] = useState(scenarios[0].question);
  const [tools, setTools] = useState<AgentToolDefinition[]>([{ name: 'search_knowledge_base', description: 'Search owned documents through the existing RAG service.', input_schema: { properties: { query: { type: 'string' }, top_k: { type: 'integer' } } } }]);
  useEffect(() => { agentService.tools().then(setTools).catch(() => {}); }, []); useEffect(() => setQuestion(sim.scenario.question), [sim.scenario]);
  const topic = agentTopics.find(t => t.key === topicKey)!; const state = mode === 'live' ? (live.state || sim.state) : sim.state; const groups = useMemo(() => new Set(agentTopics.map(t => t.group)).size, []);
  return <div className="agent-learning-page"><header className="agent-hero"><div><span className="agent-eyebrow"><BrainCircuit size={14}/> Interactive learning + real runtime</span><h1>Agentic AI Learning & Visualization</h1><p>Explore bounded decisions, validated tools, state updates, loops, errors, and safe traces.</p></div><div className="agent-hero-stats"><span><b>{agentTopics.length}</b> topics</span><span><b>{groups}</b> phases</span><span><b>{tools.length}</b> tools</span></div></header>
    <div className="agent-sub-tabs"><button className={subTab === 'learning' ? 'active' : ''} onClick={() => setSubTab('learning')}><BookOpen size={15}/> Learning 1 · Agent Runtime</button><button className={subTab === 'registry' ? 'active' : ''} onClick={() => setSubTab('registry')}><Database size={15}/> Learning 2 · Tools Registry</button><span><ShieldCheck size={14}/> Structured execution only · no chain-of-thought</span></div>
    {subTab === 'registry' ? <ToolRegistryLearning initialTools={tools}/> : <><div className="agent-mode-bar"><button className={mode === 'simulation' ? 'active' : ''} onClick={() => setMode('simulation')}><FlaskConical size={15}/> Simulation</button><button className={mode === 'live' ? 'active' : ''} onClick={() => setMode('live')}><Radio size={15}/> Live genai-service</button></div><div className="agent-workspace"><TopicSidebar selected={topicKey} onSelect={setTopicKey}/><main className="agent-main"><section className="agent-topic-header"><div><span>{topic.group} · Topic {topic.order}</span><h2>{topic.title}</h2><p>{topic.description}</p></div><BookOpen size={28}/></section><section className="agent-execution-card"><div className="agent-runbar">{mode === 'simulation' ? <><select value={sim.scenarioId} onChange={e => sim.setScenarioId(e.target.value)}>{scenarios.map(s => <option value={s.id} key={s.id}>{s.title}</option>)}</select><FlowControls playing={sim.playing} onRun={sim.run} onPause={sim.pause} onStep={sim.step} onReset={sim.reset} speed={sim.speed} onSpeed={sim.setSpeed}/></> : <><input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask your knowledge-base agent…"/><button className="live-run" disabled={live.loading || !question.trim()} onClick={() => live.run(question)}>{live.loading ? 'Running…' : 'Run Live Agent'}</button></>}</div>{live.error && mode === 'live' && <p className="agent-live-error">{live.error}</p>}<TopicVisualization topic={topic} state={state} tools={tools}/></section><div className="agent-inspection-grid"><AgentStatePanel state={state}/><section className="agent-inspector"><h3><Activity size={15}/> Execution Inspector</h3><details open><summary>Messages</summary><MessageTimeline messages={state.messages}/></details><details><summary>Tool Calls</summary><ToolCallPanel calls={state.tool_calls}/></details><details><summary>Event Timeline</summary><ExecutionTrace events={state.events}/></details></section></div><section className="agent-learning-panel"><article><h3>Simple explanation</h3><p>{topic.description}</p></article><article><h3>Why it exists</h3><p>{topic.why}</p></article><article><h3>Real-world example</h3><p>{topic.example}</p></article><article><h3>Important terms</h3><div>{topic.terms.map(t => <code key={t}>{t}</code>)}</div></article><article className="takeaway"><h3>Key takeaway</h3><p>{topic.takeaway}</p></article></section></main></div></>}
  </div>;
}
