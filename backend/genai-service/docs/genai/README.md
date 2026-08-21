# Generative AI / RAG Documentation

This index mirrors the frontend RAG learning map. Every new GenAI capability must update this index and `frontend/src/pages/GenAI/ragConcepts.ts` in the same change.

1. [Document Ingestion](01-document-ingestion.md)
2. [Chunking](02-chunking.md) and [Chunk Visualization](chunk-visualization.md)
3. [Embeddings](03-embeddings.md)
4. [Vector Database](04-vector-database.md)
5. [Retrieval and RAG](05-retrieval-and-rag.md)
6. [LLM Infrastructure](06-llm-infrastructure.md) and the historical [LiteLLM Gateway](02-litellm-llm-gateway.md)
7. [Observability](07-observability.md)
8. [RAG Quality, Reranking, and Evaluation](08-rag-quality-reranking-and-evaluation.md)
9. [Hybrid Search and Metadata Filtering](09-hybrid-search-and-metadata-filtering.md)
10. [Query Transformation](10-query-transformation.md)
11. [Real RAG Pipeline Visualization](rag-pipeline-visualization.md)
12. Agentic AI: [Phase 1 — Fundamentals](11-agentic-ai-fundamentals.md), [Phase 2 — Tool Calling](12-agentic-ai-tool-calling.md), and [Phase 3 — Agent Loop](13-agentic-ai-agent-loop.md)

Related application behavior: [Conversation History](03-conversation-history.md).

## Required documentation for future features

- Explain the problem and architecture in plain language.
- Document real configuration, providers, API behavior, RBAC, privacy, observability, failures, tests, and limitations.
- Add a simple diagram and practical example when they improve understanding.
- Never describe an example provider as active when the repository uses a different implementation.
- Mark partial and planned work honestly.
