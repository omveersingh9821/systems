# 09 — Hybrid Search and Metadata Filtering

## Why hybrid retrieval?

Vector search finds semantically similar passages, while BM25 rewards exact and rare terms. Product codes, policy names, acronyms, and exact phrases can be missed by semantic search alone. Hybrid mode runs both independently and combines their ranked lists.

```text
authenticated user → mandatory owner filter ─┬→ Pinecone vector search ─┐
                                              └→ BM25 keyword search ────┤
                                                                         ↓
                                                                   RRF → reranker → context → LLM
```

## Strategies and configuration

`RETRIEVAL_STRATEGY` supports `VECTOR_ONLY`, `KEYWORD_ONLY`, and `HYBRID`. The backward-compatible default is `VECTOR_ONLY`; enable `HYBRID` after the keyword index is available. `RETRIEVAL_TOP_N` controls candidates, `FINAL_TOP_K` controls context, `RRF_K` defaults to 60, and provider timeouts and partial-failure behavior are configurable.

## BM25

BM25 scores query terms using term frequency, document length normalization, and inverse document frequency. A rare matching term contributes more than a common one. This implementation incrementally indexes and deletes actual chunks; it never rebuilds on each query.

The included index is intentionally an in-memory development adapter. It is not durable across restarts and is not presented as production-ready. Production deployments should replace it through the keyword provider interface with PostgreSQL full-text search, OpenSearch/Elasticsearch, or a durable sparse-vector index.

## Reciprocal Rank Fusion

Vector and BM25 scores have different scales, so adding raw scores is misleading. RRF uses rank instead:

```text
score(chunk) = Σ 1 / (RRF_K + rank_in_source)
```

If A ranks 1st in vector and 2nd in keyword, its score is `1/(60+1) + 1/(60+2)`. Results are deduplicated by the stable chunk ID. Vector rank, keyword rank, fusion score, and fusion rank are preserved for evaluation and authorized debugging.

## Metadata and security filters

Metadata describes a chunk; embeddings represent meaning. Supported filters include document, category, tags, document type, and creation range. The backend derives the mandatory owner boundary from the verified JWT. Clients cannot supply `owner_user_id` or `organization_id`; unknown filter fields are rejected.

```text
trusted owner_id AND optional document/category/tags/type/date
                         ↓
             applied inside each provider query
```

Filtering before retrieval prevents unauthorized chunks from occupying Top N. Pinecone receives a server-built metadata filter and BM25 filters its authorized index subset before scoring. Fusion and reranking therefore only see authorized candidates. The current identity token contains a user owner boundary but no organization claim; organization filtering remains supported only when a trusted backend identity source supplies it.

## Lifecycle, failures, and performance

Upload indexes the same stable chunks in Pinecone and BM25. Delete removes both. Re-indexing replaces a document's keyword entries, and `document_version` prevents future version mixing. Hybrid providers run concurrently with bounded timeouts. With partial fallback enabled, one healthy provider can continue; if both fail, retrieval returns a controlled error and telemetry records the failed branch.

Metadata is pushed into Pinecone rather than filtered after Top N. The BM25 adapter updates incrementally. For thousands or millions of chunks, use a durable search engine with native filter indexes, background indexing, pagination, replicas, and monitored latency.

## Evaluation

Compare vector-only and hybrid runs using the same versioned dataset. Capture strategy, filters, fusion and reranker configuration, then compare Recall@1/5, MRR, Precision@K, answer faithfulness/relevance, latency, tokens, and cost. RRF may improve recall while increasing latency; evaluation determines whether that tradeoff helps the application.
