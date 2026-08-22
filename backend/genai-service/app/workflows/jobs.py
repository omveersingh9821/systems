import json
import redis.asyncio as redis
from app.core.config import get_settings
QUEUE='genai:workflow:jobs'
async def enqueue(job:dict):
    client=redis.from_url(get_settings().redis_url,decode_responses=True); await client.rpush(QUEUE,json.dumps(job)); await client.aclose()
async def consume():
    client=redis.from_url(get_settings().redis_url,decode_responses=True)
    while True:
        _,payload=await client.blpop(QUEUE,timeout=0)
        yield json.loads(payload)
