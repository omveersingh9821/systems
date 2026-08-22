import type {ArchitectureNode} from '../types/capstone';
export const currentArchitecture:ArchitectureNode[]=[
 {key:'react',label:'React',detail:'Existing layout, routing, RBAC, Docs, Agentic AI learning, and RAG visualizations.',status:'implemented'},
 {key:'genai',label:'GenAI Service',detail:'Existing FastAPI service with typed configuration and structured logging.',status:'implemented'},
 {key:'rag',label:'RAG System',detail:'Existing secured retrieval pipeline with hybrid search, RRF, reranking, and context.',status:'implemented'},
 {key:'agent',label:'Agent Foundation',detail:'Existing bounded AgentRunner, ToolRegistry, and SearchKnowledgeBaseTool.',status:'implemented'},
 {key:'llm',label:'LiteLLM',detail:'Existing provider abstraction for model generation and tool calls.',status:'implemented'},
 {key:'observability',label:'Observability',detail:'Existing OpenTelemetry, Langfuse, metrics, and execution traces.',status:'implemented'},
];
export const targetArchitecture:ArchitectureNode[]=[
 {key:'foundation',label:'Existing Foundation',detail:'Keep all current RAG, agent, auth, and observability capabilities.',status:'implemented'},
 {key:'langgraph',label:'LangGraph Runtime',detail:'Planned explicit graph state and transitions.',status:'planned'},
 {key:'visualization',label:'Agent Graph Visualization',detail:'Planned live graph execution view.',status:'planned'},
 {key:'studio',label:'Visual Workflow Builder',detail:'Planned n8n-style workflow authoring.',status:'planned'},
 {key:'engine',label:'Workflow Engine',detail:'Planned backend validator, compiler, and executors.',status:'planned'},
 {key:'streaming',label:'SSE Streaming',detail:'Planned incremental execution events.',status:'planned'},
 {key:'memory',label:'Memory + Checkpoints',detail:'Planned persistence and resume capabilities.',status:'planned'},
];
