import asyncio
from app.workflows.jobs import consume
from app.workflows.repository import get_workflow_repository
from app.workflows.executor import WorkflowExecutor
async def run_worker():
    async for job in consume():
        workflow=await get_workflow_repository().get(job['workflow_id'],job['owner_id'])
        if workflow: await WorkflowExecutor().execute(workflow,owner_id=job['owner_id'],input_data=job.get('input',{}),execution_id=job.get('execution_id'))
if __name__=='__main__': asyncio.run(run_worker())
