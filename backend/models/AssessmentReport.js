const mongoose = require("mongoose");

const EDUCATIONAL_PRACTICE_DISCLAIMER =
  "Educational Practice Feedback Only: Scores, feedback, and recommendations are generated to support interview preparation and self-study. They are not a validated hiring decision or employment prediction.";

const rubricCriterionDefSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    weight: { type: Number, required: true, min: 0, max: 1 },
  },
  { _id: false }
);

const criterionScoreSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    weight: { type: Number, required: true, min: 0, max: 1 },
    score: { type: Number, required: true, min: 0, max: 100 },
    weightedContribution: { type: Number, required: true, min: 0, max: 100 },
    summary: { type: String, default: "" },
  },
  { _id: false }
);

const questionReviewSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    index: { type: Number, required: true },
    topic: { type: String, default: "General" },
    category: { type: String, default: "Technical" },
    isFollowUp: { type: Boolean, default: false },
    questionText: { type: String, required: true },
    candidateAnswer: { type: String, default: "" },
    skipped: { type: Boolean, default: false },
    insufficientEvidence: { type: Boolean, default: false },
    criterionScores: { type: [criterionScoreSchema], default: [] },
    turnScore: { type: Number, min: 0, max: 100, default: 0 },
    feedback: { type: String, default: "" },
    strengths: { type: [String], default: [] },
    missingConcepts: { type: [String], default: [] },
    suggestedImprovedAnswer: { type: String, default: "" },
  },
  { _id: false }
);

const learningRecommendationSchema = new mongoose.Schema(
  {
    topic: { type: String, required: true },
    reason: { type: String, default: "" },
    priority: {
      type: String,
      enum: ["high", "medium", "low"],
      default: "medium",
    },
    suggestedPractice: { type: String, default: "" },
  },
  { _id: false }
);

const topicCoverageSchema = new mongoose.Schema(
  {
    topic: { type: String, required: true },
    questionsAsked: { type: Number, default: 0 },
    answeredCount: { type: Number, default: 0 },
    skippedCount: { type: Number, default: 0 },
    averageScore: { type: Number, min: 0, max: 100, default: 0 },
  },
  { _id: false }
);

const reportPayloadSchema = new mongoose.Schema(
  {
    overallScore: { type: Number, min: 0, max: 100, default: 0 },
    answeredAverageScore: { type: Number, min: 0, max: 100, default: 0 },
    criterionScores: { type: [criterionScoreSchema], default: [] },
    questionReviews: { type: [questionReviewSchema], default: [] },
    technicalStrengths: { type: [String], default: [] },
    areasForImprovement: { type: [String], default: [] },
    missingConcepts: { type: [String], default: [] },
    learningRecommendations: { type: [learningRecommendationSchema], default: [] },
    topicCoverage: { type: [topicCoverageSchema], default: [] },
    interviewDurationSeconds: { type: Number, min: 0, default: 0 },
    completionStatus: {
      type: String,
      enum: ["completed", "expired", "ended_early"],
      default: "completed",
    },
    answeredCount: { type: Number, default: 0 },
    skippedCount: { type: Number, default: 0 },
    totalQuestions: { type: Number, default: 0 },
    executiveSummary: { type: String, default: "" },
    educationalDisclaimer: {
      type: String,
      default: EDUCATIONAL_PRACTICE_DISCLAIMER,
    },
  },
  { _id: false }
);

const assessmentReportSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    interview: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MockInterview",
      required: true,
      unique: true,
    },
    targetRole: { type: String, required: true, trim: true },
    difficulty: { type: String, required: true },
    interviewType: { type: String, required: true },
    rubricId: { type: String, required: true },
    rubricVersion: { type: String, required: true, index: true },
    rubricCriteria: { type: [rubricCriterionDefSchema], default: [] },

    status: {
      type: String,
      enum: ["queued", "processing", "completed", "failed"],
      default: "queued",
      index: true,
    },
    processingStage: { type: String, default: "queued" },
    processingProgress: { type: Number, min: 0, max: 100, default: 0 },
    jobId: { type: String, default: null },
    queueName: { type: String, default: null },
    attemptsMade: { type: Number, default: 0 },
    processingError: {
      code: { type: String, default: null },
      message: { type: String, default: null },
    },
    queuedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    lastHeartbeatAt: { type: Date, default: null },

    report: { type: reportPayloadSchema, default: null },
  },
  {
    timestamps: true,
    collection: "assessment_reports",
  }
);

assessmentReportSchema.index({ user: 1, createdAt: -1 });
assessmentReportSchema.index({ user: 1, rubricVersion: 1, completedAt: 1 });

const AssessmentReport = mongoose.model("AssessmentReport", assessmentReportSchema);
AssessmentReport.EDUCATIONAL_PRACTICE_DISCLAIMER = EDUCATIONAL_PRACTICE_DISCLAIMER;

module.exports = AssessmentReport;
