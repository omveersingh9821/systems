# AI Observability

Observability answers what happened inside a request, why it was slow, and where it failed. Logs describe events, metrics show aggregate behavior, and traces connect one request's operations.

## Trace model

A **trace** is the full request lifecycle. A **span** is one timed operation inside it.

```text
rag.query (2.4s)
├── retrieval
│   ├── embedding.generate (120ms)
│   └── vector.search (80ms)
├── context.build (20ms)
├── prompt.build
└── llm.generate (2.18s)
    ├── llm.attempt_1
    └── llm.attempt_2 / fallback
```

This example immediately shows that generation—not retrieval—is the bottleneck.

## OpenTelemetry and Langfuse

```text
Application → OpenTelemetry instrumentation/context → telemetry → Langfuse
```

OpenTelemetry standardizes trace context, spans, metrics, semantic attributes, sampling, and OTLP export. Langfuse is the AI-focused backend and UI for model traces, token/cost analysis, prompts, evaluations, and debugging. They are complementary, not necessarily competitors. The current Langfuse Python SDK is OpenTelemetry-native and preserves W3C parent/child context.

FastAPI is instrumented with the official OpenTelemetry integration. Custom application operations use `ObservabilityService`; only its exporter imports Langfuse. An optional `OTEL_EXPORTER_OTLP_ENDPOINT` sends traces and metrics to a collector or compatible backend.

## RAG and LLM telemetry

Retrieval records `top_k`, result count and bounded scores. Embeddings record provider, model, dimensions, batch size and returned usage. Vector search records store, collection, filter presence, result count and top score—never the authorization filter. Context and prompt spans record counts, sizes, names, and versions. LLM generations use current `gen_ai.*` attributes for provider, requested/final model, input/output tokens and finish reason, plus retry, fallback, latency, and estimated cost.

Attempts are child observations, so transient errors, exponential backoff, and fallback selection remain visible. Exceptions mark their active span as failed using a safe error type/message.

## Metrics

OpenTelemetry instruments counters and histograms for `rag_requests_total`, `rag_errors_total`, `rag_latency`, `retrieval_latency`, `embedding_latency`, `llm_latency`, `llm_input_tokens`, `llm_output_tokens`, `retrieval_results`, `fallback_count`, and `retry_count`. Metrics are aggregated and do not include prompts or document content.

## Correlation

Every HTTP request receives or reuses `X-Request-ID`. Structured logs add `request_id` and the active W3C `trace_id`. Responses expose only the safe request ID. Langfuse keys, span internals, tokens, and private telemetry never reach React.

## Sampling and environments

Use `APP_ENV` for development, staging, or production. `OTEL_TRACES_SAMPLER` and `OTEL_TRACES_SAMPLER_ARG` control standard OTel sampling; `LANGFUSE_SAMPLE_RATE` controls Langfuse observations. Development can use `always_on`; production can use `parentbased_traceidratio` with an appropriate ratio. Sampling decisions should balance incident visibility, cost, and policy.

## Privacy

`OBSERVABILITY_CAPTURE_CONTENT=false` is the mandatory default. Full documents, prompts, questions, contexts, answers, credentials, access tokens, and authorization filters are excluded. Enabling content capture can send private material to configured telemetry systems; perform a privacy/security review, define retention and access controls, and obtain required consent first.

## Production considerations

Use TLS, secret management, restricted Langfuse projects, retention policies, regional endpoints, bounded metadata, exporter queues, and health monitoring. Langfuse Cloud requires only environment credentials; no local stack is forced. Self-hosting should be evaluated separately for operational cost and data residency.
