from pydantic import BaseModel, Field
from app.rag.service import RAGService


class SearchKnowledgeBaseArguments(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=20)
    document_id: str | None = None


class SearchKnowledgeBaseTool:
    name = "search_knowledge_base"
    description = "Search the authenticated user's knowledge base and return a grounded answer with sources."
    arguments_schema = SearchKnowledgeBaseArguments
    required_permission = "genai:agents:use"
    risk_level = "READ"
    approval_policy = "ALLOW"

    def __init__(self, rag_service: RAGService | None = None):
        self.rag_service = rag_service or RAGService()

    def definition(self):
        return {"type": "function", "function": {"name": self.name, "description": self.description,
            "parameters": self.arguments_schema.model_json_schema()}}

    async def execute(self, arguments: SearchKnowledgeBaseArguments, *, owner_id: str):
        result = await self.rag_service.query(arguments.query, top_k=arguments.top_k,
            document_id=arguments.document_id, owner_id=owner_id)
        return {"answer": result.answer, "sources": [source.model_dump() for source in result.sources], "model": result.model}
