"""Vector-store application failures."""


class VectorStoreError(Exception):
    pass


class VectorStoreConfigurationError(VectorStoreError):
    pass


class VectorStoreValidationError(VectorStoreError):
    pass


class VectorStoreUnavailableError(VectorStoreError):
    pass
