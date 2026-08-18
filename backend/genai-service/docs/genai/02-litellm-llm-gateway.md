# LiteLLM and the LLM layer

This service uses **LiteLLM** as its only chat-completion gateway. Application
code does not call OpenAI, Anthropic, or Google SDKs directly. Both single-turn
answers and multi-turn chat call the asynchronous
`litellm.acompletion(...)` API through `app/llm/client.py`.

## Why LiteLLM

LiteLLM gives the service one OpenAI-style request and response shape across
different model providers. Provider choice is configuration rather than route
logic, which keeps authentication, retrieval, prompt construction, and API
responses unchanged when the selected model changes.

In this implementation LiteLLM provides:

- one asynchronous completion API;
- provider routing from the `LLM_MODEL` string;
- normalized `response.choices[0].message.content` responses;
- a single place to add future retries, fallbacks, callbacks, budgets, or a
  separately hosted LiteLLM Proxy.

Retries, model fallbacks, load balancing, streaming, and budget enforcement are
**not currently configured by this service**. They should not be assumed merely
because LiteLLM supports them.

## Runtime flow

```text
POST /api/v1/rag/query or /api/v1/rag/chat
  -> verify JWT
  -> embed the question with OpenAI embeddings
  -> retrieve top-k chunks from Pinecone
  -> format chunks into the grounded system prompt
  -> LLMClient.generate() or LLMClient.chat()
  -> litellm.acompletion(...)
  -> selected provider/model
  -> answer + retrieved sources + model name
```

The embedding model and generation model are separate. When a LiteLLM Proxy is
configured, both generation and the OpenAI-compatible embedding request use the
proxy and its virtual key. Without a proxy, `EmbeddingService` calls OpenAI
directly. The proxy key must be authorized for `OPENAI_EMBEDDING_MODEL`; access
to a chat model does not automatically grant access to an embedding model.

## Configuration

The settings are loaded from `.env` or environment variables by
`app/core/config.py`.

| Variable | Default | Purpose |
|---|---:|---|
| `LLM_MODEL` | `gpt-4o-mini` | LiteLLM model identifier and provider routing |
| `LLM_TEMPERATURE` | `0.1` | Sampling randomness; low for repeatable RAG answers |
| `LLM_MAX_TOKENS` | `1024` | Maximum generated output tokens |
| `LITELLM_API_BASE` | empty | Optional LiteLLM Proxy base URL |
| `LITELLM_API_KEY` | empty | Virtual key used to authenticate to the proxy |
| `OPENAI_API_KEY` | empty | Direct OpenAI generation and embeddings when no proxy is configured |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding model or proxy alias |
| `EMBEDDING_API_KEY` | empty | Dedicated direct OpenAI embedding key; takes priority over proxy routing |
| `ANTHROPIC_API_KEY` | empty | Anthropic generation |
| `GOOGLE_API_KEY` | empty | Gemini generation |

Examples supported by the current configuration pattern:

```dotenv
# OpenAI
LLM_MODEL=gpt-4o-mini
OPENAI_API_KEY=...

# Anthropic
LLM_MODEL=anthropic/claude-3-5-haiku-20241022
ANTHROPIC_API_KEY=...

# Google Gemini
LLM_MODEL=gemini/gemini-1.5-flash
GOOGLE_API_KEY=...
```

Use a model identifier supported by the installed LiteLLM version and enabled
for the provider account. Restart the service after changing environment
variables because settings are cached for the process lifetime.

Never commit real API keys. In production, inject secrets through the runtime's
secret manager. The client copies configured keys into the provider environment
variables that LiteLLM reads.

### Using a LiteLLM Proxy

To route all generation through an OpenAI-compatible LiteLLM Proxy instead of
connecting directly to a provider, configure:

```dotenv
LITELLM_API_BASE=https://your-litellm-proxy.example.com/
LITELLM_API_KEY=your-virtual-key
LLM_MODEL=your-proxy-model-alias
```

The service passes the proxy URL and virtual key to generation and embedding
requests. `LLM_MODEL` and `OPENAI_EMBEDDING_MODEL` must match aliases exposed to
that key by the proxy. Provider API keys stay behind the proxy and are not
required by this service. Keep the virtual key in a local `.env` or production
secret manager; never place it in source code or `.env.example`.

If `EMBEDDING_API_KEY` is set, embeddings bypass the proxy and go directly to
OpenAI while chat generation continues through LiteLLM. The embedding routing
priority is: dedicated `EMBEDDING_API_KEY`, then LiteLLM Proxy, then the general
`OPENAI_API_KEY` fallback.

## Single-turn generation

`POST /api/v1/rag/query` accepts a question, optional `top_k`, and optional
`document_id`. After retrieval it calls:

```python
await litellm.acompletion(
    model=settings.llm_model,
    messages=[
        {"role": "system", "content": grounded_prompt},
        {"role": "user", "content": question},
    ],
    temperature=settings.llm_temperature,
    max_tokens=settings.llm_max_tokens,
)
```

Use this endpoint for independent questions where conversation history is not
needed.

## Multi-turn chat

`POST /api/v1/rag/chat` retrieves chunks using the **last user message**. It
then sends the grounded system prompt followed by the complete supplied message
history to LiteLLM. Earlier turns help the model understand follow-up questions,
but they do not participate directly in vector retrieval.

Client-provided message roles should be `user` or `assistant`. The server owns
the system prompt; clients should not supply system messages.

## Grounding prompt and context

Each retrieved chunk is formatted with its filename, relevance score, and text:

```text
[1] Source: architecture.md (relevance: 0.95)
<retrieved text>
```

Chunks are separated and injected into the system prompt. The prompt instructs
the model to use only that context, admit when the knowledge base is
insufficient, avoid fabrication, and cite a document or section when relevant.

This reduces hallucination risk but does not mathematically guarantee truthful
answers. Callers should display the returned `sources` so users can verify the
answer. Retrieved document text is sent to the selected external model provider;
do not ingest sensitive data unless that provider and account configuration are
approved for it.

## API response

Both RAG endpoints return:

```json
{
  "answer": "Generated answer",
  "sources": [
    {
      "document_id": "...",
      "filename": "architecture.md",
      "text": "Retrieved chunk",
      "score": 0.95,
      "chunk_index": 0
    }
  ],
  "model": "gpt-4o-mini"
}
```

The API currently returns a completed answer rather than a token stream. Token
usage, finish reason, latency, and provider request IDs are not exposed in the
response.

## Failure behavior and operations

Provider authentication failures, rate limits, timeouts, invalid model names,
and exhausted quotas currently propagate through FastAPI as server errors.
There is no configured fallback model or circuit breaker. For production:

1. map LiteLLM/provider exceptions to stable HTTP error responses;
2. configure bounded retries only for transient failures;
3. add request timeouts and cancellation handling;
4. record latency, token usage, model, and failure category without logging
   prompts, document context, API keys, or other sensitive content;
5. add provider/model fallbacks only after confirming prompt and parameter
   compatibility;
6. enforce input/history/context limits before sending requests;
7. evaluate answer quality, groundedness, retrieval relevance, cost, and latency
   before changing models or prompt settings.

`LLM_TEMPERATURE=0.1` is intentional for factual RAG. Raising it can make output
more varied but less deterministic. `LLM_MAX_TOKENS` limits output, not the total
prompt size; retrieved chunks and chat history also consume the model's context
window.

## Testing

Tests mock `LLMClient`, embeddings, and Pinecone so they do not call paid model
providers. When adding direct `LLMClient` tests, mock `litellm.acompletion` and
verify the model, system prompt, roles, temperature, token limit, and normalized
answer extraction. Run live provider smoke tests separately with explicit test
credentials and spending limits.
