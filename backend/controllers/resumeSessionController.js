/**
 * resumeSessionController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP controllers for Mode 2 (Resume-Based Interview Preparation) sessions:
 *  - POST /api/resume-sessions
 *  - GET  /api/resume-sessions/:id/status
 *  - POST /api/resume-sessions/:id/retry
 *  - POST /api/resume-sessions/:id/regenerate
 *
 * Enforces Zod input validation, strict user ownership, and hybrid BullMQ
 * (HTTP 202) or in-process sync execution (HTTP 201/200) cleanly.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const {
  resumeInterviewConfigSchema,
  resumeRegenerateInputSchema,
} = require("../validators/aiSchemas");
const {
  getResumeQuestionService,
  toSessionStatusPayload,
} = require("../services/resume/resumeQuestionService");
const {
  isQuestionQueueReady,
  enqueueQuestionGenerationJob,
  getQuestionGenerationJob,
} = require("../queues/questionGenerationQueue");
const { ErrorCategory } = require("../services/ai/errorClassifier");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");
const Session = require("../models/Session");

const mapControllerError = (err, fallbackMessage) => {
  if (err instanceof ResumeProcessingError) {
    return {
      status: err.statusCode || 400,
      body: { message: err.message, code: err.code },
    };
  }
  if (err?.category === ErrorCategory.RATE_LIMIT || err?.status === 429) {
    return {
      status: 429,
      body: {
        message: "All AI models are currently busy. Please wait a moment and try again.",
        code: "RATE_LIMIT",
      },
    };
  }
  if (err?.category === ErrorCategory.TIMEOUT) {
    return {
      status: 504,
      body: {
        message: "AI request timed out while generating personalized questions.",
        code: "TIMEOUT",
      },
    };
  }
  if (err?.name === "CastError") {
    return {
      status: 400,
      body: { message: "Invalid session identifier.", code: "INVALID_ID" },
    };
  }
  return {
    status: 500,
    body: {
      message: err?.message || fallbackMessage,
      code: "RESUME_SESSION_ERROR",
    },
  };
};

const createResumeSessionController = ({
  questionService = null,
  isQueueReadyFn = isQuestionQueueReady,
  enqueueJobFn = enqueueQuestionGenerationJob,
  getQueueJobFn = getQuestionGenerationJob,
  SessionModel = Session,
} = {}) => {
  const svc = () => questionService || getResumeQuestionService();

  // @desc    Create a resume-based personalized interview preparation session
  // @route   POST /api/resume-sessions
  // @access  Private
  const createResumeSession = async (req, res) => {
    try {
      const idempotencyHeader = req.get?.("idempotency-key") || req.headers?.["idempotency-key"];
      const parsed = resumeInterviewConfigSchema.safeParse({
        ...(req.body || {}),
        idempotencyKey: req.body?.idempotencyKey || idempotencyHeader || undefined,
      });

      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid resume interview configuration.",
        });
      }

      const config = parsed.data;
      const useQueue = await isQueueReadyFn();

      const pendingResult = await svc().createPendingResumeSession({
        userId: req.user.id,
        config,
        queued: useQueue,
      });

      if (pendingResult.deduplicated) {
        const existingStatus = await svc().getOwnedSessionStatus({
          sessionId: pendingResult.session._id,
          userId: req.user.id,
          getQueueJobFn,
          includeQuestions: true,
        });
        const httpCode =
          existingStatus.generationStatus === "completed" ? 200 : 202;
        return res.status(httpCode).json({
          deduplicated: true,
          ...existingStatus,
        });
      }

      const sessionDoc = pendingResult.session;

      if (useQueue) {
        try {
          await enqueueJobFn({
            sessionId: sessionDoc._id,
            userId: req.user.id,
            operation: "initial",
            jobId: sessionDoc.generationJobId,
          });
          return res.status(202).json({
            deduplicated: false,
            ...toSessionStatusPayload(sessionDoc),
          });
        } catch {
          // Graceful fallback to synchronous generation if queue submission fails transiently
          sessionDoc.generationJobId = null;
          await sessionDoc.save();
        }
      }

      const completedSession = await svc().executeQuestionGeneration({
        sessionId: sessionDoc._id,
        userId: req.user.id,
        operation: "initial",
        useWorkerBudget: false,
      });

      return res.status(201).json({
        deduplicated: false,
        ...toSessionStatusPayload(completedSession, { includeSession: true }),
      });
    } catch (err) {
      const mapped = mapControllerError(
        err,
        "Failed to create personalized resume interview session."
      );
      return res.status(mapped.status).json(mapped.body);
    }
  };

  // @desc    Poll generation status (or recover populated session after refresh)
  // @route   GET /api/resume-sessions/:id/status
  // @access  Private
  const getResumeSessionStatus = async (req, res) => {
    try {
      const statusPayload = await svc().getOwnedSessionStatus({
        sessionId: req.params.id,
        userId: req.user.id,
        getQueueJobFn,
        includeQuestions: true,
      });
      return res.status(200).json(statusPayload);
    } catch (err) {
      const mapped = mapControllerError(
        err,
        "Failed to retrieve resume session status."
      );
      return res.status(mapped.status).json(mapped.body);
    }
  };

  // @desc    Retry a failed resume interview session generation
  // @route   POST /api/resume-sessions/:id/retry
  // @access  Private
  const retryResumeSession = async (req, res) => {
    try {
      const session = await SessionModel.findById(req.params.id);
      if (!session) {
        return res.status(404).json({ message: "Interview session not found." });
      }
      if (String(session.user) !== String(req.user.id)) {
        return res.status(403).json({ message: "Not authorized to retry this session." });
      }
      if (session.mode !== "resume") {
        return res.status(400).json({ message: "Retry is only supported for resume-based sessions." });
      }
      if (session.generationStatus === "queued" || session.generationStatus === "processing") {
        return res.status(202).json(toSessionStatusPayload(session));
      }
      if (session.generationStatus === "completed") {
        const statusPayload = await svc().getOwnedSessionStatus({
          sessionId: session._id,
          userId: req.user.id,
          getQueueJobFn,
          includeQuestions: true,
        });
        return res.status(200).json(statusPayload);
      }

      const useQueue = await isQueueReadyFn();
      if (useQueue) {
        const jobId = `resume-session-${String(session._id)}-retry-${Date.now()}`;
        session.generationStatus = "queued";
        session.generationStage = "queued";
        session.generationProgress = 0;
        session.generationJobId = jobId;
        session.generationError = { code: null, message: null };
        session.queuedAt = new Date();
        session.lastHeartbeatAt = session.queuedAt;
        await session.save();

        await enqueueJobFn({
          sessionId: session._id,
          userId: req.user.id,
          operation: "initial",
          jobId,
        });

        return res.status(202).json(toSessionStatusPayload(session));
      }

      const completedSession = await svc().executeQuestionGeneration({
        sessionId: session._id,
        userId: req.user.id,
        operation: "initial",
        useWorkerBudget: false,
      });

      return res.status(200).json(
        toSessionStatusPayload(completedSession, { includeSession: true })
      );
    } catch (err) {
      const mapped = mapControllerError(
        err,
        "Failed to retry resume question generation."
      );
      return res.status(mapped.status).json(mapped.body);
    }
  };

  // @desc    Regenerate or append personalized questions for an existing resume session
  // @route   POST /api/resume-sessions/:id/regenerate
  // @access  Private
  const regenerateResumeSessionQuestions = async (req, res) => {
    try {
      const parsed = resumeRegenerateInputSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid regeneration parameters.",
        });
      }

      const session = await SessionModel.findById(req.params.id);
      if (!session) {
        return res.status(404).json({ message: "Interview session not found." });
      }
      if (String(session.user) !== String(req.user.id)) {
        return res.status(403).json({ message: "Not authorized to modify this session." });
      }
      if (session.mode !== "resume") {
        return res.status(400).json({ message: "Regeneration endpoint is only for resume-based sessions." });
      }
      if (session.generationStatus === "queued" || session.generationStatus === "processing") {
        return res.status(409).json({
          message: "Question generation is already in progress for this session.",
          code: "GENERATION_IN_PROGRESS",
        });
      }

      const { mode, questionCount, focusAreas } = parsed.data;
      const useQueue = await isQueueReadyFn();

      if (useQueue) {
        const jobId = `resume-session-${String(session._id)}-regen-${Date.now()}`;
        session.generationStatus = "queued";
        session.generationStage = "queued";
        session.generationProgress = 0;
        session.generationJobId = jobId;
        session.generationError = { code: null, message: null };
        session.queuedAt = new Date();
        session.lastHeartbeatAt = session.queuedAt;
        await session.save();

        await enqueueJobFn({
          sessionId: session._id,
          userId: req.user.id,
          operation: "regenerate",
          mode,
          questionCount: questionCount || null,
          focusAreasOverride: focusAreas || null,
          jobId,
        });

        return res.status(202).json(toSessionStatusPayload(session));
      }

      const completedSession = await svc().executeQuestionGeneration({
        sessionId: session._id,
        userId: req.user.id,
        operation: "regenerate",
        mode,
        questionCount: questionCount || null,
        focusAreasOverride: focusAreas || null,
        useWorkerBudget: false,
      });

      return res.status(200).json(
        toSessionStatusPayload(completedSession, { includeSession: true })
      );
    } catch (err) {
      const mapped = mapControllerError(
        err,
        "Failed to regenerate personalized interview questions."
      );
      return res.status(mapped.status).json(mapped.body);
    }
  };

  return {
    createResumeSession,
    getResumeSessionStatus,
    retryResumeSession,
    regenerateResumeSessionQuestions,
  };
};

module.exports = {
  createResumeSessionController,
};
