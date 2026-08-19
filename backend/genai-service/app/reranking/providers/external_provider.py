import httpx
from app.reranking.schemas import RerankCandidate

class ExternalReranker:
    name="external"
    def __init__(self,url:str,api_key:str,model:str):self.url=url;self.api_key=api_key;self.model=model
    async def rerank(self,query,candidates,top_k):
        async with httpx.AsyncClient(timeout=30) as client:
            response=await client.post(self.url,headers={"Authorization":f"Bearer {self.api_key}"},
                json={"model":self.model,"query":query,"documents":[item.text for item in candidates],"top_n":top_k})
            response.raise_for_status();results=response.json()["results"]
        return [candidates[item["index"]].model_copy(update={"reranker_score":float(item["relevance_score"]),"final_rank":rank}) for rank,item in enumerate(results,1)]
