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
13. [Agentic AI Capstone — Phase 1](14-agentic-ai-capstone-phase-1.md)
14. [Agentic AI Capstone — Phase 3: Agent State and Execution Visualization](15-agentic-ai-capstone-phase-3.md)
15. [Agentic AI Capstone — Phase 4: Tool Calling and Safe Tool Execution](16-agentic-ai-capstone-phase-4.md)
16. [Agentic AI Capstone — Phase 6: Real-Time Streaming with SSE](17-agentic-ai-capstone-phase-6.md)
17. [Agentic AI Capstone — Phase 7: Human-in-the-Loop](18-agentic-ai-capstone-phase-7.md)
18. [Agentic AI Capstone — Phase 8: Multi-Agent Orchestration](19-agentic-ai-capstone-phase-8.md)
19. [Agentic AI Capstone — Phase 10: Workflow Compiler and Execution Plan](20-agentic-ai-capstone-phase-10.md)
20. [Agentic AI Capstone — Phase 11: Workflow Executor and Runtime](21-agentic-ai-capstone-phase-11.md)
21. [Agentic AI Capstone — Phase 12: Checkpointing, Human Approval, Pause and Resume](22-agentic-ai-capstone-phase-12.md)
22. [Agentic AI Capstone — Phase 13: Real-Time Workflow Streaming with SSE](23-agentic-ai-capstone-phase-13.md)
23. [Agentic AI Capstone — Phase 14: Distributed Execution and Background Workers](24-agentic-ai-capstone-phase-14.md)

Related application behavior: [Conversation History](03-conversation-history.md).

## Required documentation for future features

- Explain the problem and architecture in plain language.
- Document real configuration, providers, API behavior, RBAC, privacy, observability, failures, tests, and limitations.
- Add a simple diagram and practical example when they improve understanding.
- Never describe an example provider as active when the repository uses a different implementation.
- Mark partial and planned work honestly.
