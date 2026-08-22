# Agentic AI Capstone — Phase 10: Workflow Compiler and Execution Plan

Phase 10 converts a validated workflow definition into a deterministic execution plan. It does not execute nodes.

## Compiler pipeline

`WorkflowDefinition → validate → dependency graph → deterministic topological stages → ExecutionPlan`.

The compiler uses Kahn's algorithm. Ready nodes are sorted by stable node ID, so canvas positions and input array order do not affect the result. Independent ready nodes share a stage and are marked `parallelizable`; no concurrency is started here.

## Plan semantics

Plans contain workflow/version identity, compiler version, entry trigger, stages, node instructions, dependencies, outputs, and condition branch handles. React Flow positions are intentionally excluded from execution semantics. Agent and tool configurations reference stable keys; nothing is invoked.

## API and limitations

`POST /api/v1/workflows` stores a definition in the additive repository boundary. `POST /api/v1/workflows/{workflow_id}/compile` validates and returns a plan with existing authentication and `genai:agents:use` authorization. The current repository did not contain a Phase 9 workflow persistence/canvas implementation, so this initial repository is in-memory and should be replaced by the project's durable workflow repository before production execution.

Workflow execution, conditions, approvals, retries, scheduling, SSE execution, and checkpointing are intentionally not implemented.
