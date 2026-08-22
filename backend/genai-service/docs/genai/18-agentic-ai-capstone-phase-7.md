# Agentic AI Capstone — Phase 7: Human-in-the-Loop

Phase 7 adds a backend-enforced approval boundary for tools classified as requiring approval. The existing read-only knowledge search remains `ALLOW`.

## Lifecycle

`Agent → policy → approval request → durable checkpoint → approve/reject → resume`.

Approval records are stored separately from checkpoint state. Decisions use a conditional `PENDING` update, so the first decision wins and double clicks cannot execute an action twice. The current runtime is the bounded AgentRunner; LangGraph is not installed in this service, so this is an additive durable pause/resume boundary rather than a claimed LangGraph interrupt.

## Security and observability

Approval endpoints require the existing `genai:agents:use` permission and owner isolation. Payloads contain bounded input summaries only. Existing execution events and structured logging remain the observability path.

## Limitations

There is no expiration scheduler or approval role hierarchy yet. Approval resume currently returns a safe normalized state; a future LangGraph runtime can map the same ApprovalRequest to its official interrupt/checkpointer APIs.
