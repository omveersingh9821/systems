# Chunk Visualization

Chunk visualization makes RAG inspectable: users can see exactly what was embedded and later retrieved instead of treating ingestion as a black box.

```text
Document → extraction → actual persisted chunks → embeddings → Pinecone
                              ↓
                       React visualization
```

## Extracted text and chunks

A chunk is a bounded window of extracted document text. The existing token-aware fixed-size strategy encodes text, selects `chunk_size` tokens, advances by `chunk_size - chunk_overlap`, and decodes each window. The frontend never repeats this algorithm.

Each PostgreSQL chunk record contains a stable chunk ID, ordered index, content, token count, start/end character offsets, and parser metadata such as page number when available. These records survive refresh and are also copied into vector metadata, connecting PostgreSQL, Pinecone results, citations, and UI inspection.

## Boundaries and overlap

```text
source:  ABCDEFGHIJKLMNOP
chunk 1: ABCDEFGH
chunk 2:       GHIJKLMN
               ^^ overlap
```

For adjacent chunks, overlap is exact when `previous.end_offset > current.start_offset`. The API returns the overlap start/end and character count derived from persisted boundaries. React highlights that prefix in amber. It does not compare strings or guess an overlap.

Chunk size and overlap are token counts, while start/end offsets and character count describe decoded text. Tokens depend on the configured tokenizer, so token count and character count are not interchangeable. Overlap prevents ideas at a boundary from losing all surrounding context, but too much overlap increases storage, retrieval duplication, tokens, and cost.

## Retrieval impact

Smaller chunks improve precision but may lose context; larger chunks retain context but may dilute relevance. Embeddings represent each chunk, and Pinecone ranks those vectors against a question. Stable chunk IDs allow a retrieved source to open the same persisted chunk drawer later.

## API and performance

`GET /api/v1/documents/{id}/chunks` is ordered and paginated, with server-side text/token/character filters. `GET .../chunks/{chunk_id}` and `GET .../chunks/index/{index}` load one owned chunk for inspection and navigation. Authorization deliberately returns not-found for unowned documents.

React loads only 20 chunks per page. The boundary map represents the loaded window instead of rendering the complete extracted document, so documents with thousands of chunks do not produce thousands of DOM nodes. Search is debounced and executed by PostgreSQL. A production-scale future improvement is PostgreSQL full-text or trigram indexing.

## Ingestion status

Persisted document state reports processing, embedding, and vector storage stages. The UI never invents percentage progress. The current upload request is synchronous, so fine-grained live progress before a document ID is returned would require a future background ingestion-job API/SSE channel.
