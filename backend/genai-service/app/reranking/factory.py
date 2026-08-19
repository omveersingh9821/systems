from app.core.config import get_settings
from app.reranking.providers import CrossEncoderReranker,ExternalReranker

def build_reranker(settings=None):
    value=settings or get_settings()
    if value.reranker_provider=="local_cross_encoder":return CrossEncoderReranker(value.reranker_model)
    if value.reranker_provider=="external":
        if not value.reranker_api_url or not value.reranker_api_key:raise ValueError("External reranker configuration is incomplete")
        return ExternalReranker(value.reranker_api_url,value.reranker_api_key,value.reranker_model)
    raise ValueError(f"Unsupported reranker provider: {value.reranker_provider}")
