# 01 — Document Ingestion

> **Goal:** Understand how a file upload becomes searchable text in a production system.
> We'll build each piece, understand it, and connect it to the next.

---

## What are we building?

A system where users can:
1. **Upload** a file (`.txt`, `.md`, `.pdf`)
2. **Store** it with metadata (who uploaded it, when, how big)
3. **Access** only their own documents (ownership)
4. **Delete** their documents

This is the foundation layer. Embeddings, vector search, and RAG come later.

```
User uploads file
      ↓
FastAPI route receives it
      ↓
DocumentService parses + validates
      ↓
DocumentStore saves it
      ↓
User gets back { document_id, filename, ... }
```

---

## Core concepts explained simply

### 1. Pydantic schemas — "What shape is the data?"

Think of a Pydantic model like a form. It defines exactly what fields exist,
what type each field must be, and validates the data automatically.

```python
class DocumentResponse(BaseModel):
    document_id: str
    filename: str
    file_size: int   # in bytes
    created_at: datetime
    owner_id: str
```

If any field is missing or the wrong type, FastAPI returns a 422 error automatically.
You don't write validation code — Pydantic handles it.

**Why separate schemas for request vs response?**

- `DocumentRecord` — everything stored internally (including `extracted_text`)
- `DocumentResponse` — what the API returns (no `extracted_text` — it could be megabytes)
- `DocumentDetail` — returned by `GET /{id}` (includes `extracted_text` for display)

This is standard practice: never expose internal fields unless explicitly needed.

### 2. Abstract storage — "Swap the backend without changing routes"

```python
class DocumentStore(ABC):
    @abstractmethod
    async def save(self, record) -> None: ...
    async def get(self, document_id, owner_id) -> DocumentRecord | None: ...
    async def list_by_owner(self, owner_id) -> list[DocumentRecord]: ...
    async def delete(self, document_id, owner_id) -> bool: ...
```

Today: `InMemoryDocumentStore` (data lives in a Python dict — perfect for dev/tests).
Tomorrow: `S3DocumentStore` (data lives in AWS S3 — just implement the same methods).

The route handler doesn't care which one is used — it calls `store.save(record)` either way.

**Real-world analogy:** A power outlet. Your TV doesn't care if the power comes from
a coal plant or a solar panel — it just uses the outlet interface.

### 3. Ownership — "Users can only see their own documents"

`owner_id` is **always set from the JWT token**, never from the request body.

```python
# ✅ Correct — owner_id from JWT
record = await service.create(
    filename=file.filename,
    content=content,
    owner_id=user.userId,   # ← from Depends(get_current_user)
)

# ❌ Wrong — owner_id from request (user could claim to be someone else)
owner_id = request.body.get("owner_id")
```

Every `get`, `list`, and `delete` operation passes `owner_id` to the store,
which filters by it. A user who knows another user's `document_id` still gets
a 404 — not a 403 — so they can't even confirm the document exists.

### 4. Structured logging — "Make your logs searchable"

```python
log.info("document.create.done",
    document_id=record.document_id,
    filename=filename,
    file_size=len(content),
)
```

Output (JSON):
```json
{"event": "document.create.done", "document_id": "abc-123", "filename": "notes.txt", "file_size": 420}
```

Plain print statements are hard to search. Structured logs can be queried:
`document_id = "abc-123"` → see every log line for that specific document.

---

## Flow diagrams

### Upload Flow

```
POST /api/v1/documents/store
         |
         ↓
  [FastAPI] parse UploadFile
         |
         ↓
  [JWT dependency] verify token, extract user.userId
         |
         ↓
  [DocumentService.create()]
    - validate file extension
    - parse_file() → extract plain text
    - build DocumentRecord (owner_id = user.userId from JWT)
         |
         ↓
  [DocumentStore.save()]
    - InMemoryStore: store in dict
    - S3Store (future): upload to bucket
         |
         ↓
  return DocumentResponse (201 Created)
```

### Get / List / Delete Flow

```
GET /api/v1/documents/store
         |
         ↓
  [JWT dependency] extract user.userId
         |
         ↓
  [DocumentService.list_for_owner(owner_id)]
         |
         ↓
  [DocumentStore.list_by_owner(owner_id)]
    - filters: only documents where owner_id matches
    - returns: newest first
         |
         ↓
  return DocumentListResponse
```

```
DELETE /api/v1/documents/store/{id}
         |
         ↓
  [JWT dependency] extract user.userId
         |
         ↓
  [DocumentService.delete(document_id, owner_id)]
         |
         ↓
  [DocumentStore.delete(document_id, owner_id)]
    - checks: document exists AND owner_id matches
    - if mismatch: returns False → 404
    - if match: deletes → returns True → 204
```

---

## API Reference

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/v1/documents/store` | JWT | Upload a document |
| `GET` | `/api/v1/documents/store` | JWT | List my documents |
| `GET` | `/api/v1/documents/store/{id}` | JWT | Get one document (with text) |
| `DELETE` | `/api/v1/documents/store/{id}` | JWT | Delete my document |

### POST /documents/store

Request: `multipart/form-data` with a `file` field.

Response `201 Created`:
```json
{
  "document_id": "550e8400-...",
  "filename": "notes.txt",
  "content_type": "text/plain",
  "file_size": 1024,
  "created_at": "2026-01-01T12:00:00Z",
  "owner_id": "user-abc123"
}
```

### GET /documents/store

Response `200 OK`:
```json
{
  "documents": [ ...DocumentResponse... ],
  "total": 3
}
```

### GET /documents/store/{document_id}

Response `200 OK`:
```json
{
  "document_id": "550e8400-...",
  "filename": "notes.txt",
  "content_type": "text/plain",
  "file_size": 1024,
  "created_at": "2026-01-01T12:00:00Z",
  "owner_id": "user-abc123",
  "extracted_text": "Hello world..."
}
```

Returns `404` if not found or belongs to another user.

### DELETE /documents/store/{document_id}

Response: `204 No Content`
Returns `404` if not found or belongs to another user.

---

## Exercises

### Exercise 1 — Add a new storage backend

Implement `FileSystemDocumentStore` that saves each document as a JSON file on disk:

```python
class FileSystemDocumentStore(DocumentStore):
    def __init__(self, base_dir: str = "./document_data"):
        self._base = Path(base_dir)
        self._base.mkdir(exist_ok=True)

    async def save(self, record: DocumentRecord) -> None:
        path = self._base / f"{record.document_id}.json"
        path.write_text(record.model_dump_json())
```

Change `get_document_store()` to return `FileSystemDocumentStore()`.
All tests should still pass — no route code changes needed.

### Exercise 2 — Add pagination to list

Modify `GET /documents/store` to accept `?page=1&page_size=10` query params.
Update `DocumentListResponse` to include `page` and `page_size`.

### Exercise 3 — Add search by filename

Add `GET /documents/store?search=notes` that filters documents by filename substring.
Add the `search` method to `DocumentStore` and implement it in `InMemoryDocumentStore`.

---

## What comes next?

- `02-chunking-and-embeddings.md` — Split documents into chunks and convert to vectors
- `03-vector-search.md` — Store vectors in Pinecone and retrieve by semantic similarity
- `04-rag-pipeline.md` — Connect document store + embeddings + LLM for Q&A
# AWS S3 storage

The original upload is stored in AWS S3 before parsing and vector ingestion.
Configure the service with `AWS_REGION` and `S3_BUCKET_NAME`; credentials are
resolved through the standard AWS chain, so an IAM role is preferred in hosted
environments. The service creates the bucket on startup when it does not exist.

Objects use this private key layout:

```text
users/{userId}/documents/{documentId}/{filename}
```

Document table reads use a Redis cache-aside layer. The API first checks
`genai:s3-documents:{userId}`; on a miss it lists the user's S3 prefix and caches
the result for `S3_CACHE_TTL_SECONDS` (60 seconds by default). Successful uploads
and deletes invalidate the user's key. Redis outages degrade to direct S3 reads,
so cache availability never blocks document storage. Only listing metadata is
cached—original file bytes remain private in S3.

The runtime identity needs `s3:HeadBucket`, `s3:CreateBucket`, `s3:PutObject`,
`s3:ListBucket`, `s3:DeleteObject`, and `s3:DeleteObjects`. If infrastructure
creates the bucket separately, omit `s3:CreateBucket` after provisioning.
