/**
 * retrievalExtension.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Context preparation layer for resume analysis.
 * Uses direct sanitized document context for standard/short resumes, while
 * reserving an optional retrieval extension point for future MongoDB Atlas
 * Vector Search when document volume justifies chunked retrieval.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const DEFAULT_DIRECT_CONTEXT_CHAR_LIMIT = 18000;

const prepareResumeContext = async ({
  sanitizedText,
  maxDirectChars = DEFAULT_DIRECT_CONTEXT_CHAR_LIMIT,
  retriever = null,
  query = "",
} = {}) => {
  const clean = String(sanitizedText || "").trim();

  if (typeof retriever === "function" && clean.length > maxDirectChars) {
    try {
      const retrievedChunks = await retriever({ text: clean, query });
      if (Array.isArray(retrievedChunks) && retrievedChunks.length > 0) {
        return {
          mode: "retrieval",
          contextText: retrievedChunks.join("\n\n").slice(0, maxDirectChars),
          chunkCount: retrievedChunks.length,
        };
      }
    } catch {
      // Graceful fallback to direct sanitized context if retrieval fails
    }
  }

  return {
    mode: "direct",
    contextText: clean.slice(0, maxDirectChars),
    chunkCount: 1,
  };
};

module.exports = {
  DEFAULT_DIRECT_CONTEXT_CHAR_LIMIT,
  prepareResumeContext,
};
