const mongoose = require("mongoose");

const turnEvaluationSchema = new mongoose.Schema(
  {
    technicalAccuracy: { type: Number, min: 0, max: 100, default: 0 },
    conceptualUnderstanding: { type: Number, min: 0, max: 100, default: 0 },
    relevance: { type: Number, min: 0, max: 100, default: 0 },
    completeness: { type: Number, min: 0, max: 100, default: 0 },
    problemSolving: { type: Number, min: 0, max: 100, default: 0 },
    communicationClarity: { type: Number, min: 0, max: 100, default: 0 },
    overallTurnScore: { type: Number, min: 0, max: 100, default: 0 },
    evidenceBasedFeedback: { type: String, default: "" },
    strengths: { type: [String], default: [] },
    gaps: { type: [String], default: [] },
    suggestedFollowUpAction: {
      type: String,
      enum: ["follow_up", "next_topic", "complete", ""],
      default: "",
    },
  },
  { _id: false }
);

const interviewQuestionSnapshotSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    index: { type: Number, required: true, min: 1 },
    text: { type: String, required: true },
    topic: { type: String, default: "General" },
    category: { type: String, default: "Technical" },
    difficulty: { type: String, default: "Intermediate" },
    isFollowUp: { type: Boolean, default: false },
    followUpDepth: { type: Number, default: 0, min: 0 },
    resumeSection: { type: String, default: "" },
    evidence: { type: String, default: "" },
    isResumeGrounded: { type: Boolean, default: false },
    askedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const interviewTurnSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    index: { type: Number, required: true, min: 1 },
    questionText: { type: String, required: true },
    topic: { type: String, default: "General" },
    category: { type: String, default: "Technical" },
    difficulty: { type: String, default: "Intermediate" },
    isFollowUp: { type: Boolean, default: false },
    followUpDepth: { type: Number, default: 0 },
    resumeSection: { type: String, default: "" },
    evidence: { type: String, default: "" },
    isResumeGrounded: { type: Boolean, default: false },
    answerText: { type: String, default: "" },
    skipped: { type: Boolean, default: false },
    askedAt: { type: Date, default: null },
    submittedAt: { type: Date, default: null },
    idempotencyKey: { type: String, default: "" },
    evaluation: { type: turnEvaluationSchema, default: null },
  },
  { _id: false }
);

const finalSummarySchema = new mongoose.Schema(
  {
    overallScore: { type: Number, min: 0, max: 100, default: 0 },
    rubricAverages: {
      technicalAccuracy: { type: Number, min: 0, max: 100, default: 0 },
      conceptualUnderstanding: { type: Number, min: 0, max: 100, default: 0 },
      relevance: { type: Number, min: 0, max: 100, default: 0 },
      completeness: { type: Number, min: 0, max: 100, default: 0 },
      problemSolving: { type: Number, min: 0, max: 100, default: 0 },
      communicationClarity: { type: Number, min: 0, max: 100, default: 0 },
    },
    strengths: { type: [String], default: [] },
    improvements: { type: [String], default: [] },
    summary: { type: String, default: "" },
    answeredCount: { type: Number, default: 0 },
    skippedCount: { type: Number, default: 0 },
    totalQuestions: { type: Number, default: 0 },
  },
  { _id: false }
);

const mockInterviewSchema = new mongoose.Schema(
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
      default: null,
      index: true,
    },
    resumeSnapshot: {
      fileName: { type: String, default: "" },
      experienceLevel: { type: String, default: "" },
      resumeDeleted: { type: Boolean, default: false },
    },
    threadId: {
      type: String,
      required: true,
      unique: true,
    },
    targetRole: {
      type: String,
      required: true,
      trim: true,
    },
    difficulty: {
      type: String,
      enum: ["Beginner", "Intermediate", "Advanced"],
      required: true,
    },
    interviewType: {
      type: String,
      enum: ["Technical", "HR", "Behavioral", "Project-Based", "Mixed"],
      required: true,
    },
    focusAreas: {
      type: [String],
      default: [],
    },
    language: {
      type: String,
      default: "English",
      trim: true,
    },
    interactionMode: {
      type: String,
      enum: ["text", "voice"],
      default: "text",
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 5,
      max: 120,
    },
    maxQuestions: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
    },
    maxFollowUpsPerTopic: {
      type: Number,
      default: 2,
      min: 0,
      max: 5,
    },
    status: {
      type: String,
      enum: ["in_progress", "completed", "expired", "ended_early", "failed"],
      default: "in_progress",
      index: true,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    deadlineAt: {
      type: Date,
      required: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    currentQuestion: {
      type: interviewQuestionSnapshotSchema,
      default: null,
    },
    turns: {
      type: [interviewTurnSchema],
      default: [],
    },
    coveredTopics: {
      type: [String],
      default: [],
    },
    followUpCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    processedIdempotencyKeys: {
      type: [String],
      default: [],
    },
    createIdempotencyKey: {
      type: String,
      default: undefined,
    },
    inFlightRequestId: {
      type: String,
      default: null,
    },
    inFlightSince: {
      type: Date,
      default: null,
    },
    finalSummary: {
      type: finalSummarySchema,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "mock_interviews",
  }
);

mockInterviewSchema.index({ user: 1, createdAt: -1 });
mockInterviewSchema.index(
  { user: 1, createIdempotencyKey: 1 },
  { unique: true, partialFilterExpression: { createIdempotencyKey: { $type: "string" } } }
);

module.exports = mongoose.model("MockInterview", mockInterviewSchema);
