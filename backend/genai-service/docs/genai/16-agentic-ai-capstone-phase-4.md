# Agentic AI Capstone — Phase 4: Tool Calling and Safe Tool Execution

## What is a Tool?

A tool is a bounded backend capability that an agent may request, such as searching the authenticated knowledge base.

## Why LLMs need tools

An LLM can decide that an action is needed, but it cannot safely access application services, permissions, or private data directly.

## Tool calling lifecycle

```text
LLM request → resolve → validate → authorize → execute → normalize result → Agent State → LLM
```

The model requests a name and arguments. The AgentRunner and ToolRegistry perform the actual operation.

## Tool schemas and descriptions

Tools expose provider-neutral names, descriptions, and Pydantic JSON schemas. `SearchKnowledgeBaseTool` validates `query`, `top_k`, and optional `document_id` before calling the existing RAGService.

## Argument validation

LLM arguments are untrusted. The registry resolves the tool, Pydantic validates types and bounds, and invalid input becomes a safe tool failure. Empty queries, missing required values, and out-of-range values are rejected.

## Authorization and execution context

The authenticated route requires `genai:agents:use`. The runner passes a small `ToolExecutionContext` containing user ID, execution ID, and permission keys. Infrastructure clients and secrets never enter this context. Search continues to use the existing owner-aware RAG boundary.

## ToolRegistry and dynamic resolution

The allow-list is the only resolution boundary. Graph/runtime code does not contain tool-name conditionals and never accesses vector stores, embeddings, BM25, RRF, or reranking directly.

## Multiple tool calls

The existing runner already supports multiple provider tool calls and its configured parallel mode. Phase 4 preserves that behavior; it does not introduce a new concurrency model.

## Tool failures

Unknown tools, validation failures, authorization failures, and service failures become normalized tool errors, safe tool messages, and execution events. The process and Agent API do not crash.

## Tool Calling vs MCP

Tool calling is the model-to-application request boundary used here. MCP is a broader protocol for discovering and connecting to external tool servers. MCP is intentionally not implemented in this phase.

## Architecture

```text
LiteLLM
   ↓ tool request
AgentRunner
   ↓
ToolRegistry → SearchKnowledgeBaseTool → existing RAGService
   ↓
safe result + Phase 3 execution events
```

## Observability and visualization

Tool request, validation, start, completion, and failure information is represented in the existing execution state/event stream. Agentic AI Studio renders safe lifecycle summaries without exposing hidden reasoning or sensitive content.

## Testing and trade-offs

Focused tests cover resolution, unknown tools, validation, authorization context, normalized failures, event ordering, result injection, and RAG-tool compatibility. Centralizing execution improves safety, while the current in-process execution history remains bounded and non-durable.

## Key takeaways

The LLM chooses intent; the backend decides whether and how a tool executes. Validation, authorization, registry resolution, and safe result normalization are non-negotiable boundaries.
