"""OpenAI embedding provider adapter."""

from __future__ import annotations

from openai import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AsyncOpenAI,
    AuthenticationError,
    BadRequestError,
    NotFoundError,
    PermissionDeniedError,
    RateLimitError,
)

from app.embeddings.exceptions import (
    EmbeddingAuthenticationError,
    EmbeddingRateLimitError,
    EmbeddingRequestError,
    EmbeddingResponseError,
    EmbeddingTimeoutError,
    EmbeddingUnavailableError,
)
from app.embeddings.models import BatchEmbeddingResult, EmbeddingResult, EmbeddingUsage


class OpenAIEmbeddingProvider:
    def __init__(self, *, api_key: str, model: str, dimensions: int, base_url: str | None = None, name: str = "openai") -> None:
        options = {"api_key": api_key}
        if base_url:
            options["base_url"] = base_url.rstrip("/") + "/"
        self._client = AsyncOpenAI(**options)
        self.name = name
        self.model = model
        self.dimensions = dimensions

    async def embed_text(self, text: str) -> EmbeddingResult:
        result = await self.embed_batch([text])
        return result.embeddings[0]

    async def embed_batch(self, texts: list[str]) -> BatchEmbeddingResult:
        try:
            response = await self._client.embeddings.create(
                model=self.model,
                input=texts,
                dimensions=self.dimensions,
            )
        except APITimeoutError as exc:
            raise EmbeddingTimeoutError("Embedding provider timed out.") from exc
        except RateLimitError as exc:
            raise EmbeddingRateLimitError("Embedding provider rate limit reached.") from exc
        except (AuthenticationError, PermissionDeniedError) as exc:
            raise EmbeddingAuthenticationError("Embedding provider authentication failed.") from exc
        except (BadRequestError, NotFoundError) as exc:
            raise EmbeddingRequestError("Embedding provider rejected the request.") from exc
        except APIConnectionError as exc:
            raise EmbeddingUnavailableError("Embedding provider is unavailable.") from exc
        except APIStatusError as exc:
            if exc.status_code >= 500:
                raise EmbeddingUnavailableError("Embedding provider is unavailable.") from exc
            raise EmbeddingRequestError("Embedding provider rejected the request.") from exc

        items = sorted(response.data, key=lambda item: item.index)
        if len(items) != len(texts):
            raise EmbeddingResponseError(
                f"Provider returned {len(items)} embeddings for {len(texts)} inputs."
            )
        usage = None
        if response.usage is not None:
            usage = EmbeddingUsage(
                prompt_tokens=getattr(response.usage, "prompt_tokens", 0),
                total_tokens=getattr(response.usage, "total_tokens", 0),
            )
        embeddings = [
            EmbeddingResult(
                vector=item.embedding,
                dimensions=len(item.embedding),
                model=response.model,
                usage=None,
            )
            for item in items
        ]
        return BatchEmbeddingResult(
            embeddings=embeddings,
            dimensions=len(embeddings[0].vector) if embeddings else self.dimensions,
            model=response.model,
            usage=usage,
        )
