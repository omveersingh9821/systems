# 01 — RAG Fundamentals

> **Goal:** Understand what RAG is, why it exists, and how every component in
> this service implements it. By the end, you should be able to trace a user
> question all the way from the browser to the LLM answer and back.

---

## 1. The Problem RAG Solves

LLMs are trained on a fixed snapshot of the internet (the training cutoff).
They cannot answer questions about:

- Your private documents
- Real-time data
- Anything after their training cutoff

**Option A — Fine-tuning:** Retrain the model on your data. Expensive ($$$),
slow (hours/days), and static (you must retrain whenever data changes).

**Option B — RAG (Retrieval-Augmented Generation):** At query time, fetch
relevant documents from a database and inject them into the prompt as context.
The model answers using that context. Cheap, fast, always up to date.

```
WITHOUT RAG:
  User: "What is our upload size limit?"
  LLM:  "I don't know — I wasn't trained on your internal docs."

WITH RAG:
  User: "What is our upload size limit?"
  RAG retrieves chunk: "Files ≥ 5 MB use multipart upload (S3 MPU)..."
  LLM:  "Files under 5 MB use single upload. Files 5 MB or larger use
          multipart upload via S3 Multipart Upload."
```

---

## 2. The RAG Pipeline

```
┌─────────────────────────────────────────────────────────────┐
│                     INGESTION (one-time)                     │
│                                                             │
│  Document  →  Parser  →  Chunker  →  Embedder  →  Vector DB │
└─────────────────────────────────────────────────────────────┘
                                                 ↕
┌─────────────────────────────────────────────────────────────┐
│                     RETRIEVAL + GENERATION (per query)       │
│                                                             │
│  Question  →  Embedder  →  Vector DB  →  LLM  →  Answer     │
└─────────────────────────────────────────────────────────────┘
```

### 2.1 Ingestion Pipeline

**Step 1 — Parse** (`app/ingestion/parser.py`)

Convert raw bytes to plain text. Different formats need different parsers:
- `.txt`, `.md` → UTF-8 decode
- `.pdf` → pypdf extracts text page by page

**Step 2 — Chunk** (`app/ingestion/chunker.py`)

Split the text into overlapping fixed-size pieces.

**Why chunk?**
- Embedding models have a token limit (~8k tokens for `text-embedding-3-small`)
- Retrieval is more precise on small chunks (you find the exact relevant piece)
- Full documents would waste context window space in the prompt

**Why overlap?**
- A sentence split across a chunk boundary loses context
- With 64-char overlap, each chunk carries the end of the previous chunk
- This prevents information loss at boundaries

```
chunk_size = 512 chars
chunk_overlap = 64 chars

Chunk 1: "...the upload process begins when the client"
Chunk 2: "client sends a POST request to /api/v1/files..."
                ↑ overlap
```

**Step 3 — Embed** (`app/embeddings/service.py`)

Convert each chunk into a dense vector (a list of numbers).

The model learns to place semantically similar text *close together* in
vector space, even when they share no words.

```
"file upload limit"     → [0.12, -0.34, 0.89, ...]  ← 1536 numbers
"maximum upload size"   → [0.11, -0.33, 0.91, ...]  ← close to above!
"how to cook pasta"     → [-0.87, 0.12, -0.22, ...] ← far away
```

Model: `text-embedding-3-small` — 1536 dimensions, fast, cheap.

**Step 4 — Store** (`app/retrieval/retriever.py`)

Save each (vector, metadata) pair in Qdrant. Metadata includes:
- `document_id` — groups all chunks from one file
- `filename` — shown to the user as the source
- `text` — the raw chunk text (returned with search results)
- `chunk_index` — position in the document

---

### 2.2 Retrieval + Generation (per query)

**Step 1 — Embed the query**

The user's question is embedded using the *same model* used for ingestion.
This puts the query and the chunks in the same vector space so they're comparable.

**Step 2 — Vector search (semantic search)**

Qdrant finds the `top_k` stored vectors closest to the query vector,
measured by **cosine similarity**.

```
cosine_similarity(a, b) = (a · b) / (|a| × |b|)

  1.0 = identical direction (perfectly relevant)
  0.0 = orthogonal (unrelated)
 -1.0 = opposite (would be very unusual for text)
```

Typical RAG uses `top_k = 5` — enough context without overloading the LLM prompt.

**Step 3 — Augment the prompt**

Retrieved chunks are injected into the system prompt:

```
You are a helpful assistant...

Context:
[1] Source: architecture.md (relevance: 0.95)
Files ≥ 5 MB use the S3 Multipart Upload API...

[2] Source: api-reference.md (relevance: 0.87)
POST /api/v1/files accepts multipart/form-data...

---

Answer using ONLY the context above.
```

**Step 4 — Generate**

The LLM sees the question + context and generates an answer grounded in
the retrieved content. Because the system prompt instructs it to answer
only from context, hallucinations are prevented.

---

## 3. Key Concepts

### 3.1 Dense vs Sparse Retrieval

| | Dense (this implementation) | Sparse (BM25, TF-IDF) |
|---|---|---|
| Method | Neural embedding + cosine sim | Keyword frequency scoring |
| Semantic understanding | ✅ Yes | ❌ No |
| Speed | Fast (HNSW index) | Very fast |
| Out-of-vocabulary | ✅ Handles | ❌ Misses |
| Infrastructure | Vector DB required | Elasticsearch / Solr |

Dense retrieval handles synonyms and paraphrasing. Sparse retrieval is
better for exact keyword matches (e.g. product codes, serial numbers).
**Hybrid retrieval** (both) is state of the art.

### 3.2 Embedding Models

| Model | Dims | Cost per 1M tokens | Notes |
|---|---|---|---|
| `text-embedding-3-small` | 1536 | $0.020 | This service — good balance |
| `text-embedding-3-large` | 3072 | $0.130 | Higher accuracy, 6× cost |
| `text-embedding-ada-002` | 1536 | $0.100 | Legacy — use 3-small instead |

### 3.3 LiteLLM — Provider Abstraction

This service uses LiteLLM so you can switch LLM providers by changing one
config value. No code changes needed.

```
# .env
LLM_MODEL=gpt-4o-mini                           # OpenAI
LLM_MODEL=anthropic/claude-3-5-haiku-20241022   # Anthropic
LLM_MODEL=gemini/gemini-1.5-flash               # Google
```

LiteLLM translates the request format and normalizes the response.

For the complete LLM design—including configuration, prompt construction,
single-turn and chat behavior, security, failure handling, operational gaps,
and testing—see [`genai/02-litellm-llm-gateway.md`](genai/02-litellm-llm-gateway.md).

### 3.4 Chunking Parameters

| Parameter | Effect of increasing | Effect of decreasing |
|---|---|---|
| `chunk_size` | More context per chunk, less precise retrieval | Precise retrieval, less context |
| `chunk_overlap` | Better boundary handling, more storage | Less redundancy, smaller index |
| `top_k` | More context for LLM, higher cost | Less context, faster |

**Good defaults:**
- `chunk_size = 512` for prose documents
- `chunk_overlap = 64` (~12% of chunk_size)
- `top_k = 5` for most use cases

---

## 4. This Service's Architecture

```
React Frontend (port 5173)
    ↓  HTTP + JWT Bearer token
FastAPI (port 8000)
    ↓  JWT verified against shared secret (same as auth-service)
    ├── POST /api/v1/documents   → IngestPipeline
    │       parse → chunk → embed → Qdrant
    │
    └── POST /api/v1/rag/query   → RAG pipeline
            embed query → Qdrant search → LiteLLM → answer
```

**Why use the same JWT secret?**

The auth-service issues JWTs. The genai-service verifies them locally
using the shared secret. No network call to auth-service per request —
verification is O(1) cryptographic operation.

---

## 5. Experiments to Run

### Experiment 1 — Chunk size sensitivity

Upload the same document twice with different chunk sizes. Ask the same question.
Compare answer quality.

```python
# Temporarily change in .env:
CHUNK_SIZE=128  # small chunks
CHUNK_SIZE=1024  # large chunks
```

Expect: small chunks → more precise source citations, possibly less context.
Large chunks → more context per chunk, possibly irrelevant content included.

### Experiment 2 — top_k sensitivity

Try the same query with different `top_k` values:

```json
{ "question": "What is the upload limit?", "top_k": 1 }
{ "question": "What is the upload limit?", "top_k": 10 }
```

Expect: low top_k misses some relevant info. High top_k adds noise.

### Experiment 3 — Provider comparison

Set `LLM_MODEL` to each provider and ask the same question. Compare:
- Answer quality
- Response latency
- Token usage (check LiteLLM logs)

### Experiment 4 — Scoped retrieval

Use `document_id` to restrict retrieval to a single file:

```json
{
  "question": "What is the schema?",
  "document_id": "abc-123"  ← only search this document
}
```

Useful when you have many documents and want document-specific Q&A.

---

## 6. Common Failure Modes

| Symptom | Likely cause | Fix |
|---|---|---|
| "I don't have enough info" on relevant docs | Chunks too small, context split across boundaries | Increase chunk_size |
| Answer uses wrong document | top_k too high, irrelevant chunks retrieved | Decrease top_k, or use document_id filter |
| Hallucinated answer | System prompt not strict enough | Strengthen the "answer ONLY from context" instruction |
| Slow ingestion | Embedding API latency | Batch embed_texts calls (max 256 per batch) |
| Empty retrieval results | Wrong collection, embedding model mismatch | Ensure same model used at ingest + query time |

---

## 7. Next Topics

- `02_embeddings_deep_dive.md` — How embedding models work, fine-tuning, and evaluation
- `03_vector_databases.md` — Qdrant internals, HNSW index, quantization, filtering
- `04_llm_gateway.md` — LiteLLM in depth: fallbacks, cost tracking, streaming
- `05_agents.md` — Tool use, function calling, ReAct loop
