# Agentic AI — Phase 1: Fundamentals

An AI agent is an LLM inside a controlled runtime. The model can choose a registered action, observe its result, and decide again. A workflow follows a fixed path selected by a developer; an agent chooses the next action within boundaries selected by a developer.

```text
Workflow: User → Step A → Step B → Answer

Agent: User → LLM decision → Tool or Answer
                    ↑              |
                    └─ observation ┘
```

## Architecture

The `AgentRunner` owns state, iterations, limits, and termination. `LLMService` and LiteLLM own provider communication. `ToolRegistry` owns the allowlist. Each tool owns input validation and one application action. Event tracing observes safe execution metadata.

The existing `RAGService` remains unchanged. Agentic AI accesses it through `SearchKnowledgeBaseTool`, so normal RAG routes and the agent route coexist.

## Lifecycle

`PENDING → RUNNING → COMPLETED | FAILED | MAX_ITERATIONS`

The runtime never asks for or stores hidden chain-of-thought. It records structured decisions such as selected tool, validated arguments, status, timing, and result summary.

## Key takeaway

The LLM chooses actions; the application controls authentication, tools, validation, limits, data access, and execution.
