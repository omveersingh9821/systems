# RAG Pipeline Visualization

This page visualizes real persisted ingestion state and real query executions. It does not simulate vectors, scores, progress, tokens, or latency. When the backend did not retain a value, the UI says that it is unavailable.

## Document ingestion

```text
upload → extraction → chunking → embeddings → Pinecone
```

The original PDF, TXT, or Markdown file is stored in S3. Text extraction produces plain text; scanned PDFs require OCR and may otherwise be empty. The token-aware chunker creates ordered passages with stable IDs, character offsets, token counts, and overlap. Overlap repeats a boundary region so a fact split between chunks is still retrievable.

An embedding model converts each chunk into a fixed-length numeric vector. A vector is a learned representation of semantic meaning: nearby vectors tend to describe related ideas. The application records the model and dimensions, but does not persist complete vectors in PostgreSQL or expose them to ordinary users.

The repository uses **Pinecone**, not Qdrant. Each Pinecone record contains the vector plus an allow-listed payload such as chunk ID, document ID, source name, offsets, and ownership metadata. Security filters are applied during search.

## Question answering

```text
question → transformation → query embedding ─┬→ Pinecone vector search ─┐
                                              └→ BM25 keyword search ────┤
                                                                         ↓
                                                               RRF → Top N → reranker → Top K
                                                                         ↓
                                                            context → LiteLLM → answer + citations
```

The original question is preserved. If enabled, query transformation selects Direct, Rewrite, Multi-Query, HyDE, or Decomposition. Only structured outputs are visualized; hidden reasoning is never requested or displayed.

The query embedding uses the same model and dimensions as document chunks. Pinecone performs semantic similarity search. In hybrid mode, BM25 independently finds exact and rare keywords. Reciprocal Rank Fusion combines ranks because vector and keyword scores use incompatible scales.

**Top N** is the broad candidate set retrieved for recall. The reranker evaluates the question with each candidate and produces a more precise order. **Top K** is the smaller selected set sent to the context builder. Keeping these concepts separate makes reranking movement and rejected candidates visible.

The context builder combines only real authorized chunks and reports chunk count, approximate known token count, character size, and source documents. LiteLLM invokes the configured provider/model. The trace displays provider-returned token usage, latency, and cost only when available. The final answer includes stable chunk citations that open the existing chunk viewer.

## Execution traces, latency, and failures

Query steps are captured during the actual call using a request-local context and share request/trace correlation identifiers with OpenTelemetry and Langfuse. Ingestion state is derived from PostgreSQL document, chunk, embedding, and vector-index status. Because the current upload endpoint is synchronous, a newly uploaded document becomes selectable after the response; already-running persisted jobs are polled every 1.5 seconds. No fake percentage or timer transition is generated.

Completed query traces can be replayed as a time-compressed animation. Stages appear in their recorded order, data packets move across the active edge, vector and keyword retrieval are shown as parallel branches, and the progress track represents captured stages rather than invented backend completion. Play, pause, replay, speed, and “show all” controls affect presentation only; they never rerun or mutate the RAG request. Motion is disabled when the operating system requests reduced motion.

On desktop, the execution canvas adds perspective depth to make the direction of travel easier to follow. Active nodes lift toward the viewer, parallel retrieval sits on a shared branch platform, and moving packets identify the currently replayed edge. This is presentation-only 3D: it does not change step order, status, duration, scores, or other trace data. Mobile layouts flatten into a vertical flow, and reduced-motion mode removes tilt, lift, shine, and continuous packet movement.

Common failures include unsupported or scanned documents, extraction errors, empty chunks, embedding authentication/rate limits, dimension mismatch, Pinecone failure, keyword-index failure, reranker fallback, context overflow, and LLM timeout. Failed nodes expose only safe messages in User View.

`genai:pipeline:view` grants the page and safe trace. `genai:pipeline:debug` grants structured generated queries and short vector/content previews. `genai:pipeline:admin` is reserved for broader operational metadata. Permissions are resolved by Auth Service on the backend as well as by the existing frontend route guard. Full documents, prompts, access filters, credentials, complete vectors, and raw provider responses are never returned.
