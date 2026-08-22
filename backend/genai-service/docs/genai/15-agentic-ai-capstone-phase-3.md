# Agentic AI Capstone — Phase 3: Agent State and Execution Visualization

## What is execution state?

Execution state is the bounded snapshot of one agent run: its execution ID, status, iteration, messages, tool calls, answer, and termination reason.

## State vs memory

Phase 3 state exists only for one execution. Persistent cross-session memory and checkpoints are intentionally not implemented yet.

## State vs events

State describes what is true now. Events describe what happened and in what order. The Studio derives its graph and timeline from ordered events while retaining the final state for inspection.

## State lifecycle

```text
START → AGENT → TOOL? → AGENT → END
```

The existing bounded `AgentRunner` remains the execution authority. Phase 3 adds normalized event fields without replacing its response contract.

## Why dependencies do not belong in state

Clients such as LLM, RAG, and ToolRegistry instances are application dependencies. Keeping them outside state makes execution data serializable, testable, and safe to inspect.

## Execution ID and sequencing

The existing request ID is reused as the stable execution ID. Each event receives a monotonically increasing `step_number`. Duplicate or stale events are ignored by the frontend reducer.

## Event model

Events preserve the existing `type` and add normalized fields: `event_type`, `node`, `sequence` (`step_number`), iteration, status, timestamp, and bounded metadata. Supported normalized types include execution start/completion/failure, node start/completion, tool request/start/completion.

## Agent → Tool → Agent loop

The LLM requests a registered tool, the runner validates and executes it, appends a safe tool result to messages, and calls the LLM again. A no-tool response transitions directly to the final answer.

## Backend architecture

```text
Agent API → AgentService → AgentRunner → LiteLLM / ToolRegistry / RAG
                         ↓
                 AgentState + events
                         ↓
              bounded execution inspection store
```

`GET /api/v1/agents/executions/{execution_id}` is additive, permission-protected, and owner-scoped. The in-process store is intentionally bounded until durable execution history is designed.

## Frontend reducer and graph

The Capstone Studio uses a deterministic reducer. Events move START, AGENT, TOOL, and END nodes through pending, running, completed, and failed states. The event timeline renders the same ordered event stream; no arbitrary frontend timers are used.

## Error visualization

Normalized failure events mark the relevant tool or terminal node as failed and show only safe error metadata. Existing public error handling remains unchanged.

## Alternatives and trade-offs

An event database, Redis Pub/Sub, SSE, or WebSockets could support durable/live streams, but they would add infrastructure before the current execution contract needs it. The bounded inspection store is simple and real, but it is process-local and not suitable for multi-instance history.

## Observability integration

Execution events complement existing OpenTelemetry, Langfuse, structured logs, and RAG pipeline traces. They are not a replacement tracing system.

## Intentionally not implemented

Persistent memory, checkpoints, SSE, WebSockets, multi-agent orchestration, human-in-the-loop, Workflow Studio, and a workflow execution engine remain future phases.

## Key takeaways

State answers “what is true?” Events answer “what happened?” Together they make the real bounded agent path understandable without exposing hidden chain-of-thought.
