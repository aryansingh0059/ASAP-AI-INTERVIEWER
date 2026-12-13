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

const resumeAnalysisOutputSchema = z.object({
  candidateSummary: z.string().trim().min(1),
  skills: z.array(z.string().trim().min(1)).default([]),
  estimatedExperienceYears: z.number().min(0).max(60).nullable().optional(),
  projects: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        highlights: z.array(z.string().trim().min(1)).default([]),
        technologies: z.array(z.string().trim().min(1)).default([]),
      })
    )
    .default([]),
  suggestedFocusTopics: z.array(z.string().trim().min(1)).default([]),
});

const interviewEvaluationOutputSchema = z.object({
  overallScore: z.number().min(0).max(100),
  technicalAccuracy: z.number().min(0).max(100),
  communicationClarity: z.number().min(0).max(100),
  strengths: z.array(z.string().trim().min(1)).min(1),
  improvements: z.array(z.string().trim().min(1)).min(1),
  summary: z.string().trim().min(1),
});

module.exports = {
  generateQuestionsInputSchema,
  generateExplanationInputSchema,
  interviewQuestionItemSchema,
  interviewQuestionsOutputSchema,
  conceptExplanationOutputSchema,
  resumeAnalysisOutputSchema,
  interviewEvaluationOutputSchema,
};
