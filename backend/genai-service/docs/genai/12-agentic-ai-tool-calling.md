# Agentic AI — Phase 2: Tool Calling

LiteLLM exposes provider-native tool calls through the existing provider abstraction. A tool definition contains a name, description, and JSON Schema. The model returns a structured request; it does not execute Python.

```text
LLM tool request
      ↓
ToolRegistry lookup
      ↓
Pydantic validation
   ┌──┴──┐
 valid  invalid
   ↓       ↓
execute  safe error
   ↓
tool result message
```

The initial registry contains `search_knowledge_base(query, top_k, document_id?)`. Its implementation delegates to the existing `RAGService` with `owner_id` from the verified JWT. A model cannot supply or replace that trusted identity.

Multiple independent calls may run concurrently when `AGENT_PARALLEL_TOOLS=true`. The runtime still enforces `MAX_AGENT_TOOL_CALLS`, validates every call independently, and waits for all results before another LLM decision.

Unknown tools, malformed arguments, timeouts, and service failures become safe tool events/results. Provider objects, credentials, private prompts, and unrestricted document content never reach the browser.

## Key takeaway

A model-generated tool call is untrusted data. Registry allowlisting, schema validation, authentication, authorization, and bounded execution turn it into a safe application action.
