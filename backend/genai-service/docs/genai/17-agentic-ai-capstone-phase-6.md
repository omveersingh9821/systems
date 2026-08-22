# Agentic AI Capstone — Phase 6: Real-Time Streaming with SSE

## Why streaming?

Streaming lets users see agent lifecycle events and answer text as the real execution progresses instead of waiting for one large response.

## Token and agent event streaming

The existing normalized `AgentExecutionEvent` model carries lifecycle events, tool events, and `OUTPUT_CHUNK` events. Sequence numbers, execution IDs, and thread IDs remain consistent across the stream.

## SSE fundamentals

The API returns `text/event-stream` frames:

```text
event: output_chunk
data: {"execution_id":"...","metadata":{"content":"Employees"}}
```

## SSE vs WebSockets

SSE is one-way server-to-client delivery over normal HTTP and fits this execution viewer. WebSockets are useful for bidirectional sessions, but would add a different transport and lifecycle. WebSockets are intentionally not implemented.

## Runtime/API separation

`AgentRunner.run_stream` yields normalized events. The FastAPI route only adapts them with the SSE formatter. The runtime does not write HTTP responses and can be reused by future workers or WebSockets.

## POST streaming and frontend parsing

Agent requests contain JSON bodies and authentication, so the frontend uses `fetch` with POST and a `ReadableStream` parser. Browser `EventSource` is not used because it cannot send this request contract.

## Event ordering

Every event carries the existing monotonic `step_number`. The frontend ignores duplicate IDs and reduces events in sequence order.

## execution_id and thread_id

`execution_id` identifies one run. `thread_id` identifies conversation continuity across runs. Both are included in streamed event payloads.

## Cancellation

The Studio uses `AbortController` to stop reading an active stream. The backend handles cancellation cooperatively and does not force-kill arbitrary tool operations. Full resumable stream reconnection is future work.

## Errors and heartbeats

HTTP errors before streaming use normal API responses. Errors after streaming begins become a normalized `error` SSE event. No heartbeat frames are added yet because the current deployment does not require them.

## Checkpoint interaction

The streamed AgentRunner uses the same thread-aware checkpoint callback as normal execution. Checkpoint persistence is attempted during lifecycle transitions and remains independent from SSE transport.

## Observability and security

Existing structured logs, OpenTelemetry, Langfuse, and execution tracing remain authoritative. Tokens are streamed to the authorized requester but are not emitted as verbose production logs. Credentials, hidden reasoning, and unsafe infrastructure details are never sent.

## Trade-offs and key takeaways

SSE is simple, proxy-friendly, and sufficient for one-way execution updates. The current implementation intentionally does not add WebSockets, reconnection/resume protocols, multi-agent streaming, or workflow streaming.
