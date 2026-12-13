const mongoose = require("mongoose");

/**
 * Stores chunked, sanitized resume segments and optional vector embeddings
 * partitioned strictly by `user` and `resume`.
 * Only populated when RESUME_VECTOR_RETRIEVAL_ENABLED=true.
 */
const resumeChunkSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    resume: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resume",
      required: true,
      index: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    section: {
      type: String,
      trim: true,
      default: "general",
    },
    text: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      default: undefined,
    },
    embeddingModel: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
    collection: "resume_chunks",
  }
);

resumeChunkSchema.index({ user: 1, resume: 1, chunkIndex: 1 }, { unique: true });

module.exports = mongoose.model("ResumeChunk", resumeChunkSchema);
