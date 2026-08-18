# 03 — Embeddings

## Overview

An embedding converts text into a list of numbers called a vector. The numbers
capture patterns of meaning, so texts with similar meanings tend to have vectors
that are close together.

```text
"Employees receive 18 paid leave days"
                 |
                 v
         EmbeddingService
                 |
                 v
 [0.021, -0.184, 0.772, ... 1536 values]
```

Embeddings do not contain an answer and are not human-readable. They are a
machine-friendly representation used later for semantic retrieval.

## Why embeddings?

Keyword matching misses equivalent wording. A question such as "What is my
annual vacation allowance?" may still be close to a chunk saying "Employees
receive 18 paid leave days" even though the important words differ.

```text
Document chunks -----> document embeddings
User question  ------> query embedding
                              |
                              v
                    future similarity search
```

Document and query embeddings must use the same model and dimensions. Vectors
from different models do not share a reliable coordinate space.

## Dimensions

Dimensions are the number of values in each vector. This service records and
validates `EMBEDDING_DIMENSIONS`. If 1536 dimensions are configured but a
provider returns 768, processing fails clearly. Silently mixing dimensions
would make later vector indexes invalid.

## Semantic similarity and cosine similarity

Cosine similarity compares the direction of two vectors. A value near 1 means
their directions are similar; a lower value means they are less related.

```text
similarity(A, B) = (A dot B) / (length(A) * length(B))
```

The current step generates vectors only. Similarity search starts in Step 4.

## Provider abstraction

Application code depends on one stable contract:

```text
Application
    |
    v
EmbeddingService
    |
    v
EmbeddingProvider
    |
    +---- LiteLLM proxy            (current, OpenAI-compatible adapter)
    +---- OpenAIEmbeddingProvider  (supported direct mode)
    +---- GeminiEmbeddingProvider  (future)
    +---- LocalEmbeddingProvider   (future)
```

`EmbeddingService` validates input, batches work, retries transient failures,
checks model/dimensions, and returns normalized results. The concrete provider
alone understands its SDK and translates provider errors.

## Batch embeddings

Chunks are processed in bounded batches rather than one unlimited request.
With `EMBEDDING_BATCH_SIZE=100`, 245 chunks become three provider calls:

```text
245 chunks
   +-- batch 1: chunks   0..99
   +-- batch 2: chunks 100..199
   +-- batch 3: chunks 200..244
```

Batching reduces network overhead and cost while preventing oversized provider
requests. Input order is preserved so each vector remains aligned with its
source chunk.

## Failures and retries

Timeouts, temporary unavailability, and rate limits are retried with bounded
exponential backoff. Authentication errors, invalid models, invalid requests,
empty text, malformed responses, and dimension mismatches are not retried.

```text
attempt 1 fails -> wait 0.25s
attempt 2 fails -> wait 0.50s
attempt 3 fails -> stop with a safe application error
```

Logs include provider, model, batch size, duration, status, retry count, and
usage when available. They never include text, vectors, or credentials.

## Cost and latency

Embedding cost generally follows input token volume. Chunk overlap repeats some
tokens, increasing cost. Larger batches reduce request overhead but may take
longer and can hit provider limits. Batch size therefore remains configurable.

## Model changes

Changing the model or dimensions means all existing document chunks must be
embedded again. Old and new vector spaces must not be mixed in one index.

## Why vectors are not stored in PostgreSQL yet

Embedding generation remains independent from storage. Step 4 now passes the
normalized results to a separate `VectorStore` contract backed by Pinecone.

```text
01 Ingestion -> 02 Chunking -> 03 Embeddings -> 04 Vector Database
```

Current configuration:

```env
EMBEDDING_PROVIDER=litellm
EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIMENSIONS=1536
EMBEDDING_BATCH_SIZE=100
EMBEDDING_MAX_INPUTS=1000
EMBEDDING_MAX_RETRIES=3
LITELLM_API_BASE=https://your-proxy.example.com
LITELLM_API_KEY=
```
