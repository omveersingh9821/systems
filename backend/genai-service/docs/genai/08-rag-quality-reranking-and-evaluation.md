# 08 — RAG Quality, Reranking, and Evaluation

```text
retrieve Top N → reranker(question, chunk) → ordered Top K → context → answer
```

Vector or hybrid retrieval optimizes recall. A reranker evaluates the question and each candidate together, producing a more precise score and final order. The application preserves original vector, keyword, and fusion ranks so movement is explainable. If the configured reranker fails, the bounded fallback can retain retrieval order rather than failing the entire RAG request.

Retrieval quality asks whether expected chunks appeared. Useful metrics include Recall@K, Precision@K, and Mean Reciprocal Rank. Answer quality asks whether the response is faithful to context, relevant to the question, and supported rather than hallucinated. LLM judges require validated structured output and are subjective signals—not mathematical truth.

The current repository integrates the reranking abstraction, provider selection, observability, fallback, and visualization. A complete persisted evaluation dataset/run API and comparison UI are not yet implemented. When added, runs must be asynchronous, version configurations, preserve historical results, track judge cost, enforce document access, and compare baseline versus changed retrieval configurations.
