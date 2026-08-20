"""Incremental in-memory BM25 for development; replace with OpenSearch in production."""
import math,re,threading
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from app.filtering.schemas import RetrievalFilter
from app.retrieval.schemas import RetrievalCandidate

TOKEN=re.compile(r"\b\w+\b",re.UNICODE)
def tokenize(value:str)->list[str]:return TOKEN.findall(value.lower())

@dataclass
class IndexedChunk:
    chunk_id:str;document_id:str;content:str;metadata:dict;terms:Counter;length:int

class BM25KeywordSearch:
    name="in_memory_bm25"
    def __init__(self,k1:float=1.5,b:float=.75):self.k1=k1;self.b=b;self._chunks={};self._lock=threading.RLock()
    def index_document(self,document_id:str,chunks:list[dict],*,owner_user_id:str,document_metadata:dict|None=None):
        self.delete_document(document_id)
        base={"owner_user_id":owner_user_id,"owner_id":owner_user_id,"document_id":document_id,**(document_metadata or {})}
        with self._lock:
            for chunk in chunks:
                content=chunk.get("text","");terms=Counter(tokenize(content));chunk_id=chunk.get("chunk_id","")
                metadata={**base,**chunk.get("metadata",{}),"chunk_index":chunk.get("chunk_index",0)}
                self._chunks[chunk_id]=IndexedChunk(chunk_id,document_id,content,metadata,terms,sum(terms.values()))
    def delete_document(self,document_id:str):
        with self._lock:
            for key in [key for key,value in self._chunks.items() if value.document_id==document_id]:self._chunks.pop(key,None)
    def _allowed(self,item:IndexedChunk,f:RetrievalFilter)->bool:
        m=item.metadata
        if m.get("owner_user_id",m.get("owner_id"))!=f.owner_user_id:return False
        if f.organization_id and m.get("organization_id")!=f.organization_id:return False
        if f.document_id and item.document_id!=f.document_id:return False
        if f.category and m.get("category") not in f.category:return False
        if f.document_type and m.get("document_type",m.get("content_type")) not in f.document_type:return False
        if f.tags and not set(f.tags).intersection(m.get("tags",[])):return False
        created=m.get("created_at")
        if isinstance(created,str):
            try:created=datetime.fromisoformat(created)
            except ValueError:created=None
        if f.created_from and (not created or created<f.created_from):return False
        if f.created_to and (not created or created>f.created_to):return False
        return True
    async def search(self,query,filters:RetrievalFilter,limit):
        terms=tokenize(query)
        with self._lock:documents=[item for item in self._chunks.values() if self._allowed(item,filters)]
        if not terms or not documents:return []
        count=len(documents);avgdl=sum(item.length for item in documents)/count or 1
        dfs={term:sum(1 for item in documents if term in item.terms) for term in set(terms)}
        scored=[]
        for item in documents:
            score=0.0
            for term in terms:
                freq=item.terms.get(term,0)
                if not freq:continue
                idf=math.log(1+(count-dfs[term]+.5)/(dfs[term]+.5))
                score+=idf*(freq*(self.k1+1))/(freq+self.k1*(1-self.b+self.b*item.length/avgdl))
            if score>0:scored.append((score,item))
        scored.sort(key=lambda pair:pair[0],reverse=True)
        return [RetrievalCandidate(chunk_id=item.chunk_id,document_id=item.document_id,content=item.content,
            metadata=item.metadata,keyword_score=score,keyword_rank=rank) for rank,(score,item) in enumerate(scored[:limit],1)]

_index:BM25KeywordSearch|None=None
def get_keyword_index()->BM25KeywordSearch:
    global _index
    if _index is None:_index=BM25KeywordSearch()
    return _index
