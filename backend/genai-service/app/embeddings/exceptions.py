"""Application-level embedding failures safe to translate at API boundaries."""


class EmbeddingError(Exception):
    """Base embedding failure."""


class EmbeddingConfigurationError(EmbeddingError):
    pass


class EmbeddingInputError(EmbeddingError):
    pass


class EmbeddingProviderError(EmbeddingError):
    pass


class RetryableEmbeddingError(EmbeddingProviderError):
    pass


class EmbeddingTimeoutError(RetryableEmbeddingError):
    pass


class EmbeddingRateLimitError(RetryableEmbeddingError):
    pass


class EmbeddingUnavailableError(RetryableEmbeddingError):
    pass


class EmbeddingAuthenticationError(EmbeddingProviderError):
    pass


class EmbeddingRequestError(EmbeddingProviderError):
    pass


class EmbeddingResponseError(EmbeddingProviderError):
    pass


class EmbeddingDimensionError(EmbeddingResponseError):
    pass
