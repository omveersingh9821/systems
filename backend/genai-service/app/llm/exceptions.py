"""Safe application exceptions for LLM failures."""

class LLMError(Exception):
    public_message = "The AI service could not complete the request."

class LLMTransientError(LLMError):
    public_message = "The AI service is temporarily unavailable."

class LLMTimeoutError(LLMTransientError):
    public_message = "The AI service took too long to respond."

class LLMRateLimitError(LLMTransientError):
    public_message = "The AI service is temporarily busy. Please try again."

class LLMAuthenticationError(LLMError):
    public_message = "Internal configuration error."

class LLMConfigurationError(LLMError):
    public_message = "Internal configuration error."

class LLMInvalidRequestError(LLMError):
    public_message = "The AI request was invalid."

class LLMResponseError(LLMError):
    public_message = "The AI service returned an invalid response."
