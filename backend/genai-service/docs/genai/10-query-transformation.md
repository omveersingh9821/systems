# 10 — Query Transformation

User wording is optimized for conversation, not always for search. References such as “that policy,” broad wording, synonyms, and multi-part questions can hide the terms or intent needed by retrieval. Query transformation creates retrieval helpers while preserving the original question for the final answer.

```text
original question → router → direct / rewrite / multi-query / HyDE / decompose
                              ↓
                  secured hybrid retrieval → merge → rerank → real chunks
                              ↓
                  original question + real context → LLM answer
```

## Query routing

The conservative router selects one strategy rather than paying for every technique. A short standalone factual query is `DIRECT`. A conversation-dependent reference is `REWRITE`. Alternative intents favor `MULTI_QUERY`; abstract semantic requests can use `HYDE`; comparisons and multi-part questions use `DECOMPOSE`. Each capability can be disabled independently. The initial router is deterministic and provider-neutral, so a validated LiteLLM classifier can replace it later without changing retrieval.

## Rewriting and conversation context

Rewriting turns “What about manager approval?” plus recent remote-work discussion into a standalone search query. It must not answer or invent facts. Only the authenticated request's recent history is used, bounded by message and character limits; the whole conversation is never sent blindly. Future summarization can plug into the selector.

## Multi-query retrieval

Multi-query generates a small set of alternative phrasings, includes the original where appropriate, normalizes whitespace, deduplicates case-insensitively, and enforces `MULTI_QUERY_MAX`. Retrievals run concurrently and their candidates are merged by stable chunk ID with RRF. More queries can improve recall, but add embedding/search latency and cost.

## HyDE

Hypothetical Document Embeddings generate a short passage resembling a relevant answer and use that text only to search for real chunks. This can bridge abstract language to concrete semantic content.

The hypothetical passage may hallucinate. It is ephemeral: it is never stored, indexed, cited, shown as a trusted source, added to factual context, or passed as evidence to final generation. Only retrieved real document chunks reach the context builder.

## Decomposition

A comparison such as “compare casual and sick leave and say which carries forward” becomes bounded atomic sub-questions. Each uses the same security boundary; evidence is merged and reranked once. Decomposition is never recursive, and the final LLM still answers the original comparison rather than independently publishing sub-answers.

## Security, failures, and observability

The backend builds one mandatory owner/tenant filter from trusted authentication context and applies it to every generated query. Transformation output cannot supply or override authorization metadata. User filters are validated separately.

Router or transformation timeout, invalid structured JSON, provider error, or empty output falls back to `DIRECT` with the original query. Limits bound messages, generated queries, sub-questions, time, and downstream concurrency. The `query_transform` span records strategy, count, latency, failure and fallback without recording private prompts or history by default. No hidden model reasoning is exposed—only structured outputs may appear in an authorized future debug view.

## Configuration and evaluation

Environment settings control the overall feature, router, rewrite, multi-query, HyDE, decomposition, maxima, history bounds, and timeout. Compare a no-transformation baseline with one strategy at a time using Recall@1/5, MRR, Precision@K, faithfulness, answer/context relevance, latency, tokens, and cost. Improvements in recall must be weighed against extra calls and latency; LLM-generated transformations are useful heuristics, not ground truth.
