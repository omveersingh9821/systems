# LLM Infrastructure

## Why an abstraction?

RAG is application logic; provider calls are infrastructure. Keeping them separate prevents model vendors, SDK response shapes, credentials, and retry rules from leaking into retrieval or prompt construction.

```text
React -> FastAPI -> RAGService -> RetrievalService -> ContextBuilder -> PromptBuilder
                              \-> LLMService -> ModelRouter -> LiteLLMProvider -> model
```

`RAGService` knows documents, context, prompts, and sources. `LLMService` knows invocation policy. `LiteLLMProvider` knows only how to call and normalize LiteLLM.

## What is LiteLLM?

LiteLLM exposes one completion API for models hosted by OpenAI, Anthropic, Gemini, and many other providers. This application uses it as a Python library—not a separate proxy deployment. Provider credentials remain environment variables.

## Provider abstraction and normalized output

`LLMProvider` defines `generate()` and `generate_stream()`. Both accept application `LLMMessage` values. Responses are converted to `LLMResponse`, `LLMStreamChunk`, and `TokenUsage`; raw LiteLLM objects never leave the adapter.

```json
{"input_tokens":1000,"output_tokens":200,"total_tokens":1200}
```

Missing usage remains `null`; the application does not invent counts.

## Configuration and model routing

`LLMConfig` validates provider, model, temperature (0–2), positive token/timeout limits, bounded retry count, and an optional distinct fallback model at startup. `ModelRouter` currently returns only the configured primary and fallback. Its task and tenant inputs provide a seam for future cost, quality, and latency routing without changing RAG.

Temperature controls sampling randomness; `0.1` favors repeatable grounded answers. `max_tokens` caps generated output, not prompt size. Timeout bounds each provider attempt.

## Retries, backoff, and fallback

Only transient failures—timeouts, temporary unavailability, connection failures, and rate limits—are retried:

```text
attempt 1 --fail--> wait base * 2^0
attempt 2 --fail--> wait base * 2^1
attempt 3 --fail--> stop
```

Authentication, model, configuration, and invalid-request failures fail immediately. After primary retries are exhausted, an optional fallback model is tried. Fallback never hides invalid credentials or bad configuration.

## Streaming

```text
LiteLLM async chunks -> normalized chunks -> LLMService -> SSE -> fetch ReadableStream -> React state
```

`POST /api/v1/rag/query/stream` sends `token`, then `complete` with sources and metadata, or a safe `error`. The browser renders each token immediately. If a stream has emitted output, it is not replayed because retrying would duplicate text. The UI aborts the request on disconnect/unmount.

## Cost tracking

`CostCalculator` centralizes estimation. The current implementation consults LiteLLM's model price catalog. If a model has no price data, cost is `null`. Values are estimates, never billing records.

## Structured output

`generate_structured()` parses JSON and validates it against an application-owned Pydantic model. Invalid JSON or schema mismatches become normalized response errors. Arbitrary model JSON is never trusted directly.

## Failure and security policy

Provider exceptions are mapped to safe timeout, busy, unavailable, request, and configuration messages. Structured logs contain provider, selected model, latency, usage, estimated cost, retry count, and fallback state. They do not contain API keys, access tokens, full prompts, document context, or complete model answers.

## RAG + LLM ownership

LiteLLM must not own retrieval, context selection, citations, or prompt policy. Those rules are specific to this product and must remain testable without a provider. Conversely, RAG never imports LiteLLM or a vendor SDK.

## Frontend application flow

```text
Authenticated user
  -> existing React Router / layout / sidebar
  -> Chat submits with shared JWT API client
  -> FastAPI verifies JWT and scopes retrieval to userId
  -> SSE token events append to the active answer
  -> complete event renders model, tokens, latency, cost estimate, and sources
```

The normal `POST /api/v1/rag/query` remains available for non-streaming callers. Unauthorized, timeout, disconnect, provider, and backend errors are handled without exposing raw responses.

## Next infrastructure stages

Langfuse can later capture traces, prompt versions, feedback, and model cost. OpenTelemetry can connect HTTP, retrieval, database, and LLM spans. Neither is enabled yet; the provider-neutral service and structured event fields are the integration points.
