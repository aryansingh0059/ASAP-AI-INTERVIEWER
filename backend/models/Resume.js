const mongoose = require("mongoose");

const resumeProjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    technologies: [{ type: String }],
    highlights: [{ type: String }],
    evidence: { type: String, default: "" },
  },
  { _id: false }
);

const resumeWorkExperienceSchema = new mongoose.Schema(
  {
    role: { type: String, required: true, trim: true },
    company: { type: String, required: true, trim: true },
    duration: { type: String, default: "" },
    highlights: [{ type: String }],
    technologies: [{ type: String }],
    evidence: { type: String, default: "" },
  },
  { _id: false }
);

const resumeInternshipSchema = new mongoose.Schema(
  {
    role: { type: String, required: true, trim: true },
    organization: { type: String, required: true, trim: true },
    duration: { type: String, default: "" },
    highlights: [{ type: String }],
    technologies: [{ type: String }],
    evidence: { type: String, default: "" },
  },
  { _id: false }
);

const resumeEducationSchema = new mongoose.Schema(
  {
    degree: { type: String, required: true, trim: true },
    institution: { type: String, required: true, trim: true },
    period: { type: String, default: "" },
    evidence: { type: String, default: "" },
  },
  { _id: false }
);

const resumeCertificationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    issuer: { type: String, default: "" },
    evidence: { type: String, default: "" },
  },
  { _id: false }
);

const resumeAchievementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    evidence: { type: String, default: "" },
  },
  { _id: false }
);

const resumeEvidenceSchema = new mongoose.Schema(
  {
    claim: { type: String, required: true },
    sourceQuote: { type: String, required: true },
    section: { type: String, default: "general" },
  },
  { _id: false }
);

const resumeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    fileMetadata: {
      originalName: { type: String, required: true },
      mimeType: { type: String, required: true },
      sizeBytes: { type: Number, required: true },
      sha256: { type: String, required: true },
      pageCount: { type: Number, default: 0 },
      // Never store public asset URLs; privateAssetId is only set if private storage is enabled
      storageProvider: {
        type: String,
        enum: ["none", "cloudinary_private"],
        default: "none",
      },
      privateAssetId: { type: String, default: null, select: false },
    },
    extractedText: {
      type: String,
      default: "",
      select: false,
    },
    piiRedacted: {
      type: Boolean,
      default: true,
    },
    structuredAnalysis: {
      candidateSummary: { type: String, default: "" },
      experienceLevel: { type: String, default: "Not Specified" },
      estimatedExperienceYears: { type: Number, default: null },
      technicalSkills: [{ type: String }],
      programmingLanguages: [{ type: String }],
      frameworksAndLibraries: [{ type: String }],
      databases: [{ type: String }],
      projects: [resumeProjectSchema],
      workExperience: [resumeWorkExperienceSchema],
      internships: [resumeInternshipSchema],
      education: [resumeEducationSchema],
      certifications: [resumeCertificationSchema],
      achievements: [resumeAchievementSchema],
      evidence: [resumeEvidenceSchema],
      suggestedFocusTopics: [{ type: String }],
    },
    processingStatus: {
      type: String,
      enum: ["pending", "processing", "completed", "failed"],
      default: "pending",
    },
    processingError: {
      code: { type: String, default: null },
      message: { type: String, default: null },
    },
    analysisVersion: {
      type: String,
      default: "v1",
    },
    retentionExpiresAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Automatic MongoDB TTL cleanup when retentionExpiresAt is populated
resumeSchema.index({ retentionExpiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Resume", resumeSchema);
