import { useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowDown, ArrowRight, BrainCircuit, CheckCircle2,
  ChevronRight, Cloud, Database, FileText, Gauge, Layers3, Lock,
  Network, Search, Server, ShieldAlert, Sparkles, Split, Trash2, Upload,
} from 'lucide-react';

type Phase = 'ingestion' | 'embeddings' | 'query' | 'failures';
type Tone = 'blue' | 'purple' | 'emerald' | 'amber' | 'rose' | 'gray';
type PipelineStep = {
  title: string;
  icon: React.ElementType;
  tone: Tone;
  short: string;
  detail: string;
  output?: string;
};

const tone: Record<Tone, string> = {
  blue: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  purple: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
  emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  rose: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  gray: 'border-gray-700 bg-gray-800/60 text-gray-300',
};

const ingestionSteps: PipelineStep[] = [
  { title: 'Upload + authenticate', icon: Upload, tone: 'blue' as Tone, short: 'Browser sends multipart file + JWT', detail: 'FastAPI verifies the JWT, derives owner_id from userId, validates .txt/.md/.pdf, rejects empty files, and creates a UUID document_id.', output: 'Trusted owner + document ID + raw bytes' },
  { title: 'Persist original', icon: Cloud, tone: 'emerald' as Tone, short: 'Private encrypted object in AWS S3', detail: 'The original bytes are saved first with AES-256 server-side encryption. The key isolates ownership and document identity. S3 is the durable source file, not the search index.', output: 's3://bucket/users/{user}/documents/{doc}/{file}' },
  { title: 'Parse text', icon: FileText, tone: 'gray' as Tone, short: 'PDF / Markdown / text → plain text', detail: 'The parser decodes text formats and extracts PDF text. Scanned PDFs need OCR; tables, images, headers, and columns can be lost during extraction.', output: 'One normalized text string' },
  { title: 'Chunk with overlap', icon: Split, tone: 'amber' as Tone, short: '512 characters, 64 overlap', detail: 'Documents are split because retrieval works better on focused passages and model context windows are finite. Overlap preserves sentences crossing boundaries but increases storage and embedding cost.', output: 'Ordered chunks with character offsets' },
  { title: 'Create embeddings', icon: BrainCircuit, tone: 'purple' as Tone, short: 'Text → 1,536-number semantic vector', detail: 'Every chunk is sent to the configured embedding model through the LiteLLM proxy. Similar meanings produce nearby vectors. The same model and dimensions must be used later for queries.', output: '[0.012, -0.083, … × 1536] per chunk' },
  { title: 'Index in Pinecone', icon: Database, tone: 'emerald' as Tone, short: 'Vector + searchable metadata', detail: 'Pinecone stores each vector with document_id, filename, owner/uploader, chunk index, offsets, and source text. It accelerates similarity search; it does not replace S3.', output: 'Searchable vector records' },
];

const querySteps: PipelineStep[] = [
  { title: 'Question', icon: Search, tone: 'blue' as Tone, short: 'Use the last user message', detail: 'The API validates the JWT. In chat, only the latest user message drives retrieval; the whole conversation is still sent to generation.' },
  { title: 'Query embedding', icon: BrainCircuit, tone: 'purple' as Tone, short: 'Exactly the same embedding space', detail: 'The question becomes a 1,536-dimensional vector using the same model as ingestion. A model or dimension mismatch makes similarity meaningless or causes an index error.' },
  { title: 'Similarity search', icon: Network, tone: 'emerald' as Tone, short: 'Pinecone cosine similarity, top-k', detail: 'Pinecone finds nearby chunk vectors. document_id can scope the search. Production retrieval should also filter by owner_id to prevent cross-user data leakage.' },
  { title: 'Prompt augmentation', icon: Layers3, tone: 'amber' as Tone, short: 'Sources + scores + text become context', detail: 'Retrieved chunks are formatted into the server-owned system prompt. More chunks can improve recall but consume tokens and may inject irrelevant or conflicting passages.' },
  { title: 'LiteLLM generation', icon: Sparkles, tone: 'purple' as Tone, short: 'Proxy → selected chat model', detail: 'LiteLLM sends the grounded prompt to the configured model alias. Temperature 0.1 favors stable factual answers. The proxy key needs permission for both chat and embedding models.' },
  { title: 'Answer + evidence', icon: CheckCircle2, tone: 'emerald' as Tone, short: 'Return answer, model, source chunks', detail: 'The UI should show sources so users can verify the response. Prompt instructions reduce hallucination but cannot guarantee correctness.' },
];

const issues = [
  { layer: 'S3', symptom: '503 during upload', cause: 'Invalid AWS credentials, wrong region, bucket conflict, or missing PutObject permission', fix: 'Use IAM role/valid credentials; verify bucket and s3:PutObject/CreateBucket', detect: 'Startup s3_unavailable log + CloudTrail', tone: 'emerald' as Tone },
  { layer: 'Parsing', symptom: '0 chunks or missing content', cause: 'Scanned PDF, malformed file, multi-column layout, unsupported encoding', fix: 'Add OCR/layout-aware parser; reject empty extraction and surface a useful error', detect: 'pipeline.empty_document and extracted text preview', tone: 'gray' as Tone },
  { layer: 'Chunking', symptom: 'Answer misses nearby facts', cause: 'Chunks too small, overlap too low, or semantic unit split at a boundary', fix: 'Tune on real documents; prefer heading/paragraph-aware splitting', detect: 'Inspect returned chunks and retrieval evaluation set', tone: 'amber' as Tone },
  { layer: 'Embeddings', symptom: '401 / 403 / dimension error', cause: 'Wrong key, proxy model access denied, changed model, or index dimensions differ', fix: 'Grant proxy key embedding access; re-index everything after model/dimension changes', detect: 'Provider response + embedding model/dimension metrics', tone: 'purple' as Tone },
  { layer: 'Pinecone', symptom: 'No sources or wrong tenant data', cause: 'Index unavailable, weak metadata filters, wrong namespace, or inconsistent model', fix: 'Health checks, owner filters, namespaces, backups, and retrieval tests', detect: 'Query logs: namespace, filters, scores, match count', tone: 'emerald' as Tone },
  { layer: 'Retrieval', symptom: 'Sources look related but answer is wrong', cause: 'top_k too high/low, ambiguous query, no reranking, conflicting versions', fix: 'Query rewriting, metadata filters, hybrid search, reranker, recency/version policy', detect: 'Recall@k, MRR, source relevance review', tone: 'blue' as Tone },
  { layer: 'LiteLLM / LLM', symptom: '401, 429, timeout, hallucination', cause: 'Proxy misconfiguration, quota/rate limit, provider outage, or weak context', fix: 'Correct proxy URL/key/model access; bounded retry/fallback; groundedness checks', detect: 'Latency, token, status, model and failure-category metrics', tone: 'rose' as Tone },
  { layer: 'Consistency', symptom: 'S3 file without vectors—or vectors without file', cause: 'A later pipeline stage failed or deletion only reached one store', fix: 'Compensating delete, idempotent jobs, status state machine, reconciliation worker', detect: 'Compare document IDs across metadata DB, S3 and Pinecone', tone: 'rose' as Tone },
];

function FlowArrow() {
  return <ArrowRight size={16} className="text-gray-700 flex-shrink-0 hidden lg:block" />;
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-3"><p className="text-[10px] uppercase tracking-wider text-gray-600">{label}</p><p className="mt-1 text-lg font-semibold text-gray-200">{value}</p><p className="mt-1 text-[10px] text-gray-600">{note}</p></div>;
}

function Pipeline({ kind }: { kind: 'ingestion' | 'query' }) {
  const steps = kind === 'ingestion' ? ingestionSteps : querySteps;
  const [selected, setSelected] = useState(0);
  const current = steps[selected];
  const CurrentIcon = current.icon;
  return <div className="space-y-5">
    <div className="grid grid-cols-1 gap-2 lg:flex lg:items-stretch">
      {steps.map((step, index) => {
        const Icon = step.icon;
        return <div className="contents" key={step.title}>
          <button onClick={() => setSelected(index)} aria-pressed={selected === index} className={`min-w-0 flex-1 rounded-xl border p-3 text-left transition-all ${selected === index ? tone[step.tone] : 'border-gray-800 bg-gray-900/60 text-gray-500 hover:border-gray-700'}`}>
            <div className="mb-2 flex items-center justify-between"><Icon size={16}/><span className="font-mono text-[10px] opacity-60">0{index + 1}</span></div>
            <p className="text-xs font-semibold">{step.title}</p><p className="mt-1 text-[10px] leading-relaxed opacity-70">{step.short}</p>
          </button>{index < steps.length - 1 && <FlowArrow />}
        </div>;
      })}
    </div>
    <div className={`rounded-xl border p-5 ${tone[current.tone]}`}>
      <div className="flex items-start gap-4"><div className="rounded-lg bg-gray-950/30 p-2"><CurrentIcon size={20}/></div><div><p className="text-sm font-semibold">Step {selected + 1}: {current.title}</p><p className="mt-2 max-w-3xl text-xs leading-6 opacity-80">{current.detail}</p>{current.output && <p className="mt-3 font-mono text-[11px] opacity-70">Output → {current.output}</p>}</div></div>
    </div>
  </div>;
}

function StorageMap() {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4"><Cloud className="text-emerald-400" size={20}/><h3 className="mt-3 text-sm font-semibold text-gray-200">AWS S3 — original bytes</h3><p className="mt-2 text-xs leading-5 text-gray-500">Durable encrypted source file. Supports reprocessing when parsers, chunking, or embedding models change.</p><code className="mt-3 block break-all text-[10px] text-emerald-400/80">users/userId/documents/documentId/file.pdf</code></div>
    <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4"><Gauge className="text-rose-400" size={20}/><h3 className="mt-3 text-sm font-semibold text-gray-200">Redis — S3 listing cache</h3><p className="mt-2 text-xs leading-5 text-gray-500">Caches each user's document-table metadata for 60 seconds. Upload and delete invalidate it; a cache miss or outage falls through to S3.</p><code className="mt-3 block break-all text-[10px] text-rose-400/80">genai:s3-documents:userId</code></div>
    <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4"><Server className="text-blue-400" size={20}/><h3 className="mt-3 text-sm font-semibold text-gray-200">Metadata — lifecycle truth</h3><p className="mt-2 text-xs leading-5 text-gray-500">Should track owner, filename, S3 key, status, model/version, chunk count, timestamps, and errors. The current demo only holds some metadata in memory.</p></div>
    <div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-4"><Database className="text-purple-400" size={20}/><h3 className="mt-3 text-sm font-semibold text-gray-200">Pinecone — derived search data</h3><p className="mt-2 text-xs leading-5 text-gray-500">Vectors plus chunk text and metadata. Rebuildable from S3; optimized for similarity search, not original-file durability.</p><code className="mt-3 block text-[10px] text-purple-400/80">vector[1536] + document_id + chunk_index</code></div>
  </div>;
}

function ParameterLab() {
  const [chunkSize, setChunkSize] = useState(512);
  const [overlap, setOverlap] = useState(64);
  const [topK, setTopK] = useState(5);
  const documentLength = 12000;
  const stride = Math.max(1, chunkSize - overlap);
  const chunks = Math.max(1, Math.ceil(Math.max(0, documentLength - overlap) / stride));
  const embeddedChars = chunks * chunkSize;
  const redundancy = Math.max(0, Math.round((embeddedChars / documentLength - 1) * 100));
  const contextChars = Math.min(chunks, topK) * chunkSize;
  const risk = topK >= 8 ? 'More recall, higher noise' : topK <= 2 ? 'Fast, but may miss evidence' : 'Balanced starting point';
  const segments = useMemo(() => Array.from({ length: Math.min(chunks, 14) }, (_, i) => i), [chunks]);
  return <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
    <div className="flex items-center gap-3"><Gauge size={18} className="text-amber-400"/><div><h3 className="text-sm font-semibold text-gray-200">RAG parameter lab</h3><p className="text-[11px] text-gray-500">Approximation for a 12,000-character document</p></div></div>
    <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-5">
        <label className="block"><span className="flex justify-between text-xs text-gray-400"><span>Chunk size</span><code>{chunkSize} chars</code></span><input className="mt-2 w-full accent-blue-500" type="range" min="128" max="1536" step="64" value={chunkSize} onChange={e => { const next = Number(e.target.value); setChunkSize(next); setOverlap(v => Math.min(v, next - 32)); }}/><span className="flex justify-between text-[10px] text-gray-600"><span>precise</span><span>more context</span></span></label>
        <label className="block"><span className="flex justify-between text-xs text-gray-400"><span>Overlap</span><code>{overlap} chars</code></span><input className="mt-2 w-full accent-amber-500" type="range" min="0" max={Math.max(0, chunkSize - 32)} step="16" value={overlap} onChange={e => setOverlap(Number(e.target.value))}/><span className="flex justify-between text-[10px] text-gray-600"><span>less cost</span><span>safer boundaries</span></span></label>
        <label className="block"><span className="flex justify-between text-xs text-gray-400"><span>Retrieved chunks (top-k)</span><code>{topK}</code></span><input className="mt-2 w-full accent-purple-500" type="range" min="1" max="12" value={topK} onChange={e => setTopK(Number(e.target.value))}/><span className="flex justify-between text-[10px] text-gray-600"><span>focused</span><span>higher recall</span></span></label>
      </div>
      <div>
        <div className="grid grid-cols-3 gap-2"><Metric label="Chunks" value={String(chunks)} note="embedding records"/><Metric label="Redundancy" value={`${redundancy}%`} note="overlap overhead"/><Metric label="RAG context" value={`~${contextChars}`} note="characters before prompt"/></div>
        <div className="mt-5"><p className="text-[10px] uppercase tracking-wider text-gray-600">Document coverage</p><div className="mt-2 flex h-16 items-center overflow-hidden rounded-lg border border-gray-800 bg-gray-950 px-2">{segments.map((i) => <div key={i} style={{ marginLeft: i ? `-${Math.min(18, overlap / Math.max(1, chunkSize) * 28)}px` : 0 }} className={`flex h-10 min-w-8 flex-1 items-center justify-center rounded border text-[9px] ${i < topK ? 'border-purple-500/50 bg-purple-500/20 text-purple-300' : 'border-blue-500/30 bg-blue-500/10 text-blue-400'}`}>{i + 1}</div>)}</div><p className="mt-2 text-[10px] text-gray-600">Purple illustrates up to top-k chunks selected for the prompt—not their actual positions.</p></div>
        <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-300/80">{risk}. Tune against measured retrieval and answer quality, not intuition alone.</div>
      </div>
    </div>
  </div>;
}

const semanticExamples = [
  {
    query: 'How do I upload a large file?',
    vector: [0.72, -0.18, 0.61, 0.09, -0.44, 0.83, 0.35, -0.67, 0.21, 0.54, -0.12, 0.76],
    points: [
      { label: 'multipart uploads use parts', x: 28, y: 31, score: 0.94, group: 'upload' },
      { label: 'files are stored in S3', x: 39, y: 40, score: 0.86, group: 'upload' },
      { label: 'presigned URL expires', x: 43, y: 21, score: 0.79, group: 'upload' },
      { label: 'JWT verifies the user', x: 73, y: 30, score: 0.31, group: 'auth' },
      { label: 'Redis caches results', x: 66, y: 72, score: 0.18, group: 'cache' },
    ],
    queryPoint: { x: 32, y: 27 },
  },
  {
    query: 'How is user access checked?',
    vector: [-0.34, 0.77, 0.25, -0.62, 0.48, 0.12, -0.81, 0.43, 0.67, -0.21, 0.39, 0.58],
    points: [
      { label: 'JWT verifies the user', x: 69, y: 29, score: 0.96, group: 'auth' },
      { label: 'owner_id filters records', x: 77, y: 41, score: 0.89, group: 'auth' },
      { label: 'role permissions are checked', x: 61, y: 20, score: 0.82, group: 'auth' },
      { label: 'files are stored in S3', x: 34, y: 39, score: 0.27, group: 'upload' },
      { label: 'Redis caches results', x: 65, y: 74, score: 0.22, group: 'cache' },
    ],
    queryPoint: { x: 71, y: 32 },
  },
  {
    query: 'Why do cached values expire?',
    vector: [0.14, 0.37, -0.73, 0.66, 0.29, -0.51, 0.45, 0.82, -0.16, -0.69, 0.57, 0.23],
    points: [
      { label: 'Redis caches results', x: 65, y: 72, score: 0.95, group: 'cache' },
      { label: 'TTL removes stale entries', x: 76, y: 65, score: 0.91, group: 'cache' },
      { label: 'cache miss queries storage', x: 57, y: 82, score: 0.84, group: 'cache' },
      { label: 'JWT verifies the user', x: 72, y: 29, score: 0.24, group: 'auth' },
      { label: 'multipart uploads use parts', x: 29, y: 31, score: 0.12, group: 'upload' },
    ],
    queryPoint: { x: 69, y: 69 },
  },
];

function EmbeddingLab() {
  const [exampleIndex, setExampleIndex] = useState(0);
  const [topK, setTopK] = useState(3);
  const example = semanticExamples[exampleIndex];
  const ranked = [...example.points].sort((a, b) => b.score - a.score);
  const colors: Record<string, string> = {
    upload: 'border-blue-400 bg-blue-500/20 text-blue-200',
    auth: 'border-amber-400 bg-amber-500/20 text-amber-200',
    cache: 'border-emerald-400 bg-emerald-500/20 text-emerald-200',
  };
  return <div className="space-y-6">
    <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><div className="flex items-center gap-2"><BrainCircuit size={18} className="text-purple-400"/><h2 className="text-sm font-semibold text-gray-200">Text → embedding vector</h2></div><p className="mt-1 text-[11px] text-gray-500">Choose a question to watch its semantic neighborhood change.</p></div><select value={exampleIndex} onChange={e => setExampleIndex(Number(e.target.value))} className="rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-xs text-gray-300 outline-none focus:border-purple-500">{semanticExamples.map((item, index) => <option key={item.query} value={index}>{item.query}</option>)}</select></div>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr] lg:items-center">
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4"><p className="text-[10px] uppercase tracking-wider text-blue-400">Input text</p><p className="mt-2 text-sm font-medium text-blue-100">“{example.query}”</p><p className="mt-3 text-[10px] leading-4 text-blue-300/60">Tokens are processed by text-embedding-3-small.</p></div><ArrowRight className="hidden text-gray-700 lg:block" size={18}/>
        <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4"><p className="text-[10px] uppercase tracking-wider text-purple-400">Embedding model</p><p className="mt-2 font-mono text-xs text-purple-200">text-embedding-3-small</p><p className="mt-3 text-[10px] leading-4 text-purple-300/60">Meaning is encoded across learned dimensions—not one dimension per word.</p></div><ArrowRight className="hidden text-gray-700 lg:block" size={18}/>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4"><div className="flex items-center justify-between"><p className="text-[10px] uppercase tracking-wider text-emerald-400">1,536 dimensions</p><span className="font-mono text-[9px] text-emerald-400/60">first 12 shown</span></div><div className="mt-3 flex h-16 items-center gap-1">{example.vector.map((value, index) => <div key={index} className="flex h-full flex-1 items-center"><div title={`dimension ${index + 1}: ${value}`} style={{ height: `${Math.max(8, Math.abs(value) * 100)}%` }} className={`w-full rounded-sm ${value >= 0 ? 'bg-emerald-400/70' : 'bg-rose-400/70'}`}/></div>)}</div><div className="mt-2 flex justify-between text-[9px] text-gray-600"><span>negative and positive values</span><span>[ … 1,524 more ]</span></div></div>
      </div>
    </div>

    <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
      <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5"><div className="flex items-center justify-between"><div><div className="flex items-center gap-2"><Network size={17} className="text-blue-400"/><h3 className="text-sm font-semibold text-gray-200">Semantic vector space</h3></div><p className="mt-1 text-[10px] text-gray-600">Illustrative 2D projection of a 1,536-dimensional space</p></div><div className="flex gap-3 text-[9px] text-gray-500"><span className="text-blue-400">● upload</span><span className="text-amber-400">● auth</span><span className="text-emerald-400">● cache</span></div></div>
        <div className="relative mt-4 h-80 overflow-hidden rounded-xl border border-gray-800 bg-gray-950" style={{ backgroundImage: 'linear-gradient(rgba(55,65,81,.18) 1px, transparent 1px), linear-gradient(90deg, rgba(55,65,81,.18) 1px, transparent 1px)', backgroundSize: '32px 32px' }}>
          {example.points.map((point, index) => <div key={point.label} style={{ left: `${point.x}%`, top: `${point.y}%` }} className="absolute -translate-x-1/2 -translate-y-1/2"><div className={`rounded-full border px-2 py-1 text-[9px] shadow-lg ${colors[point.group]} ${index < topK ? 'ring-2 ring-purple-400/40' : 'opacity-60'}`}>{point.label}</div><span className="mt-1 block text-center font-mono text-[9px] text-gray-500">{point.score.toFixed(2)}</span></div>)}
          <div style={{ left: `${example.queryPoint.x}%`, top: `${example.queryPoint.y}%` }} className="absolute z-10 -translate-x-1/2 -translate-y-1/2"><div className="animate-pulse rounded-full border-2 border-purple-300 bg-purple-500 px-3 py-2 text-[10px] font-semibold text-white shadow-[0_0_24px_rgba(168,85,247,.55)]">QUERY</div></div>
        </div><p className="mt-3 text-[10px] leading-4 text-gray-600">Nearby points represent similar meaning. Real Pinecone search operates directly on all 1,536 dimensions; this 2D projection is only for learning.</p></div>

      <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5"><div className="flex items-center justify-between"><div><h3 className="text-sm font-semibold text-gray-200">Cosine similarity ranking</h3><p className="mt-1 text-[10px] text-gray-600">top-k becomes LLM context</p></div><select value={topK} onChange={e => setTopK(Number(e.target.value))} className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-[10px] text-gray-300"><option value={1}>top 1</option><option value={2}>top 2</option><option value={3}>top 3</option><option value={5}>top 5</option></select></div><div className="mt-4 space-y-3">{ranked.map((point, index) => <div key={point.label} className={index < topK ? '' : 'opacity-35'}><div className="flex justify-between gap-2 text-[10px]"><span className="truncate text-gray-400">{index + 1}. {point.label}</span><code className="text-purple-300">{point.score.toFixed(2)}</code></div><div className="mt-1 h-1.5 overflow-hidden rounded bg-gray-800"><div style={{ width: `${point.score * 100}%` }} className={`h-full rounded ${index < topK ? 'bg-purple-500' : 'bg-gray-600'}`}/></div></div>)}</div><div className="mt-5 rounded-lg border border-purple-500/20 bg-purple-500/5 p-3 text-[10px] leading-4 text-purple-300/70">Cosine similarity compares vector direction. Pinecone returns the closest records; the application formats their text into the grounded system prompt.</div></div>
    </div>

    <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5"><div className="flex items-center gap-2"><Database size={18} className="text-emerald-400"/><h3 className="text-sm font-semibold text-gray-200">Anatomy of one Pinecone record</h3></div><div className="mt-5 grid gap-4 lg:grid-cols-3"><div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-4"><p className="text-[10px] uppercase tracking-wider text-purple-400">ID + values</p><pre className="mt-3 overflow-hidden whitespace-pre-wrap font-mono text-[10px] leading-5 text-gray-400">{`id: "doc-42:chunk-7"\nvalues: [0.72, -0.18, ...]\n          // 1,536 floats`}</pre><p className="mt-3 text-[10px] leading-4 text-gray-600">Used by Pinecone's similarity index.</p></div><div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4"><p className="text-[10px] uppercase tracking-wider text-blue-400">Identity metadata</p><pre className="mt-3 whitespace-pre-wrap font-mono text-[10px] leading-5 text-gray-400">{`document_id: "doc-42"\nfilename: "architecture.pdf"\nuploader_id: "user-9"\nchunk_index: 7`}</pre><p className="mt-3 text-[10px] leading-4 text-gray-600">Supports ownership filters, grouping, and deletion.</p></div><div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4"><p className="text-[10px] uppercase tracking-wider text-emerald-400">Retrieval payload</p><pre className="mt-3 whitespace-pre-wrap font-mono text-[10px] leading-5 text-gray-400">{`char_start: 3084\nchar_end: 3596\ntext: "Multipart uploads..."`}</pre><p className="mt-3 text-[10px] leading-4 text-gray-600">Returned as evidence and inserted into the LLM prompt.</p></div></div><div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-[10px] leading-5 text-amber-300/70"><strong>Important:</strong> Pinecone stores derived chunks and vectors. S3 keeps the original file. Changing the embedding model requires re-embedding every chunk and rebuilding an index with matching dimensions.</div></div>
  </div>;
}

function FailureLab() {
  const [selected, setSelected] = useState(0);
  const issue = issues[selected];
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_1fr]">
    <div className="space-y-2">{issues.map((item, i) => <button key={item.layer} onClick={() => setSelected(i)} className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs ${selected === i ? tone[item.tone] : 'border-gray-800 bg-gray-900 text-gray-500 hover:border-gray-700'}`}><span>{item.layer}</span><ChevronRight size={14}/></button>)}</div>
    <div className={`rounded-xl border p-5 ${tone[issue.tone]}`}><div className="flex items-center gap-3"><ShieldAlert size={20}/><h3 className="text-sm font-semibold">{issue.symptom}</h3></div><div className="mt-5 grid gap-4 md:grid-cols-3"><div><p className="text-[10px] uppercase tracking-wider opacity-60">Likely cause</p><p className="mt-2 text-xs leading-5 opacity-80">{issue.cause}</p></div><div><p className="text-[10px] uppercase tracking-wider opacity-60">How to fix</p><p className="mt-2 text-xs leading-5 opacity-80">{issue.fix}</p></div><div><p className="text-[10px] uppercase tracking-wider opacity-60">How to detect</p><p className="mt-2 text-xs leading-5 opacity-80">{issue.detect}</p></div></div></div>
  </div>;
}

function ConsistencyFlow() {
  return <div className="rounded-xl border border-gray-800 bg-gray-900 p-5"><div className="flex items-center gap-3"><Trash2 size={17} className="text-rose-400"/><div><h3 className="text-sm font-semibold text-gray-200">Failure-safe lifecycle</h3><p className="text-[11px] text-gray-500">Treat S3 and Pinecone as a distributed workflow—there is no cross-service transaction.</p></div></div><div className="mt-5 grid gap-3 md:grid-cols-4">{[
    ['1 · Status', 'Create metadata as UPLOADING'], ['2 · S3', 'Upload original; compensate if later stage fails'], ['3 · Index', 'Parse, embed, upsert vectors idempotently'], ['4 · Ready', 'Mark READY only after every stage succeeds'],
  ].map(([a,b], i) => <div key={a} className="relative rounded-lg border border-gray-800 bg-gray-950/50 p-3"><p className="text-xs font-semibold text-blue-400">{a}</p><p className="mt-2 text-[10px] leading-4 text-gray-500">{b}</p>{i < 3 && <ArrowDown size={12} className="mx-auto mt-2 text-gray-700 md:hidden"/>}</div>)}</div><div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-500/5 p-3"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0 text-rose-400"/><p className="text-[11px] leading-5 text-rose-300/80">On delete: authorize ownership → mark DELETING → delete Pinecone chunks → delete S3 object → delete/tombstone metadata. Retry safely and run reconciliation for partial failures.</p></div></div>;
}

export default function RagVisualizer() {
  const [phase, setPhase] = useState<Phase>('ingestion');
  return <div className="mx-auto max-w-7xl space-y-8 pb-12">
    <div className="overflow-hidden rounded-2xl border border-gray-800 bg-gradient-to-br from-blue-500/10 via-gray-900 to-purple-500/10 p-6"><div className="flex items-start gap-4"><div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-3"><BrainCircuit size={24} className="text-purple-400"/></div><div><p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-blue-400">Interactive system walkthrough</p><h1 className="mt-1 text-xl font-bold text-gray-100">How documents become grounded AI answers</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400">Explore what is stored, how semantic vectors work, how RAG retrieves evidence, and where real systems fail. Select each stage for its contract and operational risks.</p></div></div></div>

    <div className="grid grid-cols-1 gap-2 rounded-xl border border-gray-800 bg-gray-900 p-2 sm:grid-cols-2 lg:grid-cols-4">{[
      ['ingestion', Upload, '1 · Ingestion', 'file → searchable knowledge'], ['embeddings', BrainCircuit, '2 · Embedding lab', 'text → vectors → Pinecone'], ['query', Search, '3 · Retrieval + answer', 'question → grounded response'], ['failures', ShieldAlert, '4 · Failure lab', 'symptom → cause → fix'],
    ].map(([id, Icon, label, sub]) => { const I = Icon as typeof Upload; return <button key={id as string} onClick={() => setPhase(id as Phase)} className={`rounded-lg px-4 py-3 text-left transition-colors ${phase === id ? 'bg-blue-600/20 text-blue-300' : 'text-gray-500 hover:bg-gray-800'}`}><div className="flex items-center gap-3"><I size={16}/><div><p className="text-xs font-semibold">{label as string}</p><p className="text-[10px] opacity-60">{sub as string}</p></div></div></button>; })}</div>

    {phase === 'ingestion' && <><section><p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Select an ingestion stage</p><Pipeline kind="ingestion" /></section><section><p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">What goes where—and why</p><StorageMap /></section><ParameterLab /><ConsistencyFlow /></>}
    {phase === 'embeddings' && <EmbeddingLab />}
    {phase === 'query' && <><section><p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Select a query stage</p><Pipeline kind="query" /></section><div className="grid gap-4 lg:grid-cols-2"><div className="rounded-xl border border-gray-800 bg-gray-900 p-5"><Lock size={18} className="text-amber-400"/><h3 className="mt-3 text-sm font-semibold text-gray-200">Security boundary</h3><p className="mt-2 text-xs leading-6 text-gray-500">JWT authentication is not enough. Every Pinecone query must filter by owner/tenant, S3 keys must stay private, prompts must resist document-borne instructions, and retrieved text leaves your system for the configured model provider.</p></div><div className="rounded-xl border border-gray-800 bg-gray-900 p-5"><Sparkles size={18} className="text-purple-400"/><h3 className="mt-3 text-sm font-semibold text-gray-200">Embedding ≠ generation</h3><p className="mt-2 text-xs leading-6 text-gray-500">Embeddings measure semantic proximity; they do not write answers. Pinecone retrieves evidence. The chat model reasons over that evidence. Your LiteLLM key therefore needs access to both an embedding model and a generation model.</p></div></div><ParameterLab /></>}
    {phase === 'failures' && <><FailureLab /><ConsistencyFlow /><div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-5"><h3 className="text-sm font-semibold text-blue-300">Production readiness checklist</h3><div className="mt-4 grid gap-2 md:grid-cols-2">{['Owner/tenant filter on every retrieval and delete','Persistent document state instead of process memory','Idempotent ingestion jobs with retry and dead-letter handling','Embedding model + dimension version stored per document','Retrieval evaluation set: Recall@k and MRR','Answer evaluation: groundedness and citation correctness','Timeouts, bounded retries, rate limits and circuit breakers','Token/cost/latency metrics without logging sensitive text','Malware scanning, size limits and OCR strategy','Reconciliation across metadata, S3 and Pinecone'].map(x => <div key={x} className="flex items-start gap-2 text-[11px] leading-5 text-gray-400"><CheckCircle2 size={13} className="mt-1 flex-shrink-0 text-blue-400"/>{x}</div>)}</div></div></>}
  </div>;
}
