# MongoDB Atlas Vector Search Setup (Optional — Phase 5)

**Basic resume-based interview preparation does NOT require vector search or embeddings.**  
When `RESUME_VECTOR_RETRIEVAL_ENABLED=false` (the default), ASAP AI Interviewer uses direct sanitized document context via `prepareResumeContext` (`backend/services/resume/retrievalExtension.js`).

Enable optional vector retrieval only when processing long resumes or when you have configured a MongoDB Atlas Vector Search index on the `resume_chunks` collection.

---

## 1. Environment Variables (`backend/.env`)

```env
RESUME_VECTOR_RETRIEVAL_ENABLED=true
RESUME_DIRECT_CONTEXT_MAX_CHARS=15000
RESUME_CHUNK_SIZE=1000
RESUME_CHUNK_OVERLAP=150
GEMINI_EMBEDDING_MODEL=text-embedding-004
ATLAS_VECTOR_INDEX_NAME=resume_chunks_vector_index
```

---

## 2. MongoDB Atlas Vector Search Index Definition

In MongoDB Atlas -> **Atlas Search & Vector Search** -> **Create Vector Search Index** (JSON Editor):

- **Database:** `<your_database_name>`
- **Collection:** `resume_chunks`
- **Index Name:** `resume_chunks_vector_index`

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "user"
    },
    {
      "type": "filter",
      "path": "resume"
    }
  ]
}
```

> [!NOTE]
> `text-embedding-004` produces `768`-dimensional vectors. If you configure `gemini-embedding-001` with a different dimension size, update `numDimensions` to match.

---

## 3. Security & Lifecycle Guarantees

- **Strict User Isolation:** Every `$vectorSearch` query enforces `preFilter: { user, resume }`, preventing any cross-user document retrieval.
- **Automatic Direct-Context Fallback:** If `RESUME_VECTOR_RETRIEVAL_ENABLED=false`, embeddings fail, or `$vectorSearch` is unavailable (e.g., local MongoDB without Atlas Search), retrieval gracefully falls back to sanitized direct context without breaking session creation.
- **Deletion Hygiene:** Deleting a resume via `DELETE /api/resumes/:id` immediately deletes all corresponding documents in `resume_chunks`.
