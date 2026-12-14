const { z } = require("zod");

// ── Mode 1: Request Input Schemas ─────────────────────────────────────────────

const generateQuestionsInputSchema = z.object({
  role: z.string().trim().min(1, "Role is required").max(150, "Role is too long"),
  experience: z
    .union([z.string(), z.number()])
    .transform((val) => String(val).trim())
    .refine((val) => val.length > 0, "Experience is required")
    .refine((val) => val.length <= 50, "Experience is too long"),
  topicsToFocus: z
    .string()
    .trim()
    .min(1, "Topics to focus are required")
    .max(500, "Topics to focus are too long"),
  numberOfQuestions: z.coerce
    .number()
    .int("Number of questions must be an integer")
    .min(1, "At least 1 question is required")
    .max(30, "Maximum 30 questions per request"),
  difficulty: z.string().trim().max(50).optional(),
  language: z.string().trim().max(30).optional(),
  fresh: z.boolean().optional(),
  bypassCache: z.boolean().optional(),
});

const generateExplanationInputSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Question is required")
    .max(2000, "Question is too long"),
  language: z.string().trim().max(30).optional(),
  fresh: z.boolean().optional(),
  bypassCache: z.boolean().optional(),
});

// ── Mode 1: Structured LLM Output Schemas ─────────────────────────────────────

const interviewQuestionItemSchema = z.object({
  question: z.string().trim().min(1, "Question text must be non-empty"),
  answer: z.string().trim().min(1, "Answer text must be non-empty"),
});

const interviewQuestionsOutputSchema = z
  .array(interviewQuestionItemSchema)
  .min(1, "AI must return at least one question");

const conceptExplanationOutputSchema = z.object({
  title: z.string().trim().min(1, "Title must be non-empty"),
  explanation: z.string().trim().min(1, "Explanation must be non-empty"),
});

// ── Reusable Future Schemas (Modes 2 & 3) ─────────────────────────────────────

const stringListSchema = z.array(z.string().trim().min(1)).default([]);

const resumeProjectSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().optional().default(""),
  technologies: stringListSchema,
  highlights: stringListSchema,
  evidence: z.string().trim().optional().default(""),
});

const resumeWorkExperienceSchema = z.object({
  role: z.string().trim().min(1),
  company: z.string().trim().min(1),
  duration: z.string().trim().optional().default(""),
  highlights: stringListSchema,
  technologies: stringListSchema,
  evidence: z.string().trim().optional().default(""),
});

const resumeInternshipSchema = z.object({
  role: z.string().trim().min(1),
  organization: z.string().trim().min(1),
  duration: z.string().trim().optional().default(""),
  highlights: stringListSchema,
  technologies: stringListSchema,
  evidence: z.string().trim().optional().default(""),
});

const resumeEducationSchema = z.object({
  degree: z.string().trim().min(1),
  institution: z.string().trim().min(1),
  period: z.string().trim().optional().default(""),
  evidence: z.string().trim().optional().default(""),
});

const resumeCertificationSchema = z.object({
  name: z.string().trim().min(1),
  issuer: z.string().trim().optional().default(""),
  evidence: z.string().trim().optional().default(""),
});

const resumeAchievementSchema = z.object({
  title: z.string().trim().min(1),
  evidence: z.string().trim().optional().default(""),
});

const resumeEvidenceItemSchema = z.object({
  claim: z.string().trim().min(1),
  sourceQuote: z.string().trim().min(1),
  section: z.string().trim().optional().default("general"),
});

const resumeAnalysisOutputSchema = z.object({
  candidateSummary: z.string().trim().min(1),
  experienceLevel: z.string().trim().min(1).default("Not Specified"),
  estimatedExperienceYears: z.number().min(0).max(60).nullable().optional(),
  technicalSkills: stringListSchema,
  programmingLanguages: stringListSchema,
  frameworksAndLibraries: stringListSchema,
  databases: stringListSchema,
  projects: z.array(resumeProjectSchema).default([]),
  workExperience: z.array(resumeWorkExperienceSchema).default([]),
  internships: z.array(resumeInternshipSchema).default([]),
  education: z.array(resumeEducationSchema).default([]),
  certifications: z.array(resumeCertificationSchema).default([]),
  achievements: z.array(resumeAchievementSchema).default([]),
  evidence: z.array(resumeEvidenceItemSchema).default([]),
  suggestedFocusTopics: stringListSchema,
});

const updateResumeAnalysisInputSchema = z
  .object({
    candidateSummary: z.string().trim().min(1).max(2000).optional(),
    experienceLevel: z.string().trim().min(1).max(100).optional(),
    estimatedExperienceYears: z.number().min(0).max(60).nullable().optional(),
    technicalSkills: z.array(z.string().trim().min(1)).max(100).optional(),
    programmingLanguages: z.array(z.string().trim().min(1)).max(50).optional(),
    frameworksAndLibraries: z.array(z.string().trim().min(1)).max(100).optional(),
    databases: z.array(z.string().trim().min(1)).max(50).optional(),
    projects: z.array(resumeProjectSchema).max(30).optional(),
    workExperience: z.array(resumeWorkExperienceSchema).max(30).optional(),
    internships: z.array(resumeInternshipSchema).max(20).optional(),
    education: z.array(resumeEducationSchema).max(20).optional(),
    certifications: z.array(resumeCertificationSchema).max(30).optional(),
    achievements: z.array(resumeAchievementSchema).max(30).optional(),
    suggestedFocusTopics: z.array(z.string().trim().min(1)).max(30).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, "At least one field must be provided for update");

const interviewEvaluationOutputSchema = z.object({
  overallScore: z.number().min(0).max(100),
  technicalAccuracy: z.number().min(0).max(100),
  communicationClarity: z.number().min(0).max(100),
  strengths: z.array(z.string().trim().min(1)).min(1),
  improvements: z.array(z.string().trim().min(1)).min(1),
  summary: z.string().trim().min(1),
});

// ── Mode 2: Resume-Based Interview Prep Schemas ───────────────────────────────

const RESUME_DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];
const RESUME_INTERVIEW_TYPES = [
  "Technical",
  "HR",
  "Behavioral",
  "Project-Based",
  "Mixed",
];
const RESUME_DURATIONS = [10, 20, 30, 45, 60];
const RESUME_QUESTION_COUNTS = [5, 10, 15, 20, 25];

const resumeInterviewConfigSchema = z.object({
  resumeId: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, "A valid analyzed resume must be selected"),
  targetRole: z
    .string()
    .trim()
    .min(1, "Target job role is required")
    .max(150, "Target job role is too long"),
  experienceLevel: z
    .union([z.string(), z.number()])
    .transform((val) => String(val).trim())
    .refine((val) => val.length > 0, "Experience level is required")
    .refine((val) => val.length <= 50, "Experience level is too long"),
  difficulty: z.enum(RESUME_DIFFICULTIES, {
    message: "Difficulty must be Beginner, Intermediate, or Advanced",
  }),
  interviewType: z.enum(RESUME_INTERVIEW_TYPES, {
    message: "Interview type must be Technical, HR, Behavioral, Project-Based, or Mixed",
  }),
  preferredDurationMinutes: z.coerce
    .number()
    .int("Preferred duration must be a whole number")
    .refine(
      (val) => RESUME_DURATIONS.includes(val),
      "Preferred duration must be 10, 20, 30, 45, or 60 minutes"
    ),
  questionCount: z.coerce
    .number()
    .int("Question count must be a whole number")
    .refine(
      (val) => RESUME_QUESTION_COUNTS.includes(val),
      "Question count must be 5, 10, 15, 20, or 25"
    ),
  focusAreas: z
    .string()
    .trim()
    .max(500, "Focus areas cannot exceed 500 characters")
    .optional()
    .default(""),
  language: z
    .string()
    .trim()
    .min(1, "Language cannot be empty")
    .max(30, "Language cannot exceed 30 characters")
    .optional()
    .default("English"),
  jobDescription: z
    .string()
    .trim()
    .max(6000, "Job description cannot exceed 6000 characters")
    .optional()
    .default(""),
  idempotencyKey: z
    .string()
    .trim()
    .max(128, "Idempotency key is too long")
    .optional(),
});

const resumeRegenerateInputSchema = z.object({
  mode: z.enum(["append", "replace"]).optional().default("append"),
  questionCount: z.coerce
    .number()
    .int("Question count must be a whole number")
    .refine(
      (val) => [5, 10, 15, 20, 25].includes(val),
      "Question count must be 5, 10, 15, 20, or 25"
    )
    .optional(),
  focusAreas: z.string().trim().max(500).optional(),
});

const normalizeQuestionDifficulty = (val) => {
  const lower = String(val || "").trim().toLowerCase();
  if (lower === "beginner" || lower === "easy") return "Beginner";
  if (lower === "advanced" || lower === "hard") return "Advanced";
  return "Intermediate";
};

const resumeQuestionItemSchema = z.object({
  question: z.string().trim().min(1, "Question text must be non-empty"),
  category: z.string().trim().min(1).optional().default("Technical"),
  difficulty: z
    .string()
    .trim()
    .optional()
    .default("Intermediate")
    .transform(normalizeQuestionDifficulty),
  resumeSection: z.string().trim().optional().default("General Role / JD"),
  evidence: z.string().trim().optional().default(""),
  isResumeGrounded: z.boolean().optional().default(false),
  answer: z.string().trim().min(1, "Suggested answer must be non-empty"),
  explanation: z.string().trim().min(1, "Concept explanation must be non-empty"),
  followUpQuestions: z
    .array(z.string().trim().min(1))
    .optional()
    .default([])
    .transform((items) => items.slice(0, 5)),
});

const resumeInterviewQuestionsOutputSchema = z
  .array(resumeQuestionItemSchema)
  .min(1, "AI must return at least one personalized question");

// ── Mode 3 (Phase 6A): Stateful Interactive Mock Interview Schemas ────────────

const MOCK_INTERVIEW_DURATIONS = [10, 15, 20, 30, 45, 60];

const mockInterviewCreateSchema = z.object({
  resumeId: z
    .union([
      z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid resume identifier"),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((v) => (v && String(v).trim() ? String(v).trim() : null)),
  targetRole: z
    .string()
    .trim()
    .min(1, "Target job role is required")
    .max(150, "Target job role is too long"),
  difficulty: z.enum(RESUME_DIFFICULTIES, {
    message: "Difficulty must be Beginner, Intermediate, or Advanced",
  }),
  interviewType: z.enum(RESUME_INTERVIEW_TYPES, {
    message: "Interview type must be Technical, HR, Behavioral, Project-Based, or Mixed",
  }),
  durationMinutes: z.coerce
    .number()
    .int("Duration must be a whole number")
    .refine(
      (v) => MOCK_INTERVIEW_DURATIONS.includes(v),
      "Duration must be 10, 15, 20, 30, 45, or 60 minutes"
    ),
  focusAreas: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((val) => {
      if (Array.isArray(val)) {
        return val.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 15);
      }
      return String(val || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15);
    }),
  language: z
    .string()
    .trim()
    .min(1, "Language cannot be empty")
    .max(30, "Language cannot exceed 30 characters")
    .optional()
    .default("English"),
  interactionMode: z.enum(["text", "voice"]).optional().default("text"),
  maxQuestions: z.coerce.number().int().min(2).max(20).optional(),
  idempotencyKey: z.string().trim().max(128).optional(),
});

const mockInterviewAnswerSchema = z.object({
  answerText: z
    .string()
    .trim()
    .min(1, "Please enter your answer before submitting")
    .max(8000, "Answer cannot exceed 8000 characters"),
  idempotencyKey: z.string().trim().max(128).optional(),
});

const mockInterviewActionSchema = z.object({
  idempotencyKey: z.string().trim().max(128).optional(),
});

const mockInterviewQuestionOutputSchema = z.object({
  question: z.string().trim().min(1, "Generated interview question cannot be empty"),
  topic: z.string().trim().min(1).optional().default("Core Concepts"),
  category: z.string().trim().min(1).optional().default("Technical"),
  resumeSection: z.string().trim().optional().default(""),
  evidence: z.string().trim().optional().default(""),
  isResumeGrounded: z.boolean().optional().default(false),
});

const clampScore = (val) => {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
};

const normalizeFollowUpAction = (val) => {
  const lower = String(val || "").trim().toLowerCase();
  if (lower === "follow_up" || lower === "followup") return "follow_up";
  if (lower === "complete" || lower === "finalize") return "complete";
  return "next_topic";
};

const mockInterviewTurnEvalOutputSchema = z.object({
  technicalAccuracy: z.coerce.number().transform(clampScore),
  conceptualUnderstanding: z.coerce.number().transform(clampScore),
  relevance: z.coerce.number().transform(clampScore),
  completeness: z.coerce.number().transform(clampScore),
  problemSolving: z.coerce.number().transform(clampScore),
  communicationClarity: z.coerce.number().transform(clampScore),
  evidenceBasedFeedback: z.string().trim().min(1, "Evidence-based feedback must be non-empty"),
  strengths: z
    .array(z.string().trim().min(1))
    .optional()
    .default([])
    .transform((items) => items.slice(0, 5)),
  gaps: z
    .array(z.string().trim().min(1))
    .optional()
    .default([])
    .transform((items) => items.slice(0, 5)),
  suggestedFollowUpAction: z
    .string()
    .optional()
    .default("next_topic")
    .transform(normalizeFollowUpAction),
});

const mockInterviewFinalSummaryOutputSchema = z.object({
  overallScore: z.coerce.number().transform(clampScore),
  strengths: z.array(z.string().trim().min(1)).min(1),
  improvements: z.array(z.string().trim().min(1)).min(1),
  summary: z.string().trim().min(1),
});

// ── Phase 7: Assessment Engine & Structured Report Schemas ───────────────────

const normalizePriority = (val) => {
  const lower = String(val || "").trim().toLowerCase();
  if (lower === "high" || lower === "medium" || lower === "low") return lower;
  return "medium";
};

const strictScoreNumberSchema = z.coerce
  .number()
  .refine((n) => Number.isFinite(n), "Criterion score must be numeric")
  .refine((n) => n >= 0 && n <= 100, "Criterion score must be between 0 and 100");

const assessmentTurnAIOutputSchema = z.object({
  questionId: z.string().trim().min(1, "questionId is required"),
  criterionScores: z.record(z.string(), strictScoreNumberSchema),
  insufficientEvidence: z.boolean().optional().default(false),
  feedback: z.string().trim().min(1, "Feedback must be non-empty"),
  strengths: z.array(z.string().trim().min(1)).optional().default([]),
  missingConcepts: z.array(z.string().trim().min(1)).optional().default([]),
  suggestedImprovedAnswer: z
    .string()
    .trim()
    .min(1, "Suggested improved answer must be non-empty"),
});

const assessmentLearningRecSchema = z.object({
  topic: z.string().trim().min(1),
  reason: z.string().trim().optional().default(""),
  priority: z
    .string()
    .optional()
    .default("medium")
    .transform(normalizePriority),
  suggestedPractice: z.string().trim().optional().default(""),
});

const assessmentReportAIOutputSchema = z.object({
  turnAssessments: z
    .array(assessmentTurnAIOutputSchema)
    .min(1, "At least one turn assessment is required"),
  technicalStrengths: z.array(z.string().trim().min(1)).min(1),
  areasForImprovement: z.array(z.string().trim().min(1)).min(1),
  missingConcepts: z.array(z.string().trim().min(1)).optional().default([]),
  learningRecommendations: z
    .array(assessmentLearningRecSchema)
    .optional()
    .default([]),
  executiveSummary: z.string().trim().min(1),
});

module.exports = {
  generateQuestionsInputSchema,
  generateExplanationInputSchema,
  interviewQuestionItemSchema,
  interviewQuestionsOutputSchema,
  conceptExplanationOutputSchema,
  resumeAnalysisOutputSchema,
  updateResumeAnalysisInputSchema,
  interviewEvaluationOutputSchema,
  RESUME_DIFFICULTIES,
  RESUME_INTERVIEW_TYPES,
  RESUME_DURATIONS,
  RESUME_QUESTION_COUNTS,
  resumeInterviewConfigSchema,
  resumeRegenerateInputSchema,
  resumeQuestionItemSchema,
  resumeInterviewQuestionsOutputSchema,
  MOCK_INTERVIEW_DURATIONS,
  mockInterviewCreateSchema,
  mockInterviewAnswerSchema,
  mockInterviewActionSchema,
  mockInterviewQuestionOutputSchema,
  mockInterviewTurnEvalOutputSchema,
  mockInterviewFinalSummaryOutputSchema,
  assessmentTurnAIOutputSchema,
  assessmentLearningRecSchema,
  assessmentReportAIOutputSchema,
};
