const test = require("node:test");
const assert = require("node:assert/strict");

const { createResumeVectorService } = require("../services/resume/resumeVectorService");
const { prepareResumeContext } = require("../services/resume/retrievalExtension");
const { createResumeProcessingService } = require("../services/resume/resumeProcessingService");

const USER_A = "65f1a2b3c4d5e6f7a8b9c001";
const USER_B = "65f1a2b3c4d5e6f7a8b9c002";
const RESUME_1 = "65f1a2b3c4d5e6f7a8b9c010";

const createInMemoryChunkModel = () => {
  const rows = [];
  return {
    rows,
    collection: { collectionName: "resume_chunks" },
    async deleteMany(filter) {
      let deletedCount = 0;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        const matchUser = !filter.user || String(rows[i].user) === String(filter.user);
        const matchResume = !filter.resume || String(rows[i].resume) === String(filter.resume);
        if (matchUser && matchResume) {
          rows.splice(i, 1);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    },
    async insertMany(docs) {
      rows.push(...docs);
      return docs;
    },
  };
};

test("resumeVectorService skips indexing by default when RESUME_VECTOR_RETRIEVAL_ENABLED=false", async () => {
  const ChunkModel = createInMemoryChunkModel();
  const vecSvc = createResumeVectorService({
    ResumeChunkModel: ChunkModel,
    env: { RESUME_VECTOR_RETRIEVAL_ENABLED: "false", GEMINI_API_KEY: "test-key" },
  });

  const idxRes = await vecSvc.indexResumeChunks({
    userId: USER_A,
    resumeId: RESUME_1,
    sanitizedText: "Built scalable Node.js services.",
  });
  assert.equal(idxRes.indexed, false);
  assert.equal(idxRes.reason, "vector_retrieval_disabled");
  assert.equal(ChunkModel.rows.length, 0);

  const retRes = await vecSvc.retrieveUserScopedChunks({
    userId: USER_A,
    resumeId: RESUME_1,
    query: "Node.js",
  });
  assert.equal(retRes, null);
});

test("resumeVectorService chunks, embeds, enforces user-scoped preFilter, and deletes on cleanup", async () => {
  const ChunkModel = createInMemoryChunkModel();
  let capturedSearchOpts = null;

  const vecSvc = createResumeVectorService({
    ResumeChunkModel: ChunkModel,
    env: {
      RESUME_VECTOR_RETRIEVAL_ENABLED: "true",
      GEMINI_API_KEY: "fake-key",
      RESUME_CHUNK_SIZE: "250",
      RESUME_CHUNK_OVERLAP: "30",
    },
    embeddingsFactory: () => ({
      async embedDocuments(chunks) {
        return chunks.map(() => [0.1, 0.2, 0.3]);
      },
    }),
    vectorStoreFactory: () => ({
      async similaritySearch(_query, _k, opts) {
        capturedSearchOpts = opts;
        return [
          {
            pageContent: "User A Project: Built Distributed Task Queue in Node.js",
            metadata: { user: USER_A, resume: RESUME_1 },
          },
          {
            // Simulated cross-user leak attempt must be filtered out in defense-in-depth
            pageContent: "User B secret resume text",
            metadata: { user: USER_B, resume: "65f1a2b3c4d5e6f7a8b9c099" },
          },
        ];
      },
    }),
  });

  const longResume = "Experience in Node.js, Express, MongoDB, Redis, and Docker. ".repeat(15);
  const idx = await vecSvc.indexResumeChunks({
    userId: USER_A,
    resumeId: RESUME_1,
    sanitizedText: longResume,
  });

  assert.equal(idx.indexed, true);
  assert.ok(idx.chunkCount >= 2);
  assert.equal(ChunkModel.rows.length, idx.chunkCount);
  assert.equal(String(ChunkModel.rows[0].user), USER_A);

  const retrieved = await vecSvc.retrieveUserScopedChunks({
    userId: USER_A,
    resumeId: RESUME_1,
    query: "Node.js queue",
    topK: 4,
  });

  assert.equal(String(capturedSearchOpts.preFilter.user), USER_A);
  assert.equal(String(capturedSearchOpts.preFilter.resume), RESUME_1);
  assert.deepEqual(retrieved, ["User A Project: Built Distributed Task Queue in Node.js"]);

  const ctx = await prepareResumeContext({
    sanitizedText: longResume,
    maxDirectChars: 100,
    retriever: vecSvc.createUserScopedRetriever({ userId: USER_A, resumeId: RESUME_1 }),
    query: "Node.js queue",
  });
  assert.equal(ctx.mode, "retrieval");
  assert.equal(ctx.chunkCount, 1);

  const delRes = await vecSvc.deleteResumeEmbeddings({
    userId: USER_A,
    resumeId: RESUME_1,
  });
  assert.equal(delRes.deletedCount, idx.chunkCount);
  assert.equal(ChunkModel.rows.length, 0);
});

test("prepareResumeContext and deleteUserResume fall back safely and remove embeddings + link flags", async () => {
  const vecSvc = createResumeVectorService({
    ResumeChunkModel: createInMemoryChunkModel(),
    env: { RESUME_VECTOR_RETRIEVAL_ENABLED: "true", GEMINI_API_KEY: "fake-key" },
    embeddingsFactory: () => ({ async embedDocuments() { return []; } }),
    vectorStoreFactory: () => ({
      async similaritySearch() {
        throw new Error("$vectorSearch not supported on standalone MongoDB");
      },
    }),
    logger: { warn() {} },
  });

  const ctx = await prepareResumeContext({
    sanitizedText: "Long sanitized resume context ".repeat(20),
    maxDirectChars: 100,
    retriever: vecSvc.createUserScopedRetriever({ userId: USER_A, resumeId: RESUME_1 }),
    query: "Node.js",
  });
  assert.equal(ctx.mode, "direct");
  assert.equal(ctx.chunkCount, 1);

  let deletedEmbeddingsCall = null;
  let updatedSessionsArgs = null;
  let deletedResumeDoc = false;

  const fakeResumeModel = {
    findById() {
      return {
        select() {
          return Promise.resolve({
            _id: RESUME_1,
            user: USER_A,
            fileMetadata: {},
            async deleteOne() {
              deletedResumeDoc = true;
            },
          });
        },
      };
    },
  };
  const fakeSessionModel = {
    async updateMany(filter, update) {
      updatedSessionsArgs = { filter, update };
    },
  };

  const processingSvc = createResumeProcessingService({
    ResumeModel: fakeResumeModel,
    SessionModel: fakeSessionModel,
    vectorService: {
      async deleteResumeEmbeddings(args) {
        deletedEmbeddingsCall = args;
      },
    },
  });

  const out = await processingSvc.deleteUserResume({ userId: USER_A, resumeId: RESUME_1 });
  assert.equal(out.deleted, true);
  assert.equal(deletedResumeDoc, true);
  assert.equal(String(deletedEmbeddingsCall.resumeId), RESUME_1);
  assert.equal(updatedSessionsArgs.update.$set["resumeSnapshot.resumeDeleted"], true);
});

test("native Atlas $vectorSearch aggregation preserves query precision, index options, and preFilter without @langchain/mongodb", async () => {
  let capturedPipeline = null;
  const ChunkModel = {
    collection: {
      collectionName: "resume_chunks",
      aggregate(pipeline) {
        capturedPipeline = pipeline;
        return {
          async toArray() {
            return [
              {
                _id: "c1",
                text: "Engineered BullMQ background workers and Redis locks.",
                user: USER_A,
                resume: RESUME_1,
                score: 0.94,
              },
              {
                _id: "c2",
                text: "Other user text",
                user: USER_B,
                resume: RESUME_1,
                score: 0.99,
              },
            ];
          },
        };
      },
    },
  };

  const vecSvc = createResumeVectorService({
    ResumeChunkModel: ChunkModel,
    env: {
      RESUME_VECTOR_RETRIEVAL_ENABLED: "true",
      GEMINI_API_KEY: "fake-key",
      ATLAS_VECTOR_INDEX_NAME: "custom_resume_idx",
    },
    embeddingsFactory: () => ({
      async embedQuery() {
        return [1, 0.25, -2];
      },
    }),
  });

  const retrieved = await vecSvc.retrieveUserScopedChunks({
    userId: USER_A,
    resumeId: RESUME_1,
    query: "BullMQ Redis",
    topK: 3,
  });

  assert.equal(Array.isArray(capturedPipeline), true);
  const searchStage = capturedPipeline[0].$vectorSearch;
  assert.equal(searchStage.index, "custom_resume_idx");
  assert.equal(searchStage.path, "embedding");
  assert.equal(searchStage.limit, 3);
  assert.equal(searchStage.numCandidates, 30);
  assert.equal(searchStage.queryVector[0], 1 + 1e-15);
  assert.equal(searchStage.queryVector[1], 0.25);
  assert.equal(searchStage.queryVector[2], -2 + 1e-15);
  assert.equal(String(searchStage.filter.user), USER_A);
  assert.equal(String(searchStage.filter.resume), RESUME_1);
  assert.deepEqual(capturedPipeline[1], { $set: { score: { $meta: "vectorSearchScore" } } });
  assert.deepEqual(capturedPipeline[2], { $project: { embedding: 0 } });
  assert.deepEqual(retrieved, ["Engineered BullMQ background workers and Redis locks."]);
});
