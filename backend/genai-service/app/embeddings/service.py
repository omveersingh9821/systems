"""
Embedding Service
=================
Converts text into dense vector representations using OpenAI's embedding API.

Model: text-embedding-3-small
-------------------------------
- 1536 dimensions
- ~5× cheaper than text-embedding-ada-002
- Better MTEB benchmark scores than ada-002
- Supports Matryoshka dimension reduction (truncate to 256/512 dims if needed)

Why embeddings?
---------------
Embeddings map text into a high-dimensional space where semantically similar
texts are geometrically close. This enables vector search — finding relevant
chunks by meaning, not keyword overlap.

Example
-------
  "What is the upload size limit?"
  "Files larger than 5 MB use multipart upload"

These sentences share no words but their embeddings are close in vector space.
The retriever finds the second sentence even though the query doesn't say "5 MB".

Usage
-----
    service = EmbeddingService()
    vectors = await service.embed_texts(["hello world", "foo bar"])
    query_vec = await service.embed_query("what is RAG?")
"""

from openai import AsyncOpenAI
import structlog
from app.core.config import get_settings

log = structlog.get_logger()
settings = get_settings()


class EmbeddingService:
    """
    Async wrapper around an OpenAI-compatible Embeddings API.

    When a LiteLLM Proxy is configured, embedding requests use its base URL and
    virtual key. Otherwise they go directly to OpenAI.

    Always use embed_query() for a single query and embed_texts() for batches.
    OpenAI charges per token, so batching is important at scale.
    """

    def __init__(self):
        if settings.embedding_api_key:
            self._client = AsyncOpenAI(api_key=settings.embedding_api_key)
            self.backend = "openai-dedicated"
        elif settings.litellm_api_base:
            self._client = AsyncOpenAI(
                api_key=settings.litellm_api_key,
                base_url=settings.litellm_api_base.rstrip("/"),
            )
            self.backend = "litellm-proxy"
        else:
            self._client = AsyncOpenAI(api_key=settings.openai_api_key)
            self.backend = "openai"
        self.model = settings.openai_embedding_model
        self.dimensions = settings.openai_embedding_dimensions

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        """
        Embed a batch of texts.

        OpenAI accepts up to 2048 inputs per request.
        Each string should be under 8191 tokens (~32k characters).
        For larger corpora, split into batches of 256–512 before calling.

        Parameters
        ----------
        texts : list[str]
            The strings to embed. Order is preserved in the response.

        Returns
        -------
        list[list[float]]
            One embedding vector per input text.
        """
        if not texts:
            return []

        log.info(
            "embeddings.batch",
            count=len(texts),
            model=self.model,
            backend=self.backend,
        )

        response = await self._client.embeddings.create(
            model=self.model,
            input=texts,
        )
        # OpenAI guarantees response order matches input order
        return [item.embedding for item in response.data]

    async def embed_query(self, query: str) -> list[float]:
        """
        Embed a single query string.

        Convenience wrapper over embed_texts() for the common case of
        embedding one query at retrieval time.
        """
        results = await self.embed_texts([query])
        return results[0]
