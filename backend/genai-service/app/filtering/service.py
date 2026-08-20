from app.filtering.schemas import RetrievalFilter,UserSearchFilters
from app.observability import get_observability

class MetadataFilterService:
    """Combines trusted identity scope with allow-listed optional filters."""
    def __init__(self,observability=None):self.observability=observability or get_observability()
    def build(self,*,owner_user_id:str,organization_id:str|None=None,user_filters:UserSearchFilters|None=None,
              forced_document_id:str|None=None)->RetrievalFilter:
        optional=user_filters or UserSearchFilters()
        with self.observability.span("security.filter.build",attributes={"security.owner_filter":True}) as span:
            result=RetrievalFilter(owner_user_id=owner_user_id,organization_id=organization_id,
                document_id=forced_document_id or optional.document_id,category=optional.category,tags=optional.tags,
                document_type=optional.document_type,created_from=optional.created_from,created_to=optional.created_to)
            span.set(**result.safe_attributes());return result
