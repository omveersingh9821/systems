# Agentic AI Capstone — Phase 8: Multi-Agent Orchestration

Phase 8 adds an opt-in, sequential supervisor mode without changing the default single-agent path.

## Agents and boundaries

`supervisor` delegates to `knowledge_agent`, which calls the existing `SearchKnowledgeBaseTool` and therefore the existing RAGService. The `analysis_agent` receives bounded evidence and produces the answer through LiteLLM. Agents do not access Qdrant, embeddings, BM25, or prompt internals directly.

## Safety

Routing destinations are fixed to registered specialists, execution is bounded, and each specialist has least privilege. Specialist events include `agent_key` metadata and reuse the existing execution event stream. Multi-agent execution keeps the caller's thread and execution identity.

## Trade-offs and limitations

Sequential delegation is easier to reason about but adds latency and model cost. Parallel specialists, richer contracts, dynamic routing, and advanced planning are intentionally future work. Single-agent mode remains the default and backward-compatible.
