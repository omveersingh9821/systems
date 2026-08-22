# Agentic AI Capstone — Phase 11: Workflow Executor and Runtime

Phase 11 adds a bounded fail-fast executor on top of the Phase 10 plan. Stages run in dependency order and handlers invoke only existing AgentService or ToolRegistry boundaries. Trigger, agent, tool, and structured condition nodes are supported.

Variables use explicit paths such as `{{input.question}}` and `{{nodes.agent.output.answer}}`; expressions, `eval`, and `exec` are not allowed. Node results are structured and safe failures stop dependent work. Execution inspection is owner-scoped.

The initial execution store is in-memory because the repository had no durable Phase 9 workflow execution persistence. Distributed workers, retries, workflow HITL, SSE execution streaming, scheduling, and checkpoint/resume remain future work.
