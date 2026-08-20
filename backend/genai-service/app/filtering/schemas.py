from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, model_validator

class UserSearchFilters(BaseModel):
    model_config = ConfigDict(extra="forbid")
    document_id: str | None = None
    category: list[str] = Field(default_factory=list,max_length=20)
    tags: list[str] = Field(default_factory=list,max_length=20)
    document_type: list[str] = Field(default_factory=list,max_length=20)
    created_from: datetime | None = None
    created_to: datetime | None = None

    @model_validator(mode="after")
    def validate_range(self):
        if self.created_from and self.created_to and self.created_from > self.created_to:
            raise ValueError("created_from must not be after created_to")
        return self

class RetrievalFilter(BaseModel):
    owner_user_id: str
    organization_id: str | None = None
    document_id: str | None = None
    category: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    document_type: list[str] = Field(default_factory=list)
    created_from: datetime | None = None
    created_to: datetime | None = None

    def safe_attributes(self):
        return {"security.owner_filter":True,"security.organization_filter":bool(self.organization_id),
            "filter.document":bool(self.document_id),"filter.category_count":len(self.category),
            "filter.tag_count":len(self.tags),"filter.document_type_count":len(self.document_type),
            "filter.date_range":bool(self.created_from or self.created_to)}
