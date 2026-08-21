export type ConceptStatus='implemented'|'partial'|'planned';
export interface RagConcept {id:string;title:string;summary:string;topics:string[];status:ConceptStatus;doc:string}

// Source of truth for the frontend RAG learning map. The repository rule requires
// every future GenAI feature to add or update its entry here and its Markdown doc.
export const ragConcepts:RagConcept[]=[
  {id:'01',title:'Document Ingestion',status:'implemented',doc:'Document ingestion',summary:'Authenticated upload, S3 persistence, extraction, lifecycle state, and owned deletion.',topics:['PDF/TXT/Markdown','extraction','S3','status']},
  {id:'02',title:'Chunking & Visualization',status:'implemented',doc:'Chunk visualization',summary:'Token windows, overlap, stable IDs, offsets, pagination, searching, and the reusable chunk viewer.',topics:['tokens','overlap','offsets','pages']},
  {id:'03',title:'Embeddings',status:'implemented',doc:'Embeddings',summary:'Provider-neutral text-to-vector conversion with validated model, dimensions, batching, usage, and retries.',topics:['vectors','dimensions','batching','retry']},
  {id:'04',title:'Vector Database',status:'implemented',doc:'Vector database',summary:'Pinecone storage and similarity search with mandatory owner filters and stable chunk metadata.',topics:['Pinecone','cosine similarity','metadata','tenant isolation']},
  {id:'05',title:'Retrieval & RAG',status:'implemented',doc:'Retrieval and RAG',summary:'Retrieval, context building, server-owned prompts, grounded generation, streaming, and citations.',topics:['Top K','context','prompts','SSE']},
  {id:'06',title:'LLM Infrastructure',status:'implemented',doc:'06 LLM infrastructure',summary:'LiteLLM provider abstraction, normalized usage, routing, bounded retry, fallback, streaming, and cost estimates.',topics:['LiteLLM','routing','fallback','tokens']},
  {id:'07',title:'AI Observability',status:'implemented',doc:'07 observability',summary:'OpenTelemetry and Langfuse traces, metrics, correlation, privacy controls, and safe structured logs.',topics:['traces','spans','metrics','privacy']},
  {id:'08',title:'Reranking & Evaluation',status:'partial',doc:'RAG quality',summary:'Reranking is integrated with fallback and score visibility. The complete persisted evaluation runner remains future work.',topics:['cross-encoder','Top N → Top K','Recall@K','MRR']},
  {id:'09',title:'Hybrid Search & Filtering',status:'implemented',doc:'09 hybrid search',summary:'Pinecone vector retrieval plus incremental BM25, RRF fusion, allow-listed filters, and security-before-search.',topics:['BM25','RRF','hybrid','security filters']},
  {id:'10',title:'Query Transformation',status:'implemented',doc:'10 query transformation',summary:'Conservative routing across Direct, Rewrite, Multi-Query, HyDE, and Decomposition with safe fallback.',topics:['rewrite','multi-query','HyDE','decompose']},
  {id:'11',title:'Real Pipeline Visualization',status:'implemented',doc:'RAG pipeline visualization',summary:'Permission-aware real execution traces, constellation replay, animated dependencies, reranking movement, and chunk drill-down.',topics:['trace replay','3D graph','RBAC views','actual data']},
  {id:'12',title:'Agentic AI',status:'implemented',doc:'Agentic AI phases 1–3',summary:'Bounded LiteLLM tool calling, validated RAG tools, explicit state, multiple iterations, parallel calls, safe events, and interactive simulation/live visualization.',topics:['agents','tools','state','bounded loop']},
];
