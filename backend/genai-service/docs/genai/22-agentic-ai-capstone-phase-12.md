# Agentic AI Capstone — Phase 12: Checkpointing, Human Approval, Pause and Resume

Phase 12 adds immutable JSON-safe execution checkpoints and workflow-level Human Approval. A workflow pauses by persisting its state and a pending approval record; no worker remains blocked. The approval endpoint performs an owner-scoped decision and resumes or rejects the execution.

Checkpoint snapshots carry schema version `1`, workflow identity/version, stage, node results, and input. Resume is version-bound and never uses a later edited workflow definition. Approval decisions are conditional on `PENDING` and therefore idempotent within the current execution store.

The current repository has no durable workflow execution database, so checkpoint and approval records are in-process. A later phase must move these immutable records to the existing durable database before multi-instance production deployment. Agent-level HITL remains separate and unchanged.
