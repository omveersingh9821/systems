from app.workflows.models import WorkflowDefinition

class WorkflowRepository:
    def __init__(self): self._items: dict[tuple[str, str], WorkflowDefinition] = {}
    async def save(self, workflow: WorkflowDefinition, owner_id: str): self._items[(owner_id, workflow.id)] = workflow; return workflow
    async def get(self, workflow_id: str, owner_id: str): return self._items.get((owner_id, workflow_id))

_repository = WorkflowRepository()
def get_workflow_repository(): return _repository
