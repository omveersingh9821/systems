"""Permission-aware APIs exposing real, safely summarized RAG executions."""
from fastapi import APIRouter,Depends,HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from app.api.deps import CurrentUser,EffectivePermissions,get_current_user,require_permission
from app.chunking.repository import ChunkRepository
from app.core.config import get_settings
from app.core.database import get_db
from app.pipeline_trace import PipelineTraceBuilder,bind_pipeline_trace,reset_pipeline_trace
from app.pipeline_trace.schemas import ExecutionStatus,ExecutionType,PipelineExecution,PipelineQueryRequest,TraceView
from app.rag.service import RAGService

router=APIRouter()

def _allowed_view(requested:TraceView,permissions:EffectivePermissions):
    if requested==TraceView.ADMIN_VIEW and not (permissions.isRootUser or "genai:pipeline:admin" in permissions.permissions):
        raise HTTPException(status_code=403,detail="Admin pipeline view is not permitted.")
    if requested==TraceView.DEBUG_VIEW and not (permissions.isRootUser or "genai:pipeline:debug" in permissions.permissions):
        raise HTTPException(status_code=403,detail="Debug pipeline view is not permitted.")
    return requested

def _state(value,success):
    if value in success:return ExecutionStatus.SUCCESS
    if value=="FAILED":return ExecutionStatus.FAILED
    if value in {"PROCESSING","EMBEDDING","STORING","UPLOADING"}:return ExecutionStatus.RUNNING
    return ExecutionStatus.PENDING

@router.get("/ingestion/{document_id}",response_model=PipelineExecution)
async def ingestion_trace(document_id:str,view_level:TraceView=TraceView.USER_VIEW,
    user:CurrentUser=Depends(get_current_user),permissions:EffectivePermissions=Depends(require_permission("genai:pipeline:view")),
    session:AsyncSession=Depends(get_db)):
    view=_allowed_view(view_level,permissions);repository=ChunkRepository(session)
    document=await repository.get_owned_document(document_id,user.userId)
    if document is None:raise HTTPException(status_code=404,detail="Document not found.")
    chunks,total,average=await repository.page(document_id,1,20)
    builder=PipelineTraceBuilder(ExecutionType.INGESTION,view,document_id=document_id)
    builder.add("DOCUMENT",status=ExecutionStatus.SUCCESS,output_summary={"filename":document.filename,"content_type":document.content_type,
        "file_size":document.file_size,"document_id":document.id,"created_at":document.created_at.isoformat()})
    extraction=_state(document.status,{"PROCESSED"})
    builder.add("TEXT_EXTRACTION",status=extraction,output_summary={"character_count":len(document.extracted_text or "")},
        debug_data={"content_preview":(document.extracted_text or "")[:500]},error=document.processing_error)
    builder.add("CHUNKING",status=ExecutionStatus.SUCCESS if total else extraction,output_summary={"total_chunks":total,
        "chunk_size":get_settings().chunk_size,"chunk_overlap":get_settings().chunk_overlap,"strategy":"fixed_size_token_window",
        "average_tokens":average,"chunks":[{"chunk_id":c.chunk_id,"chunk_index":c.chunk_index,"token_count":c.token_count,
        "start_offset":c.start_offset,"end_offset":c.end_offset,"page_number":(c.chunk_metadata or {}).get("page_number"),
        "preview":c.text[:160]} for c in chunks]})
    builder.add("EMBEDDING",status=_state(document.embedding_status,{"READY"}),output_summary={"model":document.embedding_model,
        "dimensions":document.embedding_dimensions,"chunk_count":total},error=document.embedding_error)
    builder.add("VECTOR_STORE",status=_state(document.vector_status,{"READY"}),output_summary={"provider":"pinecone",
        "collection":document.vector_index,"indexed_chunks":total,"point_ids":[c.chunk_id for c in chunks]},error=document.vector_error)
    failed=any(step.status==ExecutionStatus.FAILED for step in builder.execution.steps)
    running=any(step.status in {ExecutionStatus.RUNNING,ExecutionStatus.PENDING} for step in builder.execution.steps)
    if running and not failed:return builder.public()
    return builder.finish(failed=failed)

@router.post("/query",response_model=PipelineExecution)
async def query_trace(body:PipelineQueryRequest,user:CurrentUser=Depends(get_current_user),
    permissions:EffectivePermissions=Depends(require_permission("genai:pipeline:view"))):
    view=_allowed_view(body.view_level,permissions)
    builder=PipelineTraceBuilder(ExecutionType.QUERY,view,original_query=body.question,document_id=body.document_id)
    token=bind_pipeline_trace(builder)
    try:
        builder.add("QUESTION",output_summary={"question":body.question,"top_k":body.top_k,"document_id":body.document_id})
        result=await RAGService().query(body.question,top_k=body.top_k,document_id=body.document_id,owner_id=user.userId)
        builder.add("FINAL_ANSWER",output_summary={"answer":result.answer,"sources":[source.model_dump() for source in result.sources]})
        return builder.finish(result.answer)
    except Exception as exc:
        builder.add("PIPELINE_FAILURE",status=ExecutionStatus.FAILED,error=type(exc).__name__)
        return builder.finish(failed=True)
    finally:reset_pipeline_trace(token)
