import pytest
from app.workflows.compiler import WorkflowCompiler, WorkflowCompilationError
from app.workflows.models import WorkflowDefinition, WorkflowNode, WorkflowEdge
from app.workflows.validator import WorkflowValidationError

def workflow(nodes, edges): return WorkflowDefinition(id="w1", name="test", nodes=nodes, edges=edges)
def test_linear_plan_is_deterministic_and_ignores_positions():
    nodes=[WorkflowNode(id="b",type="response",position={"x":900,"y":0}),WorkflowNode(id="a",type="manual_trigger",position={"x":0,"y":0})]
    edges=[WorkflowEdge(id="e",source="a",target="b")]
    plan=WorkflowCompiler().compile(workflow(nodes,edges)); assert [[s.node_id for s in stage.steps] for stage in plan.stages]==[["a"],["b"]]
def test_independent_nodes_share_parallelizable_stage():
    nodes=[WorkflowNode(id="t",type="manual_trigger"),WorkflowNode(id="a",type="agent"),WorkflowNode(id="b",type="agent")]
    edges=[WorkflowEdge(id="1",source="t",target="a"),WorkflowEdge(id="2",source="t",target="b")]
    plan=WorkflowCompiler().compile(workflow(nodes,edges)); assert plan.stages[1].parallelizable is True
def test_cycle_is_rejected():
    nodes=[WorkflowNode(id="a",type="manual_trigger"),WorkflowNode(id="b",type="agent")]
    with pytest.raises(WorkflowValidationError): WorkflowCompiler().compile(workflow(nodes,[WorkflowEdge(id="1",source="a",target="b"),WorkflowEdge(id="2",source="b",target="a")]))
