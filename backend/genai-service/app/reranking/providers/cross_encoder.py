import asyncio
from app.reranking.schemas import RerankCandidate

class CrossEncoderReranker:
    name="local_cross_encoder"
    def __init__(self,model_name:str):self.model_name=model_name;self._model=None
    def _load(self):
        if self._model is None:
            from sentence_transformers import CrossEncoder
            self._model=CrossEncoder(self.model_name)
        return self._model
    async def rerank(self,query,candidates,top_k):
        if not candidates:return []
        scores=await asyncio.to_thread(self._load().predict,[(query,item.text) for item in candidates])
        ranked=sorted(zip(candidates,scores),key=lambda pair:float(pair[1]),reverse=True)[:top_k]
        return [item.model_copy(update={"reranker_score":float(score),"final_rank":rank}) for rank,(item,score) in enumerate(ranked,1)]
