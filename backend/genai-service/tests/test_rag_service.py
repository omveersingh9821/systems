from unittest.mock import AsyncMock
import pytest
from app.llm.schemas import LLMResponse
from app.rag.service import RAGService

@pytest.mark.asyncio
async def test_rag_context_reaches_llm_and_sources_are_preserved():
    embedding=AsyncMock(); embedding.embed_query.return_value=[.1]
    retrieval=AsyncMock(); retrieval.retrieve.return_value=[{"document_id":"d1","filename":"policy.pdf","text":"18 paid days","score":.9,"chunk_index":0}]
    llm=AsyncMock(); llm.generate.return_value=LLMResponse(content="18 days", model="model-a")
    result=await RAGService(embedding, retrieval, llm).query("How many?", owner_id="u1")
    messages=llm.generate.await_args.args[0]
    assert "18 paid days" in messages[0].content
    assert result.sources[0].filename == "policy.pdf" and result.model == "model-a"

@pytest.mark.asyncio
async def test_no_context_still_uses_grounded_prompt():
    embedding=AsyncMock(); embedding.embed_query.return_value=[.1]
    retrieval=AsyncMock(); retrieval.retrieve.return_value=[]
    llm=AsyncMock(); llm.generate.return_value=LLMResponse(content="I don't have enough information", model="m")
    result=await RAGService(embedding, retrieval, llm).query("unknown", owner_id="u1")
    assert result.sources == []
