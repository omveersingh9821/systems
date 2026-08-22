from collections import defaultdict, deque
from app.workflows.models import WorkflowDefinition

SUPPORTED = {"manual_trigger", "chat_trigger", "agent", "llm", "rag", "prompt", "condition", "human_approval", "tool", "response"}

class WorkflowValidationError(ValueError):
    pass

def validate_workflow(workflow: WorkflowDefinition) -> None:
    ids = [node.id for node in workflow.nodes]
    if len(ids) != len(set(ids)):
        raise WorkflowValidationError("Workflow node IDs must be unique.")
    node_ids = set(ids)
    triggers = [node for node in workflow.nodes if node.type in {"manual_trigger", "chat_trigger", "trigger"}]
    if len(triggers) != 1:
        raise WorkflowValidationError("A workflow must contain exactly one trigger node.")
    for node in workflow.nodes:
        if node.type not in SUPPORTED:
            raise WorkflowValidationError(f"Unsupported node type: {node.type}")
    adjacency = defaultdict(list); indegree = {node_id: 0 for node_id in ids}
    for edge in workflow.edges:
        if edge.source not in node_ids or edge.target not in node_ids:
            raise WorkflowValidationError("Workflow edge references an unknown node.")
        adjacency[edge.source].append(edge.target); indegree[edge.target] += 1
    queue = deque(sorted([node_id for node_id, degree in indegree.items() if degree == 0]))
    visited = 0
    while queue:
        current = queue.popleft(); visited += 1
        for target in adjacency[current]:
            indegree[target] -= 1
            if indegree[target] == 0: queue.append(target)
    if visited != len(ids):
        raise WorkflowValidationError("Workflow contains a cycle.")
