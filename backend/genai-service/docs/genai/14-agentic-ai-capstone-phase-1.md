# Agentic AI Capstone — Phase 1: Existing Foundation

## What is this phase?

This phase documents the current production GenAI foundation and introduces the Agentic AI Studio roadmap. It does not recreate the GenAI service, replace RAG, or claim future phases are complete.

```text
React
  ↓
Existing GenAI Service
  ├── RAG system ✓
  ├── Agent foundation ✓
  ├── Tool Registry ✓
  ├── LiteLLM ✓
  └── Observability ✓
```

## Why a separate GenAI service?

Model credentials, retrieval workloads, agent execution, AI dependencies, and telemetry evolve at a different pace from the main application. A service boundary provides independent scaling and protects existing product functionality.

Alternatives include putting AI code in the main API, a Node.js service, or a serverless function. Those can be valid choices, but this repository already has a working Python/FastAPI GenAI service, so extending it is safer than introducing a duplicate AI backend.

## Why Python and FastAPI?

Python has a broad AI ecosystem and direct access to LiteLLM, embeddings, retrieval, and future orchestration libraries. FastAPI provides asynchronous request handling, Pydantic contracts, dependency injection, and generated API documentation.

Flask is smaller but requires more API conventions. Django is more batteries-included but heavier for this focused service. Node.js shares the frontend language and is strong for I/O, but Python is the existing AI implementation boundary here.

## Current foundation

Already implemented in this repository:

- FastAPI configuration and structured logging
- Document ingestion, chunking, embeddings, and vector storage
- Hybrid retrieval, RRF, reranking, and query transformation
- Context and prompt construction
- LiteLLM provider abstraction with retries and fallback
- Bounded AgentRunner and ToolRegistry
- SearchKnowledgeBaseTool delegating to the existing RAGService
- OpenTelemetry, Langfuse, pipeline traces, and safe logs
- React learning UI, execution canvas, Tools Registry, and RBAC integration

## Capstone evolution

```text
Existing Foundation
      ↓
LangGraph Runtime          planned
      ↓
Agent Graph Visualization  planned
      ↓
Visual Workflow Builder    planned
      ↓
Workflow Engine            planned
      ↓
SSE Streaming              planned
      ↓
Memory + Checkpoints       planned
      ↓
Advanced Agents            planned
      ↓
Production Platform        planned
```

The existing Agentic AI canvas is implemented in `frontend/src/features/agentic-ai/components/AgentFlowVisualizer.tsx`. It uses handwritten SVG paths, React state, draggable nodes, pan/zoom behavior, and normalized AgentState events. It is an execution-learning canvas, not React Flow and not a workflow definition or execution engine. Nodes are currently configured in the component, edges are configured as typed edge data, and live/simulation state highlights the graph.

The canvas can be reused conceptually for Workflow Studio, but Workflow Studio will require a separate backend-owned workflow definition model, validator, persistence layer, compiler, and execution event contract. A duplicate graph renderer should not be created unless React Flow provides capabilities the current canvas cannot support.

## Run and verify

The Studio uses the existing operational endpoint:

```text
GET /api/v1/health
```

Its existing response contract remains unchanged and reports Redis and Pinecone checks. The Capstone UI does not add a second health endpoint.

## Testing and limitations

Phase 1 is a documentation and landing-page phase. It does not add LangGraph, workflow persistence, workflow execution, SSE, memory, checkpoints, or new database schemas. Future phases must document only capabilities that have passed their own tests.

## Key takeaway

The capstone starts from a working GenAI foundation. The safe path is additive evolution: reuse RAG and tool boundaries, add graph orchestration later, and keep the backend authoritative for workflow execution.
