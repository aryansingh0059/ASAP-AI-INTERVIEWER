const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    mode: {
        type: String,
        enum: ["domain", "resume"],
        default: "domain",
        index: true,
    },
    resume: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Resume",
        default: null,
        index: true,
    },
    resumeSnapshot: {
        fileName: { type: String, default: "" },
        experienceLevel: { type: String, default: "" },
        candidateSummary: { type: String, default: "" },
        resumeDeleted: { type: Boolean, default: false },
    },
    role: { type: String, required: true },
    experience : { type: String, required: true },
    topicsToFocus: { type: String, required: true },
    description: String,
    interviewConfig: {
        difficulty: {
            type: String,
            enum: ["Beginner", "Intermediate", "Advanced", ""],
            default: "",
        },
        interviewType: {
            type: String,
            enum: ["Technical", "HR", "Behavioral", "Project-Based", "Mixed", ""],
            default: "",
        },
        preferredDurationMinutes: { type: Number, default: null },
        questionCount: { type: Number, default: null },
        focusAreas: { type: String, default: "" },
        language: { type: String, default: "English" },
        hasJobDescription: { type: Boolean, default: false },
        jobDescription: { type: String, default: "", select: false },
    },
    generationStatus: {
        type: String,
        enum: ["completed", "queued", "processing", "failed"],
        default: "completed",
        index: true,
    },
    generationStage: { type: String, default: "completed" },
    generationProgress: { type: Number, default: 100, min: 0, max: 100 },
    generationJobId: { type: String, default: null },
    attemptsMade: { type: Number, default: 0 },
    generationError: {
        code: { type: String, default: null },
        message: { type: String, default: null },
    },
    queuedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    lastHeartbeatAt: { type: Date, default: null },
    idempotencyKey: { type: String, default: undefined },
    retrievalMode: {
        type: String,
        enum: ["direct", "retrieval", "none"],
        default: "none",
    },
    retrievalChunkCount: { type: Number, default: 0 },
    questions: [{ type: mongoose.Schema.Types.ObjectId, ref: "Question" }],
}, { timestamps: true });

sessionSchema.index({ user: 1, mode: 1, createdAt: -1 });
sessionSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

module.exports = mongoose.model("Session", sessionSchema);