/**
 * resumeQuestionService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Mode 2: Personalized Resume-Based Interview Question Generation Service.
 *
 * Reuses:
 *  - `aiService.generateStructuredOutput` (`operation: "resume_questions"`,
 *    strictly excluded from shared Redis cache in `aiCacheService.js`)
 *  - `prepareResumeContext` + optional `resumeVectorService` (direct sanitized
 *    context by default; user-scoped vector retrieval fallback cleanly)
 *  - MongoDB `Session`, `Question`, `Resume` models
 *
 * Controller-independent so HTTP routes and BullMQ workers execute the exact
 * same tested generation pipeline.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const Session = require("../../models/Session");
const Question = require("../../models/Question");
const Resume = require("../../models/Resume");
const { getAIService, createAIService } = require("../ai/aiService");
const { createProviderRouter } = require("../ai/providerRouter");
const { createGeminiProvider } = require("../ai/providers/geminiProvider");
const { createGroqProvider } = require("../ai/providers/groqProvider");
const { createAICacheService } = require("../cache/aiCacheService");
const { resumeInterviewQuestionsPrompt } = require("../../prompts/interviewPrompts");
const { resumeInterviewQuestionsOutputSchema } = require("../../validators/aiSchemas");
const { sanitizeResumeText } = require("./resumeSanitizer");
const { prepareResumeContext } = require("./retrievalExtension");
const { getResumeVectorService } = require("./resumeVectorService");
const { ResumeProcessingError } = require("./resumeErrors");
const { ErrorCategory } = require("../ai/errorClassifier");

const SYSTEM_PROMPT_RESUME_INTERVIEWER =
  "You are an expert technical and behavioral interviewer creating strictly grounded, personalized interview preparation Q&A. Return only valid JSON arrays.";

const DEFAULT_STALE_GENERATION_GRACE_MS = 120000;

const parsePositiveInt = (value, fallback, min = 1) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= min ? Math.floor(num) : fallback;
};

const normalizeQuestionKey = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const sanitizeJobDescription = (rawJd) => {
  if (!rawJd || !String(rawJd).trim()) return "";
  const { sanitizedText } = sanitizeResumeText(String(rawJd), { maxChars: 6000 });
  return sanitizedText;
};

/**
 * Deduplicates generated items against existing session questions and within the
 * current batch, and normalizes grounding flags so UI badges stay truthful.
 */
const deduplicateAndNormalizeQuestions = (
  rawItems,
  { existingQuestions = [], defaultDifficulty = "Intermediate", maxCount = 25 } = {}
) => {
  const seen = new Set(
    (Array.isArray(existingQuestions) ? existingQuestions : [])
      .map((q) => normalizeQuestionKey(typeof q === "string" ? q : q?.question))
      .filter(Boolean)
  );

  const normalized = [];

  for (const item of Array.isArray(rawItems) ? rawItems : []) {
    const key = normalizeQuestionKey(item?.question);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const evidence = String(item.evidence || "").trim();
    const rawSection = String(item.resumeSection || "").trim();
    const hasResumeAnchor =
      Boolean(item.isResumeGrounded) &&
      Boolean(evidence) &&
      rawSection.toLowerCase() !== "general role / jd";

    normalized.push({
      question: String(item.question).trim(),
      category: String(item.category || "Technical").trim() || "Technical",
      difficulty: item.difficulty || defaultDifficulty,
      resumeSection: hasResumeAnchor
        ? rawSection || "Projects"
        : "General Role / JD",
      evidence: hasResumeAnchor ? evidence.slice(0, 400) : "",
      isResumeGrounded: hasResumeAnchor,
      answer: String(item.answer).trim(),
      explanation: String(item.explanation).trim(),
      followUpQuestions: Array.isArray(item.followUpQuestions)
        ? item.followUpQuestions.map((f) => String(f || "").trim()).filter(Boolean).slice(0, 5)
        : [],
    });

    if (normalized.length >= maxCount) break;
  }

  return normalized;
};

const createBoundedQuestionAIService = (env = process.env) => {
  const router = createProviderRouter({
    providers: {
      gemini: createGeminiProvider(),
      groq: createGroqProvider(),
    },
    maxRetriesPerProvider: parsePositiveInt(env.QUEUE_AI_MAX_RETRIES, 1, 0),
    requestTimeoutMs: parsePositiveInt(env.QUEUE_AI_REQUEST_TIMEOUT_MS, 25000, 3000),
  });
  return createAIService({
    router,
    aiCacheService: createAICacheService({ enabled: false }),
  });
};

const toSessionStatusPayload = (sessionDoc, { includeSession = false } = {}) => {
  const plain =
    typeof sessionDoc?.toObject === "function" ? sessionDoc.toObject() : { ...sessionDoc };
  if (plain.interviewConfig) {
    delete plain.interviewConfig.jobDescription;
  }

  const payload = {
    sessionId: String(plain._id),
    mode: plain.mode || "domain",
    jobId: plain.generationJobId || null,
    generationStatus: plain.generationStatus || "completed",
    generationStage: plain.generationStage || "completed",
    generationProgress: Number.isFinite(plain.generationProgress)
      ? plain.generationProgress
      : 100,
    attemptsMade: plain.attemptsMade || 0,
    generationError: plain.generationError || { code: null, message: null },
    retrievalMode: plain.retrievalMode || "none",
    retrievalChunkCount: plain.retrievalChunkCount || 0,
    queuedAt: plain.queuedAt || null,
    startedAt: plain.startedAt || null,
    completedAt: plain.completedAt || null,
    failedAt: plain.failedAt || null,
  };

  if (includeSession || payload.generationStatus === "completed") {
    payload.session = plain;
  }

  return payload;
};

const createResumeQuestionService = ({
  SessionModel = Session,
  QuestionModel = Question,
  ResumeModel = Resume,
  aiService = null,
  boundedWorkerAIServiceFactory = createBoundedQuestionAIService,
  vectorService = getResumeVectorService(),
  prepareContextFn = prepareResumeContext,
  nowFn = Date.now,
  env = process.env,
} = {}) => {
  const getSyncAIService = () => aiService || getAIService();
  const getWorkerAIService = () => aiService || boundedWorkerAIServiceFactory(env);

  const verifyOwnedCompletedResume = async ({ userId, resumeId, selectExtractedText = false }) => {
    const query = ResumeModel.findById(resumeId);
    const resume = selectExtractedText
      ? await query.select("+extractedText")
      : await query.select("-extractedText -pendingPdfBuffer -fileMetadata.privateAssetId");

    if (!resume) {
      throw new ResumeProcessingError({
        message: "Selected resume was not found.",
        code: "RESUME_NOT_FOUND",
        statusCode: 404,
      });
    }

    if (String(resume.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to use this resume.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }

    if (resume.processingStatus !== "completed") {
      throw new ResumeProcessingError({
        message: "Resume analysis must be completed before creating an interview session.",
        code: "RESUME_NOT_READY",
        statusCode: 409,
      });
    }

    return resume;
  };

  /**
   * Creates or deduplicates a Mode 2 Session record ready for synchronous or
   * BullMQ asynchronous question generation.
   */
  const createPendingResumeSession = async ({ userId, config, queued = false }) => {
    if (config.idempotencyKey) {
      const existing = await SessionModel.findOne({
        user: userId,
        idempotencyKey: config.idempotencyKey,
      }).select("-interviewConfig.jobDescription");

      if (existing) {
        return { deduplicated: true, session: existing };
      }
    }

    const resume = await verifyOwnedCompletedResume({
      userId,
      resumeId: config.resumeId,
      selectExtractedText: false,
    });

    const sanitizedJd = sanitizeJobDescription(config.jobDescription);
    const focusAreas =
      (config.focusAreas && config.focusAreas.trim()) ||
      (resume.structuredAnalysis?.suggestedFocusTopics || []).slice(0, 5).join(", ") ||
      config.interviewType;

    const now = new Date(nowFn());

    const session = new SessionModel({
      user: userId,
      mode: "resume",
      resume: resume._id,
      resumeSnapshot: {
        fileName: resume.fileMetadata?.originalName || "Resume.pdf",
        experienceLevel: resume.structuredAnalysis?.experienceLevel || config.experienceLevel,
        candidateSummary: resume.structuredAnalysis?.candidateSummary || "",
        resumeDeleted: false,
      },
      role: config.targetRole,
      experience: config.experienceLevel,
      topicsToFocus: focusAreas,
      description: `${config.interviewType} (${config.difficulty}) · ${config.preferredDurationMinutes} min self-paced prep`,
      interviewConfig: {
        difficulty: config.difficulty,
        interviewType: config.interviewType,
        preferredDurationMinutes: config.preferredDurationMinutes,
        questionCount: config.questionCount,
        focusAreas,
        language: config.language || "English",
        hasJobDescription: Boolean(sanitizedJd),
        jobDescription: sanitizedJd,
      },
      generationStatus: queued ? "queued" : "processing",
      generationStage: queued ? "queued" : "preparing_context",
      generationProgress: queued ? 0 : 10,
      queuedAt: queued ? now : null,
      startedAt: queued ? null : now,
      lastHeartbeatAt: now,
      generationError: { code: null, message: null },
      idempotencyKey: config.idempotencyKey || undefined,
      questions: [],
    });

    if (queued) {
      session.generationJobId = `resume-session-${String(session._id)}-initial`;
    }

    await session.save();
    return { deduplicated: false, session, resume };
  };

  /**
   * Core generation pipeline shared by both sync HTTP fallback and BullMQ worker.
   */
  const executeQuestionGeneration = async ({
    sessionId,
    userId,
    operation = "initial",
    mode = "append",
    questionCount = null,
    focusAreasOverride = null,
    useWorkerBudget = false,
    attemptsMade = 0,
    reportProgress = null,
  }) => {
    const session = await SessionModel.findById(sessionId)
      .select("+interviewConfig.jobDescription")
      .populate("questions");

    if (!session) {
      throw new ResumeProcessingError({
        message: "Interview session not found.",
        code: "SESSION_NOT_FOUND",
        statusCode: 404,
      });
    }

    if (String(session.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to access this interview session.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }

    if (session.mode !== "resume" || !session.resume) {
      throw new ResumeProcessingError({
        message: "Source resume is unavailable for this session.",
        code: "RESUME_UNAVAILABLE",
        statusCode: 409,
      });
    }

    const resume = await verifyOwnedCompletedResume({
      userId,
      resumeId: session.resume,
      selectExtractedText: true,
    });

    const emit = async (stage, progress) => {
      session.generationStatus = "processing";
      session.generationStage = stage;
      session.generationProgress = progress;
      session.lastHeartbeatAt = new Date(nowFn());
      if (!session.startedAt) session.startedAt = session.lastHeartbeatAt;
      if (attemptsMade > session.attemptsMade) {
        session.attemptsMade = attemptsMade;
      }
      await session.save();
      if (typeof reportProgress === "function") {
        try {
          await reportProgress({ stage, progress });
        } catch {
          // non-fatal progress callback
        }
      }
    };

    try {
      await emit("preparing_context", 20);

      const cfg = session.interviewConfig || {};
      const requestedCount = questionCount || cfg.questionCount || 10;
      const activeFocusAreas =
        (focusAreasOverride && focusAreasOverride.trim()) ||
        cfg.focusAreas ||
        session.topicsToFocus;

      const existingDocs = Array.isArray(session.questions) ? session.questions : [];
      const pinnedDocs = existingDocs.filter((q) => q?.isPinned);
      const excludeList =
        operation === "regenerate" && mode === "replace"
          ? pinnedDocs.map((q) => q.question)
          : existingDocs.map((q) => q.question);

      const retrieverQuery = [
        session.role,
        activeFocusAreas,
        cfg.interviewType,
        cfg.jobDescription ? cfg.jobDescription.slice(0, 600) : "",
      ]
        .filter(Boolean)
        .join(" | ");

      const maxDirectChars = vectorService?.getDirectContextMaxChars
        ? vectorService.getDirectContextMaxChars()
        : 15000;

      const retrieverFn = vectorService?.createUserScopedRetriever
        ? vectorService.createUserScopedRetriever({
            userId,
            resumeId: resume._id,
            topK: 8,
          })
        : null;

      const contextResult = await prepareContextFn({
        sanitizedText: resume.extractedText || resume.structuredAnalysis?.candidateSummary || "",
        maxDirectChars,
        retriever: retrieverFn,
        query: retrieverQuery,
      });

      await emit("generating_questions", 50);

      const userPrompt = resumeInterviewQuestionsPrompt({
        targetRole: session.role,
        experienceLevel: session.experience,
        difficulty: cfg.difficulty || "Intermediate",
        interviewType: cfg.interviewType || "Mixed",
        preferredDurationMinutes: cfg.preferredDurationMinutes || 30,
        questionCount: requestedCount,
        focusAreas: activeFocusAreas,
        language: cfg.language || "English",
        structuredAnalysis: resume.structuredAnalysis || {},
        resumeContextText: contextResult.contextText,
        jobDescription: cfg.jobDescription || "",
        excludeQuestions: excludeList,
      });

      const activeAI = useWorkerBudget ? getWorkerAIService() : getSyncAIService();

      const aiResponse = await activeAI.generateStructuredOutput({
        operation: "resume_questions",
        systemPrompt: SYSTEM_PROMPT_RESUME_INTERVIEWER,
        userPrompt,
        schema: resumeInterviewQuestionsOutputSchema,
      });

      const normalizedQuestions = deduplicateAndNormalizeQuestions(aiResponse.data, {
        existingQuestions: excludeList,
        defaultDifficulty: cfg.difficulty || "Intermediate",
        maxCount: requestedCount,
      });

      if (normalizedQuestions.length === 0) {
        throw new ResumeProcessingError({
          message: "Generated questions duplicated existing session questions. Please try again.",
          code: "EMPTY_UNIQUE_QUESTIONS",
          statusCode: 502,
        });
      }

      await emit("saving_questions", 85);

      if (operation === "regenerate" && mode === "replace") {
        const unpinnedIds = existingDocs
          .filter((q) => !q?.isPinned)
          .map((q) => q._id);

        if (unpinnedIds.length > 0) {
          await QuestionModel.deleteMany({ _id: { $in: unpinnedIds }, session: session._id });
        }

        const createdDocs = await QuestionModel.insertMany(
          normalizedQuestions.map((q) => ({
            session: session._id,
            question: q.question,
            answer: q.answer,
            category: q.category,
            difficulty: q.difficulty,
            resumeSection: q.resumeSection,
            evidence: q.evidence,
            isResumeGrounded: q.isResumeGrounded,
            explanation: q.explanation,
            followUpQuestions: q.followUpQuestions,
          }))
        );

        session.questions = [
          ...pinnedDocs.map((q) => q._id),
          ...createdDocs.map((q) => q._id),
        ];
      } else {
        const createdDocs = await QuestionModel.insertMany(
          normalizedQuestions.map((q) => ({
            session: session._id,
            question: q.question,
            answer: q.answer,
            category: q.category,
            difficulty: q.difficulty,
            resumeSection: q.resumeSection,
            evidence: q.evidence,
            isResumeGrounded: q.isResumeGrounded,
            explanation: q.explanation,
            followUpQuestions: q.followUpQuestions,
          }))
        );

        const existingIds = existingDocs.map((q) => q._id);
        session.questions = [...existingIds, ...createdDocs.map((q) => q._id)];
      }

      if (focusAreasOverride && focusAreasOverride.trim()) {
        session.topicsToFocus = focusAreasOverride.trim();
        session.interviewConfig.focusAreas = focusAreasOverride.trim();
      }

      session.generationStatus = "completed";
      session.generationStage = "completed";
      session.generationProgress = 100;
      session.completedAt = new Date(nowFn());
      session.lastHeartbeatAt = session.completedAt;
      session.generationError = { code: null, message: null };
      session.retrievalMode = contextResult.mode || "direct";
      session.retrievalChunkCount = contextResult.chunkCount || 1;
      await session.save();

      if (typeof reportProgress === "function") {
        try {
          await reportProgress({ stage: "completed", progress: 100 });
        } catch {
          // ignore
        }
      }

      const populated = await SessionModel.findById(session._id)
        .select("-interviewConfig.jobDescription")
        .populate({
          path: "questions",
          options: { sort: { isPinned: -1, createdAt: 1 } },
        });

      return populated;
    } catch (err) {
      const safeCode = err?.code || err?.category || "GENERATION_FAILED";
      const safeMessage =
        err?.message || "Failed to generate personalized interview questions.";

      const isPermanent =
        err?.category === ErrorCategory.AUTH_CONFIG ||
        err?.category === ErrorCategory.BAD_REQUEST ||
        (err instanceof ResumeProcessingError &&
          ["RESUME_NOT_FOUND", "FORBIDDEN", "RESUME_NOT_READY"].includes(err.code));

      if (!useWorkerBudget || isPermanent) {
        session.generationStatus = "failed";
        session.generationStage = "failed";
        session.failedAt = new Date(nowFn());
        session.lastHeartbeatAt = session.failedAt;
        session.generationError = { code: safeCode, message: safeMessage };
        await session.save();
      } else {
        session.lastHeartbeatAt = new Date(nowFn());
        session.generationError = { code: safeCode, message: safeMessage };
        await session.save();
      }

      throw err;
    }
  };

  const markQuestionJobExhausted = async ({
    sessionId,
    code = "MAX_RETRIES_EXCEEDED",
    message,
  }) => {
    const session = await SessionModel.findById(sessionId);
    if (!session || session.generationStatus === "completed") return null;

    session.generationStatus = "failed";
    session.generationStage = "failed";
    session.failedAt = new Date(nowFn());
    session.lastHeartbeatAt = session.failedAt;
    session.generationError = {
      code: session.generationError?.code || code,
      message:
        message ||
        session.generationError?.message ||
        "Question generation failed after maximum retries.",
    };
    await session.save();
    return session;
  };

  const getOwnedSessionStatus = async ({
    sessionId,
    userId,
    getQueueJobFn = null,
    includeQuestions = false,
  }) => {
    const query = SessionModel.findById(sessionId).select("-interviewConfig.jobDescription");
    const session = includeQuestions
      ? await query.populate({
          path: "questions",
          options: { sort: { isPinned: -1, createdAt: 1 } },
        })
      : await query;

    if (!session) {
      throw new ResumeProcessingError({
        message: "Interview session not found.",
        code: "SESSION_NOT_FOUND",
        statusCode: 404,
      });
    }

    if (String(session.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to access this interview session.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }

    if (
      (session.generationStatus === "queued" || session.generationStatus === "processing") &&
      typeof getQueueJobFn === "function" &&
      session.generationJobId
    ) {
      const graceMs = parsePositiveInt(
        env.RESUME_STALE_JOB_GRACE_MS,
        DEFAULT_STALE_GENERATION_GRACE_MS,
        5000
      );
      const lastTouch = new Date(
        session.lastHeartbeatAt || session.startedAt || session.queuedAt || session.updatedAt || nowFn()
      ).getTime();
      const jobInfo = await getQueueJobFn(session.generationJobId);

      if (jobInfo && jobInfo.exists && jobInfo.state === "failed") {
        session.generationStatus = "failed";
        session.generationStage = "failed";
        session.failedAt = session.failedAt || new Date(nowFn());
        session.generationError = {
          code: session.generationError?.code || "JOB_FAILED",
          message:
            session.generationError?.message ||
            jobInfo.failedReason ||
            "Question generation failed. Please retry.",
        };
        await session.save();
      } else if (jobInfo && !jobInfo.exists && nowFn() - lastTouch > graceMs) {
        session.generationStatus = "failed";
        session.generationStage = "failed";
        session.failedAt = new Date(nowFn());
        session.generationError = {
          code: "JOB_MISSING_OR_STALLED",
          message: "Background question job was interrupted. You can retry generation.",
        };
        await session.save();
      }
    }

    return toSessionStatusPayload(session, { includeSession: true });
  };

  return {
    createPendingResumeSession,
    executeQuestionGeneration,
    markQuestionJobExhausted,
    getOwnedSessionStatus,
  };
};

let defaultInstance = null;
const getResumeQuestionService = () => {
  if (!defaultInstance) {
    defaultInstance = createResumeQuestionService();
  }
  return defaultInstance;
};

module.exports = {
  normalizeQuestionKey,
  sanitizeJobDescription,
  deduplicateAndNormalizeQuestions,
  toSessionStatusPayload,
  createResumeQuestionService,
  getResumeQuestionService,
};
