# Agentic AI — Phase 3: Agent Loop

The agent loop repeatedly calls the LLM until it returns a final answer or reaches a terminal safety condition.

```text
START → call LLM → tool calls?
                    ├─ yes → execute tools → append results → iteration + 1 ↶
                    └─ no  → final answer → END
```

State contains request ID, conversation ID, status, current/max iteration, messages, tool calls, events, model, answer, and termination reason. Tool result messages explain why the next LLM call can use earlier observations.

Limits are configured with `MAX_AGENT_ITERATIONS`, `MAX_AGENT_TOOL_CALLS`, and `AGENT_TIMEOUT_SECONDS`. Streaming is not required for the first version: the HTTP response returns the reusable event model. Future SSE can emit the same events without redesigning frontend state.

OpenTelemetry creates an `agent.run` span. Safe events include agent/LLM/tool start and completion, validation, state update, errors, duration, and termination. Content capture follows existing privacy controls. Hidden reasoning is never telemetry.

## Failures

- Invalid or unknown tools produce controlled tool failures.
- Tool outages are summarized safely.
- Provider failures terminate without stack traces.
- Timeouts and maximum iterations return explicit termination reasons.

## Key takeaway

A production agent loop is explicit, observable, authorized, cancellable in future, and always bounded.
