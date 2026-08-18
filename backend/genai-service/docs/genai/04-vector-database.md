# 04 — Vector Database with Pinecone

## Purpose

Step 4 stores the validated vectors from Step 3 so they can be searched later
by semantic similarity.

```text
Document -> Chunks -> Embeddings -> VectorStore -> Pinecone
```

The application does not depend directly on Pinecone:

```text
Application
    |
    v
VectorStoreService
    |
    v
VectorStore (interface)
    |
    +-- PineconeVectorStore (current)
    +-- QdrantVectorStore   (future)
    +-- PgVectorStore       (future)
```

## Index configuration

The Pinecone index uses the same dimensions as the embedding model and cosine
similarity as its metric. Startup creates the serverless index when necessary.

```env
VECTOR_STORE_PROVIDER=pinecone
VECTOR_DIMENSIONS=1536
VECTOR_METRIC=cosine
VECTOR_UPSERT_BATCH_SIZE=100
PINECONE_API_KEY=
PINECONE_INDEX=documents
PINECONE_CLOUD=aws
PINECONE_REGION=us-east-1
PINECONE_NAMESPACE=
```

`VECTOR_DIMENSIONS` must equal `EMBEDDING_DIMENSIONS`; startup configuration
validation rejects mismatches.

## Stored record

Each persisted chunk becomes one vector record. The relational `chunk_id` is
also the Pinecone vector ID, making repeated ingestion idempotent.

```text
id: chunk_123
values: [0.021, -0.184, ...]
metadata:
  document_id: doc_456
  owner_id: user_789
  filename: company_employee_handbook.pdf
  content_type: application/pdf
  chunk_index: 0
  token_count: 487
  start_offset: 0
  end_offset: 1920
  text: Employees receive 18 paid leave days...
  page: 1
  section: Leave Policy
  embedding_model: text-embedding-3-small
```

Text and citation metadata are stored with the vector so future retrieval can
return evidence without a second lookup.

## Upsert batching

Vector writes are bounded independently from embedding requests. With an
upsert batch size of 100, 245 vectors are sent as 100, 100, and 45 records.
Every vector is dimension-checked before any provider call.

## Tenant isolation

Every search and delete filter includes `owner_id` from the authenticated JWT.
The client never supplies an owner ID.

```text
authenticated user A
       |
       v
filter owner_id = A AND document_id = requested document
       |
       v
Pinecone query/delete
```

This prevents one tenant from retrieving or deleting another tenant's chunks,
even if a document identifier is guessed.

## Document status

The relational document record tracks vector processing separately:

- `PENDING` — waiting for embeddings
- `STORING` — Pinecone upsert is running
- `READY` — all chunk vectors were stored
- `FAILED` — storage failed; the source and chunks remain available for retry

## Failure behavior

Pinecone SDK errors are translated to application-level vector-store errors.
API clients receive safe messages without SDK stack traces, keys, text, or
vector values. Source documents and PostgreSQL chunks are retained when vector
storage fails so processing can be retried.

## What comes next

Step 5 will formalize retrieval over this store: query embedding, tenant-aware
top-k search, result thresholds, citations, and retrieval evaluation.
