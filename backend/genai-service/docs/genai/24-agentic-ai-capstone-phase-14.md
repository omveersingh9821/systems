# Agentic AI Capstone — Phase 14: Distributed Execution and Background Workers

Phase 14 moves workflow start requests onto a Redis-backed durable job list. The API validates authorization, enqueues a job, and returns `QUEUED`; `python -m app.workflows.worker` consumes jobs and calls the existing WorkflowExecutor.

The queue is at-least-once and currently uses Redis lists with a single-instance worker abstraction. The executor remains stateless between jobs and publishes the existing SSE events. Checkpoints and approval semantics remain unchanged. Crash recovery, durable job records, leases, and multi-instance claim guarantees require a later production queue migration.
