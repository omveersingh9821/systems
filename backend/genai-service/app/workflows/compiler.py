from collections import defaultdict
from app.workflows.models import ExecutionPlan, ExecutionStage, ExecutionStep, WorkflowDefinition
from app.workflows.validator import validate_workflow

COMPILER_VERSION = "1.0.0"

class WorkflowCompilationError(ValueError):
    pass

class WorkflowCompiler:
    def compile(self, workflow: WorkflowDefinition) -> ExecutionPlan:
        validate_workflow(workflow)
        nodes = {node.id: node for node in workflow.nodes}
        dependencies = {node_id: set() for node_id in nodes}
        outputs = defaultdict(list)
        for edge in workflow.edges:
            dependencies[edge.target].add(edge.source); outputs[edge.source].append(edge.target)
        remaining = {node_id: set(values) for node_id, values in dependencies.items()}
        stages: list[ExecutionStage] = []; compiled: set[str] = set(); stage_number = 1
        while len(compiled) < len(nodes):
            ready = sorted(node_id for node_id, deps in remaining.items() if node_id not in compiled and deps.issubset(compiled))
            if not ready:
                raise WorkflowCompilationError("Unable to resolve workflow dependencies; possible cycle.")
            steps = []
            for node_id in ready:
                node = nodes[node_id]
                config = dict(node.configuration or node.data)
                steps.append(ExecutionStep(node_id=node.id, node_type=node.type,
                    dependencies=sorted(dependencies[node.id]), outputs=sorted(outputs[node.id]), config=config,
                    metadata={"branch_handles": [edge.source_handle for edge in workflow.edges if edge.source == node.id and edge.source_handle]}))
            stages.append(ExecutionStage(stage_number=stage_number, steps=steps, parallelizable=len(steps) > 1))
            compiled.update(ready); stage_number += 1
        trigger = next(node.id for node in workflow.nodes if node.type in {"manual_trigger", "chat_trigger", "trigger"})
        return ExecutionPlan(workflow_id=workflow.id, workflow_version=workflow.version,
            compiler_version=COMPILER_VERSION, entry_node_id=trigger, stages=stages,
            metadata={"node_count": len(nodes), "edge_count": len(workflow.edges), "stage_count": len(stages)})
