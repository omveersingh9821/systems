# 02 — Document Chunking

## Overview

Chunking divides extracted document text into smaller ordered passages. This
step is independent of embeddings, vector databases, retrieval, and LLMs.

```text
Document → Text extraction → Chunking → Chunk 1, Chunk 2, Chunk 3
                                           ↓ future
                                      Embeddings → Vector DB
```

## Why chunking?

A full document is usually too large and too broad for precise retrieval. A
chunk is a bounded passage with its original position and source metadata. Later
systems can retrieve the relevant passage instead of sending an entire file.

## Size, overlap, and tokens

The current implementation uses 500 **tokens** per chunk and 100 tokens of
overlap. Tokens are model vocabulary units, not characters or words. The
replaceable `Tokenizer` interface currently uses tiktoken's `cl100k_base`
encoding.

```text
Chunk 0: tokens    0–499
Chunk 1: tokens  400–899   (100-token overlap)
Chunk 2: tokens  800–1299
```

Overlap keeps context that crosses a boundary, but repeats data and increases
future embedding cost. Configuration rejects non-positive sizes, negative
overlap, and overlap greater than or equal to size.

## Strategies

- **Fixed-size (current):** predictable, simple, fast, and a useful baseline.
- **Sentence-based:** keeps sentences intact but produces uneven chunks.
- **Paragraph-based:** preserves author structure but paragraphs vary greatly.
- **Recursive:** tries headings, paragraphs, sentences, then smaller separators.
- **Semantic:** splits when meaning changes; higher quality potential but more
  complexity, latency, and cost.

`ChunkingStrategy` is a provider-independent protocol, so a future strategy can
replace fixed-size chunking without changing persistence or APIs.

## Metadata and persistence

Every PostgreSQL `document_chunks` row stores a unique chunk ID, document ID,
order, text, token count, character offsets, JSON metadata, and timestamps.
Metadata always includes document ID, filename, and content type. Page, section,
and heading values can be carried forward when a parser provides them.

The `(document_id, chunk_index)` constraint preserves one ordered chunk at each
position. The foreign key cascades deletion from `documents`.

## Tradeoffs

Chunks that are too small improve precision but lose surrounding meaning,
increase row count, future embedding calls, storage, and retrieval assembly.
Chunks that are too large preserve context but reduce retrieval precision,
consume larger model contexts, and increase latency and cost. More overlap
reduces boundary loss while increasing duplication.

Chunking directly affects future retrieval recall and precision. The correct
values must eventually be measured on representative questions rather than
chosen only by intuition.

## Current flow

```text
Extracted text
    ↓
TiktokenTokenizer
    ↓
FixedSizeChunkingStrategy (500 / 100)
    ↓
ChunkingService
    ↓
transactional replacement
    ↓
PostgreSQL document_chunks
```

`reprocess_document(document_id)` verifies ownership, deletes old chunks inside
the transaction, applies the current configuration, and saves a new ordered set.
The read API is paginated: `GET /api/v1/documents/{id}/chunks?page=1&page_size=20`.

Structured completion logs include document ID, chunk count, size, overlap,
duration, and status. They never include document text or credentials.

## Future improvements

Parser-provided page/heading boundaries, recursive and semantic strategies,
language-aware tokenizers, quality evaluation, background processing, and
versioned chunk configurations can be added later. The next deliberate stage is
embeddings; it is not part of this implementation.
