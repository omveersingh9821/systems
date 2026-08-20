from app.query_transform.schemas import RewriteOutput
class QueryRewritingService:
    def __init__(self,llm):self.llm=llm
    async def rewrite(self,messages):return await self.llm.generate_structured(messages,RewriteOutput)
