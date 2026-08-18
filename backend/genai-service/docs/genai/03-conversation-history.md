# MongoDB conversation history

Chat history is persisted in the `genai_service.conversations` MongoDB
collection. Every operation filters by `owner_id` from the verified JWT; clients
cannot choose another owner.

## Document schema

```javascript
{
  _id: ObjectId,
  owner_id: "auth-user-id",
  title: "First user message, truncated to 80 characters",
  messages: [
    {
      role: "user" | "assistant",
      content: "message text",
      sources: [
        {
          document_id: "...",
          filename: "architecture.pdf",
          text: "retrieved chunk",
          score: 0.92,
          chunk_index: 3
        }
      ],
      model: "gpt-4o-mini" | null,
      created_at: ISODate
    }
  ],
  created_at: ISODate,
  updated_at: ISODate
}
```

The compound index `{ owner_id: 1, updated_at: -1 }` supports the conversation
sidebar query. The first chat exchange creates a conversation and returns its
`conversation_id`; later requests send that ID so the user and assistant pair is
appended atomically with `$push/$each`.

## API

- `POST /api/v1/rag/chat` accepts optional `conversation_id` and returns it.
- `GET /api/v1/conversations` lists the current user's conversations.
- `GET /api/v1/conversations/{id}` loads messages and source citations.
- `DELETE /api/v1/conversations/{id}` deletes an owned conversation.

MongoDB stores chat history and evidence metadata. S3 remains the source of
original uploaded files, Pinecone remains the derived vector index, and Redis
caches S3 document listings.
