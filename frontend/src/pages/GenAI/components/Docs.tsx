import {
  Bot, ArrowRight, ArrowDown, Server, Database, Layers, Zap,
  FileText, HardDrive, Shield, BrainCircuit, Network,
} from 'lucide-react';
import { ragConcepts } from '../ragConcepts';

// ── Shared building blocks ────────────────────────────────────────────────────

function Section({ icon: Icon, title, color = 'blue', children }: {
  icon: React.ElementType; title: string; color?: string; children: React.ReactNode;
}) {
  const colors: Record<string, string> = {
    blue:   'bg-blue-500/10 text-blue-400 border-blue-500/20',
    purple: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    emerald:'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    amber:  'bg-amber-500/10 text-amber-400 border-amber-500/20',
    rose:   'bg-rose-500/10 text-rose-400 border-rose-500/20',
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${colors[color]}`}>
          <Icon size={15} />
        </div>
        <h2 className="text-sm font-semibold text-gray-200 uppercase tracking-wider">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-gray-900 border border-gray-800 rounded-xl p-5 ${className}`}>
      {children}
    </div>
  );
}

function FlowBox({ label, sub, color = 'blue' }: { label: string; sub?: string; color?: string }) {
  const colors: Record<string, string> = {
    blue:   'bg-blue-600/10 border-blue-500/30 text-blue-300',
    purple: 'bg-purple-600/10 border-purple-500/30 text-purple-300',
    emerald:'bg-emerald-600/10 border-emerald-500/30 text-emerald-300',
    amber:  'bg-amber-600/10 border-amber-500/30 text-amber-300',
    gray:   'bg-gray-800 border-gray-700 text-gray-300',
    rose:   'bg-rose-600/10 border-rose-500/30 text-rose-300',
  };
  return (
    <div className={`border rounded-lg px-3 py-2 text-center ${colors[color]}`}>
      <div className="text-xs font-semibold">{label}</div>
      {sub && <div className="text-[10px] opacity-60 mt-0.5">{sub}</div>}
    </div>
  );
}

function Arrow({ dir = 'right' }: { dir?: 'right' | 'down' }) {
  return dir === 'down'
    ? <ArrowDown size={14} className="text-gray-600 mx-auto" />
    : <ArrowRight size={14} className="text-gray-600 flex-shrink-0" />;
}

function Endpoint({ method, path, desc, auth, status: statusCode }: {
  method: string; path: string; desc: string; auth?: string; status?: string;
}) {
  const mc: Record<string, string> = {
    GET:    'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    POST:   'bg-blue-500/10 text-blue-400 border-blue-500/30',
    DELETE: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
  };
  return (
    <div className="py-3 border-b border-gray-800/60 last:border-0 space-y-1.5">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`border rounded px-2 py-0.5 text-[10px] font-bold font-mono ${mc[method]}`}>{method}</span>
        <span className="font-mono text-[11px] text-gray-300">{path}</span>
        {statusCode && <span className="font-mono text-[10px] text-gray-600">{statusCode}</span>}
      </div>
      <p className="text-[11px] text-gray-500">{desc}</p>
      {auth && (
        <span className="inline-block border border-purple-500/30 rounded px-1.5 py-0.5 text-[10px] font-mono text-purple-400 bg-purple-500/10">
          {auth}
        </span>
      )}
    </div>
  );
}

// ── Feature: Architecture ─────────────────────────────────────────────────────

function ArchitectureSection() {
  return (
    <Section icon={Server} title="Architecture" color="blue">
      <Card>
        <p className="text-xs text-gray-400 mb-5 leading-relaxed">
          The GenAI service is an independent Python/FastAPI microservice.
          It uses <span className="text-blue-400">LiteLLM</span> as a gateway
          to any LLM provider and <span className="text-blue-400">Pinecone</span> as
          a cloud vector database — no local infrastructure needed for either.
        </p>
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <FlowBox label="React Frontend" sub="port 5173" color="gray" />
            <Arrow />
            <FlowBox label="GenAI Service" sub="FastAPI · port 8000" color="blue" />
            <Arrow />
            <FlowBox label="LiteLLM Gateway" sub="OpenAI / Anthropic / Gemini" color="purple" />
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <FlowBox label="GenAI Service" sub="FastAPI · port 8000" color="blue" />
            <Arrow />
            <FlowBox label="Pinecone" sub="cloud vector DB" color="emerald" />
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <FlowBox label="GenAI Service" sub="FastAPI · port 8000" color="blue" />
            <Arrow />
            <FlowBox label="Auth Service" sub="JWT verified locally" color="amber" />
          </div>
        </div>
        <p className="text-[10px] text-gray-600 text-center mt-4">
          JWT tokens are verified locally (shared secret) — no auth-service call per request
        </p>
      </Card>
    </Section>
  );
}

// ── Feature: Document Ingestion ───────────────────────────────────────────────

function DocumentIngestionSection() {
  return (
    <Section icon={FileText} title="Feature 1 — Document Ingestion" color="amber">
      <Card>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          Stores uploaded files with their extracted text and metadata.
          Each document is owned by the uploading user — enforced at every read/delete.
          Storage is abstracted so the backend can be swapped (in-memory → S3 → MongoDB) without changing routes.
        </p>
        {/* Upload flow */}
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-3">Upload Flow</p>
        <div className="space-y-2 mb-5">
          {[
            { label: 'POST /documents/store', sub: 'multipart/form-data', color: 'blue' as const },
            { label: 'Verify JWT', sub: 'owner_id = user.userId (never from body)', color: 'amber' as const },
            { label: 'Validate extension', sub: '.txt, .md, .pdf', color: 'gray' as const },
            { label: 'parse_file()', sub: 'bytes → plain text', color: 'gray' as const },
            { label: 'DocumentStore.save()', sub: 'InMemory | S3 | MongoDB (abstract)', color: 'emerald' as const },
            { label: '201 Created', sub: '{ document_id, filename, file_size, owner_id }', color: 'blue' as const },
          ].map(({ label, sub, color }, i, arr) => (
            <div key={label}>
              <FlowBox label={label} sub={sub} color={color} />
              {i < arr.length - 1 && <Arrow dir="down" />}
            </div>
          ))}
        </div>
        {/* Ownership */}
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-2">Ownership Model</p>
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <FlowBox label="GET / DELETE /{id}" sub="any route" color="blue" />
          <Arrow />
          <FlowBox label="owner_id from JWT" sub="never from request" color="amber" />
          <Arrow />
          <FlowBox label="Store filters by owner" sub="others get 404" color="rose" />
        </div>
      </Card>

      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">Document Store API — /api/v1/documents/store</p>
        <Endpoint method="POST"   path="/"    desc="Upload a file. owner_id set from JWT." auth="JWT" status="201" />
        <Endpoint method="GET"    path="/"    desc="List all documents belonging to the authenticated user (newest first)." auth="JWT" status="200" />
        <Endpoint method="GET"    path="/{id}" desc="Get document detail including extracted_text." auth="JWT" status="200 | 404" />
        <Endpoint method="DELETE" path="/{id}" desc="Delete document. 404 if not found or wrong owner." auth="JWT" status="204 | 404" />
      </Card>
    </Section>
  );
}

// ── Feature: RAG Pipeline ─────────────────────────────────────────────────────

function RAGSection() {
  return (
    <Section icon={Layers} title="Feature 2 — RAG Pipeline" color="purple">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-3">Ingestion (one-time)</p>
          <div className="space-y-2">
            {[
              { label: 'Parse', sub: 'bytes → plain text', color: 'gray' as const },
              { label: 'Chunk', sub: '512 chars + 64 overlap', color: 'gray' as const },
              { label: 'Embed', sub: 'text-embedding-3-small', color: 'blue' as const },
              { label: 'Store in Pinecone', sub: '1536-dim vectors', color: 'emerald' as const },
            ].map(({ label, sub, color }, i, arr) => (
              <div key={label}>
                <FlowBox label={label} sub={sub} color={color} />
                {i < arr.length - 1 && <Arrow dir="down" />}
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-3">Retrieval + Generation (per query)</p>
          <div className="space-y-2">
            {[
              { label: 'Embed query', sub: 'same model', color: 'blue' as const },
              { label: 'Pinecone search', sub: 'cosine sim top-k', color: 'emerald' as const },
              { label: 'Augment prompt', sub: 'inject chunks', color: 'amber' as const },
              { label: 'LLM generate', sub: 'grounded answer', color: 'purple' as const },
            ].map(({ label, sub, color }, i, arr) => (
              <div key={label}>
                <FlowBox label={label} sub={sub} color={color} />
                {i < arr.length - 1 && <Arrow dir="down" />}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">RAG API — /api/v1/rag</p>
        <Endpoint method="POST" path="/query" desc="Single-turn: question → embed → Pinecone → LiteLLM → answer + sources." auth="JWT" />
        <Endpoint method="POST" path="/chat"  desc="Multi-turn: full history + RAG on last user message." auth="JWT" />
      </Card>
      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-3">RAG learning path</p>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-gray-800 bg-gray-950/50 p-3"><p className="text-xs font-semibold text-blue-400">01 · Document Ingestion</p><p className="mt-1 text-[11px] text-gray-500">Upload, store, parse, and preserve source metadata.</p></div>
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3"><p className="text-xs font-semibold text-amber-400">02 · Document Chunking</p><p className="mt-1 text-[11px] text-gray-500">Token-aware 500-token windows, 100-token overlap, PostgreSQL persistence, and reprocessing.</p></div>
          <div className="rounded-lg border border-purple-500/20 bg-purple-500/5 p-3"><p className="text-xs font-semibold text-purple-400">03 · Embeddings</p><p className="mt-1 text-[11px] text-gray-500">Provider abstraction, validated dimensions, ordered batching, and bounded retries.</p></div>
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3"><p className="text-xs font-semibold text-emerald-400">04 · Vector Database</p><p className="mt-1 text-[11px] text-gray-500">Provider-neutral vector storage, batched Pinecone upserts, and tenant-safe metadata filters.</p></div>
        </div>
      </Card>
    </Section>
  );
}

function EmbeddingsSection() {
  return (
    <Section icon={BrainCircuit} title="Feature 3 — Embeddings" color="purple">
      <Card>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          Embeddings turn each document chunk into a numeric representation of its meaning.
          Step 3 generates and validates these vectors, then hands normalized results to the Step 4 vector-store boundary.
        </p>
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <FlowBox label="Document Chunks" sub="ordered source text" color="amber" />
          <Arrow />
          <FlowBox label="EmbeddingService" sub="validate · batch · retry" color="purple" />
          <Arrow />
          <FlowBox label="EmbeddingProvider" sub="provider-neutral contract" color="blue" />
          <Arrow />
          <FlowBox label="Vectors" sub="validated for storage" color="emerald" />
        </div>
      </Card>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <p className="text-xs font-semibold text-gray-300 mb-2">Batch processing</p>
          <p className="text-[11px] text-gray-500 leading-relaxed">A 245-chunk document with a batch size of 100 creates three ordered provider requests: 100, 100, and 45 chunks.</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold text-gray-300 mb-2">Compatibility guard</p>
          <p className="text-[11px] text-gray-500 leading-relaxed">Every result must match the configured model and dimensions. A mismatch fails before any future vector-store write.</p>
        </Card>
      </div>
      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">Internal API — /api/v1/embeddings</p>
        <Endpoint method="POST" path="/" desc="Embed one text for authenticated internal diagnostics. Hidden from the normal OpenAPI surface." auth="JWT" />
        <Endpoint method="POST" path="/batch" desc="Embed a validated list using configured provider-sized batches." auth="JWT" />
        <Endpoint method="POST" path="/documents/{documentId}" desc="Ownership-check a document and generate vectors for all persisted chunks without storing vectors." auth="JWT + ownership" />
      </Card>
    </Section>
  );
}

function VectorDatabaseSection() {
  return (
    <Section icon={Database} title="Feature 4 — Vector Database" color="emerald">
      <Card>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          VectorStoreService writes validated chunk vectors through a provider-neutral contract. Pinecone is the current provider; application and embedding code do not import its SDK.
        </p>
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <FlowBox label="Validated Embeddings" sub="same model and dimensions" color="purple" />
          <Arrow />
          <FlowBox label="VectorStoreService" sub="validate · batch · metadata" color="blue" />
          <Arrow />
          <FlowBox label="PineconeVectorStore" sub="provider adapter" color="emerald" />
          <Arrow />
          <FlowBox label="Pinecone Index" sub="cosine · serverless" color="emerald" />
        </div>
      </Card>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card><p className="text-xs font-semibold text-gray-300 mb-2">Stable and repeatable</p><p className="text-[11px] text-gray-500 leading-relaxed">The PostgreSQL chunk ID is also the Pinecone vector ID, so reprocessing upserts rather than creating duplicates.</p></Card>
        <Card><p className="text-xs font-semibold text-gray-300 mb-2">Tenant isolation</p><p className="text-[11px] text-gray-500 leading-relaxed">Every query and deletion includes owner_id from the authenticated JWT. The frontend never chooses an owner.</p></Card>
      </div>
    </Section>
  );
}

// ── Feature: LiteLLM Provider Selection ──────────────────────────────────────

function LiteLLMSection() {
  return (
    <Section icon={Zap} title="Feature 3 — LiteLLM Provider Gateway" color="emerald">
      <Card>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          LiteLLM provides a single interface to any LLM provider.
          Change <code className="font-mono text-amber-400">LLM_MODEL</code> in <code className="font-mono text-blue-400">.env</code> to
          switch providers — no code changes needed.
        </p>
        <div className="flex items-center gap-2 flex-wrap justify-center mb-4">
          <FlowBox label="LLMClient.generate()" sub="unified interface" color="purple" />
          <Arrow />
          <FlowBox label="litellm.acompletion(model=...)" sub="dispatches to provider" color="blue" />
        </div>
        <div className="flex gap-2 justify-center flex-wrap">
          <FlowBox label="gpt-4o-mini" sub="OpenAI" color="emerald" />
          <FlowBox label="claude-3-5-haiku" sub="Anthropic" color="amber" />
          <FlowBox label="gemini-1.5-flash" sub="Google" color="blue" />
        </div>
        <div className="mt-5 pt-4 border-t border-gray-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px] text-gray-500 leading-relaxed">
          <div>
            <p className="text-gray-400 font-semibold mb-1">Generation settings</p>
            <p><code className="font-mono text-amber-400">LLM_TEMPERATURE=0.1</code> keeps RAG answers predictable.</p>
            <p><code className="font-mono text-amber-400">LLM_MAX_TOKENS=1024</code> limits generated output.</p>
          </div>
          <div>
            <p className="text-gray-400 font-semibold mb-1">Provider credentials</p>
            <p>Set the matching <code className="font-mono text-blue-400">OPENAI_API_KEY</code>, <code className="font-mono text-blue-400">ANTHROPIC_API_KEY</code>, or <code className="font-mono text-blue-400">GOOGLE_API_KEY</code>.</p>
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-300/80 leading-relaxed">
          LiteLLM supports retries, fallbacks, streaming, and cost tracking, but this service has not configured them yet. Provider errors currently propagate as server errors, and responses are returned only after generation completes.
        </div>
      </Card>
    </Section>
  );
}

// ── Feature: Auth ─────────────────────────────────────────────────────────────

function AuthSection() {
  return (
    <Section icon={Shield} title="Auth Integration" color="rose">
      <Card>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          The genai-service shares the JWT secret with the auth-service.
          Tokens are verified locally — no network call to auth-service per request.
        </p>
        <div className="space-y-2">
          {[
            { label: 'User logs in → auth-service', sub: 'issues JWT', color: 'blue' as const },
            { label: 'Frontend stores JWT', sub: 'localStorage + axios default header', color: 'gray' as const },
            { label: 'Request to genai-service', sub: 'Authorization: Bearer <token>', color: 'blue' as const },
            { label: 'PyJWT.decode(token, shared_secret)', sub: 'local verification, O(1)', color: 'emerald' as const },
            { label: 'CurrentUser: { userId, email, name }', sub: 'available in every route', color: 'amber' as const },
          ].map(({ label, sub, color }, i, arr) => (
            <div key={label}>
              <FlowBox label={label} sub={sub} color={color} />
              {i < arr.length - 1 && <Arrow dir="down" />}
            </div>
          ))}
        </div>
      </Card>
    </Section>
  );
}

// ── Health ────────────────────────────────────────────────────────────────────

function HealthSection() {
  return (
    <Section icon={Database} title="Health &amp; Observability" color="purple">
      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">Health — /api/v1</p>
        <Endpoint method="GET" path="/health" desc="Returns service status + dependency checks (Redis, Pinecone). Status: ok | degraded." />
        <div className="mt-3 pt-3 border-t border-gray-800">
          <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-2">Structured Logging (structlog)</p>
          <p className="text-[11px] text-gray-500">
            Every operation emits a JSON log event with a dot-separated name.
            Example: <code className="font-mono text-blue-400">document.create.done</code> includes
            {' '}<code className="font-mono text-amber-400">document_id</code>,{' '}
            <code className="font-mono text-amber-400">filename</code>,{' '}
            <code className="font-mono text-amber-400">file_size</code> as searchable fields.
          </p>
        </div>
      </Card>
    </Section>
  );
}

function AppFlowSection() {
  const steps = [
    ['React + existing router', 'Authenticated Chat page; no separate app'],
    ['Shared API client', 'POST SSE request with the existing JWT'],
    ['FastAPI + RAGService', 'User-scoped retrieval, context, and prompt'],
    ['LLMService', 'Validated config, retry, routing, fallback'],
    ['LiteLLMProvider', 'Normalized provider call and token stream'],
    ['React answer', 'Tokens now; sources and metadata on completion'],
  ];
  return (
    <Section icon={BrainCircuit} title="Frontend → RAG → LLM flow" color="blue">
      <Card>
        <p className="mb-4 text-xs leading-relaxed text-gray-400">The chat stays inside the existing layout, routing, authentication, and permission conventions. Provider objects and credentials never reach the browser.</p>
        <div className="space-y-2">
          {steps.map(([label, sub], index) => <div key={label}><FlowBox label={label} sub={sub} color={index === steps.length - 1 ? 'emerald' : 'blue'} />{index < steps.length - 1 && <Arrow dir="down" />}</div>)}
        </div>
        <p className="mt-4 text-[11px] text-gray-500">The stream emits <code className="font-mono text-blue-400">token</code>, <code className="font-mono text-emerald-400">complete</code>, or <code className="font-mono text-rose-400">error</code>. Completion adds model, token usage, latency, estimated cost, and source chunks.</p>
      </Card>
    </Section>
  );
}

function ObservabilityAndChunksSection() {
  return <Section icon={Layers} title="Observability & Chunk Visualization" color="purple"><div className="grid gap-4 md:grid-cols-2"><Card><h3 className="text-sm font-semibold text-gray-200">OpenTelemetry → Langfuse</h3><p className="mt-2 text-xs leading-relaxed text-gray-500">Each RAG request forms one trace across retrieval, embeddings, vector search, context, prompt and LLM generation. Safe request IDs correlate the UI and structured logs; content capture is disabled by default.</p></Card><Card><h3 className="text-sm font-semibold text-gray-200">Actual persisted chunks</h3><p className="mt-2 text-xs leading-relaxed text-gray-500">Document Details displays PostgreSQL chunk IDs, token counts, offsets and exact adjacent overlap. Search and pagination remain server-side, and Pinecone citations reuse the same identifiers.</p></Card></div></Section>;
}

function QueryTransformationSection() {
  const topics = [
    ['Why transform?', 'Conversational wording is not always an effective search query. The original question is always preserved for the final answer.'],
    ['Router', 'Selects Direct, Rewrite, Multi-Query, HyDE, or Decompose conservatively; it does not run every strategy.'],
    ['Rewrite + history', 'Resolves references using only bounded recent messages and produces a standalone query—not an answer.'],
    ['Multi-Query', 'Creates a small deduplicated set of phrasings, searches concurrently, then merges stable chunk IDs with RRF.'],
    ['HyDE', 'Creates ephemeral hypothetical retrieval text. It is never stored, cited, or used as factual answer context.'],
    ['Decomposition', 'Splits comparisons into bounded atomic sub-questions without recursion, then merges evidence before one final answer.'],
    ['Security', 'Every generated query receives the same mandatory server-built owner and metadata filters.'],
    ['Fallback', 'Timeouts, provider failures, and invalid structured output fall back to the untouched original query.'],
    ['Latency and cost', 'Limits on history, queries, sub-questions, timeout, and concurrency prevent unbounded LLM and search work.'],
    ['Evaluation', 'Compare each strategy against Direct using recall, MRR, precision, groundedness, relevance, latency, tokens, and cost.'],
  ];
  return <Section icon={BrainCircuit} title="10 · Query Transformation" color="amber">
    <Card><div className="flex flex-wrap items-center justify-center gap-2"><FlowBox label="Original Question" color="gray"/><Arrow/><FlowBox label="Strategy Router" sub="one bounded strategy" color="amber"/><Arrow/><FlowBox label="Secured Hybrid Retrieval" color="emerald"/><Arrow/><FlowBox label="Real Chunks → Answer" color="purple"/></div></Card>
    <div className="grid gap-3 md:grid-cols-2">{topics.map(([title,body])=><Card key={title}><h3 className="text-xs font-semibold text-gray-200">{title}</h3><p className="mt-1 text-[11px] leading-relaxed text-gray-500">{body}</p></Card>)}</div>
  </Section>;
}

function PipelineVisualizationSection(){return <Section icon={Network} title="RAG Pipeline Visualization" color="emerald"><Card><p className="text-xs leading-relaxed text-gray-400">The pipeline page is an execution viewer, not the parameter lab. Ingestion nodes come from persisted document, chunk, embedding, and Pinecone status. Query nodes are collected inside the actual secured hybrid retrieval and LiteLLM request.</p><div className="mt-4 flex flex-wrap items-center justify-center gap-2"><FlowBox label="Real document / question" color="blue"/><Arrow/><FlowBox label="Actual backend steps" color="emerald"/><Arrow/><FlowBox label="Clickable safe summaries" color="purple"/><Arrow/><FlowBox label="Existing chunk viewer" color="amber"/></div><p className="mt-4 text-[11px] text-gray-500">User, debug, and admin detail levels are enforced by Auth Service permissions. Unknown timings and vectors remain unavailable; progress is never invented.</p></Card></Section>}

function AgenticAISection(){return <Section icon={BrainCircuit} title="Agentic AI · Phases 1–3" color="purple"><Card><p className="text-xs leading-relaxed text-gray-400">The additive agent runtime asks LiteLLM for structured tool calls, resolves only allow-listed tools, validates every argument with Pydantic, executes the existing secured RAG service, appends tool results to messages, and repeats within hard iteration, tool-call, and timeout limits.</p><div className="mt-4 flex flex-wrap items-center justify-center gap-2"><FlowBox label="User goal" color="gray"/><Arrow/><FlowBox label="Bounded runtime" color="purple"/><Arrow/><FlowBox label="Validated RAG tool" color="amber"/><Arrow/><FlowBox label="Observation ↶ LLM" color="emerald"/><Arrow/><FlowBox label="Final answer" color="blue"/></div><div className="mt-4 grid gap-3 md:grid-cols-3"><FlowBox label="Phase 1" sub="fundamentals · architecture" color="blue"/><FlowBox label="Phase 2" sub="schema · registry · execution" color="amber"/><FlowBox label="Phase 3" sub="state · loop · events" color="purple"/></div><p className="mt-4 text-[11px] text-gray-500">The UI exposes structured actions, validated arguments, results, status, latency, and errors. Hidden chain-of-thought is never requested, stored, or displayed.</p></Card></Section>}

function RagLearningMap(){const status={implemented:'border-emerald-500/25 bg-emerald-500/5 text-emerald-400',partial:'border-amber-500/25 bg-amber-500/5 text-amber-400',planned:'border-gray-700 bg-gray-900 text-gray-500'};return <Section icon={Network} title="Complete RAG Learning Map" color="blue"><div className="rounded-2xl border border-gray-800 bg-gradient-to-br from-gray-900 via-gray-950 to-blue-950/20 p-5"><div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-sm font-semibold text-gray-100">Every concept implemented so far</h3><p className="mt-1 text-[11px] text-gray-500">This registry is synchronized with backend Markdown documentation and must be extended with every future GenAI feature.</p></div><span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-[10px] text-blue-300">{ragConcepts.length} documented stages</span></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{ragConcepts.map((concept,index)=><article key={concept.id} className="group relative overflow-hidden rounded-xl border border-gray-800 bg-gray-900/80 p-4 transition hover:-translate-y-1 hover:border-blue-500/35 hover:shadow-xl hover:shadow-blue-950/20"><div className="absolute right-3 top-2 font-mono text-3xl font-bold text-gray-800/70">{concept.id}</div><div className="relative"><span className={`inline-flex rounded-full border px-2 py-0.5 text-[9px] font-medium uppercase tracking-wider ${status[concept.status]}`}>{concept.status}</span><h4 className="mt-3 text-sm font-semibold text-gray-200">{concept.title}</h4><p className="mt-2 text-[11px] leading-5 text-gray-500">{concept.summary}</p><div className="mt-3 flex flex-wrap gap-1.5">{concept.topics.map(topic=><span key={topic} className="rounded-md bg-gray-950 px-2 py-1 text-[9px] text-gray-500">{topic}</span>)}</div><p className="mt-3 border-t border-gray-800 pt-3 text-[9px] text-blue-400/70">Docs · {concept.doc}</p></div>{index<ragConcepts.length-1&&<span className="absolute -bottom-4 left-1/2 hidden h-5 w-px bg-blue-500/20 md:block"/>}</article>)}</div></div></Section>}

// ── Main export ───────────────────────────────────────────────────────────────

export default function Docs() {
  return (
    <div className="max-w-4xl mx-auto space-y-10">
      {/* Header */}
      <div className="bg-gradient-to-br from-blue-600/10 to-purple-600/10 border border-gray-800 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center flex-shrink-0">
            <Bot size={22} className="text-blue-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-100 mb-1">GenAI Service — System Design</h1>
            <p className="text-sm text-gray-400 leading-relaxed max-w-2xl">
              RAG-powered AI backend built with Python/FastAPI. LiteLLM for multi-provider LLM access.
              Pinecone for vector search. Shared JWT auth. Abstract storage layer for documents.
            </p>
            <div className="flex gap-5 mt-4 flex-wrap">
              {[
                { label: 'Document Ingestion', sub: 'Upload · Store · CRUD' },
                { label: 'RAG Pipeline',       sub: 'Embed · Pinecone · LLM' },
                { label: 'LiteLLM Gateway',    sub: 'OpenAI · Anthropic · Gemini' },
              ].map(({ label, sub }) => (
                <div key={label}>
                  <p className="text-sm font-bold text-blue-400">{label}</p>
                  <p className="text-[10px] text-gray-500 mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ArchitectureSection />
      <RagLearningMap />
      <DocumentIngestionSection />
      <RAGSection />
      <EmbeddingsSection />
      <VectorDatabaseSection />
      <LiteLLMSection />
      <AppFlowSection />
      <ObservabilityAndChunksSection />
      <QueryTransformationSection />
      <PipelineVisualizationSection />
      <AgenticAISection />
      <AuthSection />
      <HealthSection />
    </div>
  );
}
