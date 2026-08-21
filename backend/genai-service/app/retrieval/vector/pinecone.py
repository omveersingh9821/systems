from app.embeddings.service import EmbeddingService
from app.filtering.schemas import RetrievalFilter
from app.retrieval.retriever import VectorRetriever,get_retriever
from app.retrieval.schemas import RetrievalCandidate
from app.pipeline_trace import get_pipeline_trace
import time

class PineconeVectorSearch:
    name="pinecone"
    def __init__(self,embedding_service=None,retriever:VectorRetriever|None=None):
        self.embedding_service=embedding_service or EmbeddingService();self.retriever=retriever or get_retriever()
    async def search(self,query,filters:RetrievalFilter,limit):
        started=time.perf_counter()
        vector=await self.embedding_service.embed_query(query)
        trace=get_pipeline_trace()
        if trace:trace.add("QUERY_EMBEDDING",duration_ms=(time.perf_counter()-started)*1000,
            input_summary={"character_count":len(query)},output_summary={"model":getattr(self.embedding_service,"model",None),"dimensions":len(vector)},
            debug_data={"vector_preview":vector[:8]})
        chunks=await self.retriever.retrieve(vector,top_k=limit,document_id=filters.document_id,
            owner_id=filters.owner_user_id,metadata_filters=filters)
        return [RetrievalCandidate(chunk_id=c.get("chunk_id",""),document_id=c.get("document_id",""),
            content=c.get("text",""),metadata=c,vector_score=float(c.get("score",0)),vector_rank=rank)
            for rank,c in enumerate(chunks,1)]
