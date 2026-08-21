# 05 — Retrieval and RAG

```text
question → secured retrieval → ranked real chunks → context builder → prompt builder → LLM → answer + citations
```

Retrieval-Augmented Generation grounds an LLM in application documents. The backend derives ownership and optional metadata filters before search. Retrieved chunks retain stable IDs, source names, ranks, scores, offsets, and document IDs so citations can reopen the same persisted chunk.

The context builder combines only selected real chunks and reports known character, token, and source counts. The prompt builder remains server-owned and separate from provider communication. `LLMService` receives the original question and built context, then returns normalized model, usage, latency, retry, fallback, and cost metadata. SSE endpoints emit tokens immediately and attach sources only at completion.

Retrieval can return no context, irrelevant context, conflicting versions, or provider failures. The application must preserve tenant filters, limit Top K, expose sources, avoid logging private prompts/documents, and evaluate recall and groundedness rather than assuming a fluent answer is correct.
