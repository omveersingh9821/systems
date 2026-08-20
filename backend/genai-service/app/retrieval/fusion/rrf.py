from app.retrieval.schemas import RetrievalCandidate

class ReciprocalRankFusion:
    def __init__(self,k:int=60):
        if k<=0:raise ValueError("RRF k must be positive")
        self.k=k
    def fuse(self,*ranked_lists:list[RetrievalCandidate],limit:int)->list[RetrievalCandidate]:
        merged:dict[str,RetrievalCandidate]={};scores:dict[str,float]={}
        for items in ranked_lists:
            for position,item in enumerate(items,1):
                key=item.chunk_id
                if not key:continue
                scores[key]=scores.get(key,0)+1/(self.k+position)
                if key not in merged:merged[key]=item.model_copy(deep=True)
                else:
                    current=merged[key]
                    for field in ("vector_score","keyword_score","vector_rank","keyword_rank"):
                        value=getattr(item,field)
                        if value is not None:setattr(current,field,value)
                    current.metadata={**current.metadata,**item.metadata}
        ordered=sorted(merged.values(),key=lambda item:scores[item.chunk_id],reverse=True)[:limit]
        return [item.model_copy(update={"fusion_score":scores[item.chunk_id],"fusion_rank":rank}) for rank,item in enumerate(ordered,1)]
