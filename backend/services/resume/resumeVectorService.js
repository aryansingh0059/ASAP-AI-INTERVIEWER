/**
 * resumeVectorService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Optional LangChain retrieval module for large resume documents:
 *  - Text chunking via `@langchain/textsplitters` (RecursiveCharacterTextSplitter)
 *  - Embeddings via `@langchain/google-genai` (GoogleGenerativeAIEmbeddings)
 *  - User-scoped MongoDB Atlas `$vectorSearch` aggregation via Mongoose's native MongoDB driver collection
 *
 * Disabled by default (`RESUME_VECTOR_RETRIEVAL_ENABLED=false`) so ordinary short
 * resumes work cleanly with direct sanitized context and zero vector infrastructure.
 * Every retrieval failure automatically falls back to direct context.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const mongoose = require("mongoose");
const { RecursiveCharacterTextSplitter } = require("@langchain/textsplitters");
const { GoogleGenerativeAIEmbeddings } = require("@langchain/google-genai");
const ResumeChunk = require("../../models/ResumeChunk");

const DEFAULT_EMBEDDING_MODEL = "text-embedding-004";
const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 150;
const DEFAULT_ATLAS_INDEX_NAME = "resume_chunks_vector_index";

const parsePositiveInt = (value, fallback, min = 1) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= min ? Math.floor(num) : fallback;
};

const isVectorRetrievalEnabled = (env = process.env) =>
  String(env.RESUME_VECTOR_RETRIEVAL_ENABLED || "false").toLowerCase() === "true";

const getDirectContextMaxChars = (env = process.env) =>
  parsePositiveInt(env.RESUME_DIRECT_CONTEXT_MAX_CHARS, 15000, 1000);

const toMongoFilterValue = (id) => {
  if (!id) return id;
  const str = String(id);
  if (mongoose.Types.ObjectId.isValid(str)) {
    return new mongoose.Types.ObjectId(str);
  }
  return str;
};

const createDefaultSplitter = (env = process.env) =>
  new RecursiveCharacterTextSplitter({
    chunkSize: parsePositiveInt(env.RESUME_CHUNK_SIZE, DEFAULT_CHUNK_SIZE, 200),
    chunkOverlap: parsePositiveInt(env.RESUME_CHUNK_OVERLAP, DEFAULT_CHUNK_OVERLAP, 0),
  });

const createDefaultEmbeddings = (env = process.env) => {
  const apiKey = String(env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;

  return new GoogleGenerativeAIEmbeddings({
    apiKey,
    model: String(env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL).trim(),
  });
};

/**
 * Ensures vector coordinates serialize as BSON doubles (`float`) for Atlas `$vectorSearch`.
 */
const fixArrayPrecision = (array = []) =>
  array.map((value) => (Number.isInteger(value) ? value + 1e-15 : value));

const createDefaultVectorStore = ({ collection, embeddings, env = process.env }) => {
  const indexName = String(env.ATLAS_VECTOR_INDEX_NAME || DEFAULT_ATLAS_INDEX_NAME).trim();
  const textKey = "text";
  const embeddingKey = "embedding";

  return {
    async similaritySearch(query, k = 4, filter = undefined) {
      const limit = Number.isFinite(Number(k)) && Number(k) > 0 ? Math.floor(Number(k)) : 4;
      const queryEmbedding = await embeddings.embedQuery(String(query || ""));
      if (!Array.isArray(queryEmbedding) || queryEmbedding.length === 0) {
        return [];
      }

      const preFilter =
        filter?.preFilter || filter?.postFilterPipeline || filter?.includeEmbeddings
          ? filter.preFilter
          : filter;
      const postFilterPipeline = Array.isArray(filter?.postFilterPipeline)
        ? filter.postFilterPipeline
        : [];
      const removeEmbeddingsPipeline = !filter?.includeEmbeddings
        ? [{ $project: { [embeddingKey]: 0 } }]
        : [];

      const pipeline = [
        {
          $vectorSearch: {
            queryVector: fixArrayPrecision(queryEmbedding),
            index: indexName,
            path: embeddingKey,
            limit,
            numCandidates: 10 * limit,
            ...(preFilter ? { filter: preFilter } : {}),
          },
        },
        { $set: { score: { $meta: "vectorSearchScore" } } },
        ...removeEmbeddingsPipeline,
        ...postFilterPipeline,
      ];

      const results = await collection.aggregate(pipeline).toArray();
      return results.map((result) => {
        const { score, [textKey]: pageContent, ...metadata } = result;
        return {
          pageContent,
          metadata: {
            ...metadata,
            score,
          },
        };
      });
    },
  };
};

const createResumeVectorService = ({
  ResumeChunkModel = ResumeChunk,
  splitterFactory = createDefaultSplitter,
  embeddingsFactory = createDefaultEmbeddings,
  vectorStoreFactory = createDefaultVectorStore,
  env = process.env,
  logger = console,
} = {}) => {
  const chunkResumeText = async ({ sanitizedText }) => {
    const clean = String(sanitizedText || "").trim();
    if (!clean) return [];
    const splitter = splitterFactory(env);
    const docs = await splitter.createDocuments([clean]);
    return docs.map((doc) => doc.pageContent).filter(Boolean);
  };

  /**
   * Optionally chunks & embeds sanitized resume text into `resume_chunks`
   * tagged with `user` and `resume` ownership fields.
   * Never throws fatal errors into the main resume pipeline when optional.
   */
  const indexResumeChunks = async ({ userId, resumeId, sanitizedText }) => {
    if (!isVectorRetrievalEnabled(env)) {
      return { indexed: false, chunkCount: 0, reason: "vector_retrieval_disabled" };
    }

    const clean = String(sanitizedText || "").trim();
    if (!clean) {
      return { indexed: false, chunkCount: 0, reason: "empty_text" };
    }

    if (ResumeChunkModel === ResumeChunk && mongoose.connection.readyState !== 1) {
      return { indexed: false, chunkCount: 0, reason: "db_disconnected" };
    }

    const embeddings = embeddingsFactory(env);
    if (!embeddings) {
      return { indexed: false, chunkCount: 0, reason: "missing_embedding_credentials" };
    }

    try {
      const chunks = await chunkResumeText({ sanitizedText: clean });
      if (chunks.length === 0) {
        return { indexed: false, chunkCount: 0, reason: "no_chunks" };
      }

      const vectors = await embeddings.embedDocuments(chunks);
      const modelName = String(env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL).trim();

      await ResumeChunkModel.deleteMany({ user: userId, resume: resumeId });

      const records = chunks.map((text, idx) => ({
        user: userId,
        resume: resumeId,
        chunkIndex: idx,
        section: "general",
        text,
        embedding: Array.isArray(vectors?.[idx]) ? vectors[idx] : undefined,
        embeddingModel: modelName,
      }));

      await ResumeChunkModel.insertMany(records);

      return { indexed: true, chunkCount: records.length, reason: "indexed" };
    } catch (err) {
      logger.warn(
        JSON.stringify({
          component: "resume-vector-service",
          event: "index_fallback",
          message: err?.message || "Vector indexing skipped",
        })
      );
      return { indexed: false, chunkCount: 0, reason: "indexing_error" };
    }
  };

  /**
   * Removes all stored chunks and embeddings belonging to a deleted resume.
   */
  const deleteResumeEmbeddings = async ({ userId, resumeId }) => {
    if (!resumeId) return { deletedCount: 0 };
    if (ResumeChunkModel === ResumeChunk && mongoose.connection.readyState !== 1) {
      return { deletedCount: 0, skipped: "db_disconnected" };
    }
    const filter = userId ? { user: userId, resume: resumeId } : { resume: resumeId };
    const res = await ResumeChunkModel.deleteMany(filter);
    return { deletedCount: res?.deletedCount || 0 };
  };

  /**
   * Executes user-scoped Atlas Vector Search strictly constrained by `{ user, resume }`.
   * Returns null on disabled/empty/error so callers seamlessly fall back to direct context.
   */
  const retrieveUserScopedChunks = async ({
    userId,
    resumeId,
    query,
    topK = 8,
  }) => {
    if (!isVectorRetrievalEnabled(env) || !userId || !resumeId) {
      return null;
    }

    if (ResumeChunkModel === ResumeChunk && mongoose.connection.readyState !== 1) {
      return { indexed: false, chunkCount: 0, reason: "db_disconnected" };
    }

    const embeddings = embeddingsFactory(env);
    if (!embeddings) {
      return null;
    }

    try {
      const collection = ResumeChunkModel.collection;
      const vectorStore = vectorStoreFactory({ collection, embeddings, env });

      const preFilter = {
        user: toMongoFilterValue(userId),
        resume: toMongoFilterValue(resumeId),
      };

      const docs = await vectorStore.similaritySearch(String(query || ""), topK, {
        preFilter,
      });

      if (!Array.isArray(docs) || docs.length === 0) {
        return null;
      }

      // Defense-in-depth cross-user verification when metadata is returned
      const userScopedTexts = docs
        .filter((doc) => {
          const metaUser = doc?.metadata?.user;
          const metaResume = doc?.metadata?.resume;
          if (metaUser && String(metaUser) !== String(userId)) return false;
          if (metaResume && String(metaResume) !== String(resumeId)) return false;
          return true;
        })
        .map((doc) => String(doc?.pageContent || "").trim())
        .filter(Boolean);

      return userScopedTexts.length > 0 ? userScopedTexts : null;
    } catch (err) {
      logger.warn(
        JSON.stringify({
          component: "resume-vector-service",
          event: "vector_search_fallback_direct",
          message: err?.message || "Atlas vector search unavailable",
        })
      );
      return null;
    }
  };

  const createUserScopedRetriever = ({ userId, resumeId, topK = 8 }) => {
    if (!isVectorRetrievalEnabled(env)) {
      return null;
    }
    return async ({ query }) =>
      retrieveUserScopedChunks({ userId, resumeId, query, topK });
  };

  return {
    isVectorRetrievalEnabled: () => isVectorRetrievalEnabled(env),
    getDirectContextMaxChars: () => getDirectContextMaxChars(env),
    chunkResumeText,
    indexResumeChunks,
    deleteResumeEmbeddings,
    retrieveUserScopedChunks,
    createUserScopedRetriever,
  };
};

let defaultInstance = null;
const getResumeVectorService = () => {
  if (!defaultInstance) {
    defaultInstance = createResumeVectorService();
  }
  return defaultInstance;
};

module.exports = {
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_ATLAS_INDEX_NAME,
  isVectorRetrievalEnabled,
  getDirectContextMaxChars,
  createResumeVectorService,
  getResumeVectorService,
};
