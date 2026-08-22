# Agentic AI Capstone — Phase 13: Real-Time Workflow Streaming with SSE

Workflow execution events are published independently of HTTP. The executor emits persisted-in-process envelopes with monotonic sequence numbers; the SSE endpoint replays events after `Last-Event-ID`, then subscribes to live events. Heartbeats are SSE comments and are not execution history.

The endpoint is authenticated and owner-scoped. The current repository has no Redis/pub-sub or durable event table, so this transport is single-instance and process-local. The event publisher abstraction can later be backed by the existing shared infrastructure without changing the executor contract. At-least-once delivery and frontend deduplication are expected.
