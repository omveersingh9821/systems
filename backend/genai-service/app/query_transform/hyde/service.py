class HyDEService:
    """Produces ephemeral retrieval text; it has no persistence API by design."""
    def __init__(self,llm):self.llm=llm
    async def generate(self,messages,schema):return await self.llm.generate_structured(messages,schema)
