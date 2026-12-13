/**
 * mockInterviewController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Authenticated HTTP controllers for Phase 6A Interactive LangGraph Mock Interviews:
 *  - POST /api/interviews
 *  - GET  /api/interviews
 *  - GET  /api/interviews/:id
 *  - POST /api/interviews/:id/answer
 *  - POST /api/interviews/:id/skip
 *  - POST /api/interviews/:id/end
 * ─────────────────────────────────────────────────────────────────────────────
 */

const {
  mockInterviewCreateSchema,
  mockInterviewAnswerSchema,
  mockInterviewActionSchema,
} = require("../validators/aiSchemas");
const { getMockInterviewService } = require("../services/interview/mockInterviewService");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");
const { ErrorCategory } = require("../services/ai/errorClassifier");

const mapInterviewError = (err, fallbackMessage) => {
  if (err instanceof ResumeProcessingError) {
    const body = {
      message: err.message,
      code: err.code,
    };
    if (err.interview) {
      body.interview = err.interview;
    }
    return { status: err.statusCode || 400, body };
  }

  if (err?.category === ErrorCategory.RATE_LIMIT || err?.status === 429) {
    return {
      status: 429,
      body: {
        message: "AI models are busy right now. Your answer is preserved—please retry in a moment.",
        code: "RATE_LIMIT",
      },
    };
  }

  if (err?.category === ErrorCategory.TIMEOUT) {
    return {
      status: 504,
      body: {
        message: "AI interviewer response timed out. Please retry.",
        code: "TIMEOUT",
      },
    };
  }

  if (err?.name === "CastError") {
    return {
      status: 400,
      body: { message: "Invalid interview identifier.", code: "INVALID_ID" },
    };
  }

  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "error",
      component: "mock-interview-controller",
      errorName: err?.name || "Error",
      code: err?.code || null,
      message: err?.message || fallbackMessage,
    })
  );

  return {
    status: 500,
    body: {
      message: err?.message || fallbackMessage,
      code: "INTERVIEW_ERROR",
    },
  };
};

const extractIdempotencyKey = (req) =>
  req.body?.idempotencyKey ||
  req.get?.("idempotency-key") ||
  req.headers?.["idempotency-key"] ||
  undefined;

const createMockInterviewController = ({ interviewService = null } = {}) => {
  const svc = () => interviewService || getMockInterviewService();

  const startInterview = async (req, res) => {
    try {
      const parsed = mockInterviewCreateSchema.safeParse({
        ...(req.body || {}),
        idempotencyKey: extractIdempotencyKey(req),
      });
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid interview configuration.",
        });
      }

      const result = await svc().startInterview({
        userId: req.user.id,
        config: parsed.data,
      });

      return res.status(result.deduplicated ? 200 : 201).json(result);
    } catch (err) {
      const mapped = mapInterviewError(err, "Failed to start interactive mock interview.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  const listInterviews = async (req, res) => {
    try {
      const interviews = await svc().listUserInterviews({ userId: req.user.id });
      return res.status(200).json({ interviews });
    } catch (err) {
      const mapped = mapInterviewError(err, "Failed to list mock interviews.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  const getInterviewById = async (req, res) => {
    try {
      const interview = await svc().getInterviewState({
        interviewId: req.params.id,
        userId: req.user.id,
      });
      return res.status(200).json({ interview });
    } catch (err) {
      const mapped = mapInterviewError(err, "Failed to retrieve mock interview.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  const submitAnswer = async (req, res) => {
    try {
      const parsed = mockInterviewAnswerSchema.safeParse({
        ...(req.body || {}),
        idempotencyKey: extractIdempotencyKey(req),
      });
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid answer submission.",
        });
      }

      const result = await svc().submitAnswer({
        interviewId: req.params.id,
        userId: req.user.id,
        answerText: parsed.data.answerText,
        idempotencyKey: parsed.data.idempotencyKey || "",
      });

      return res.status(200).json(result);
    } catch (err) {
      const mapped = mapInterviewError(err, "Failed to submit answer.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  const skipQuestion = async (req, res) => {
    try {
      const parsed = mockInterviewActionSchema.safeParse({
        idempotencyKey: extractIdempotencyKey(req),
      });
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid skip request.",
        });
      }

      const result = await svc().skipQuestion({
        interviewId: req.params.id,
        userId: req.user.id,
        idempotencyKey: parsed.data.idempotencyKey || "",
      });

      return res.status(200).json(result);
    } catch (err) {
      const mapped = mapInterviewError(err, "Failed to skip question.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  const endInterview = async (req, res) => {
    try {
      const parsed = mockInterviewActionSchema.safeParse({
        idempotencyKey: extractIdempotencyKey(req),
      });
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid end request.",
        });
      }

      const result = await svc().endInterview({
        interviewId: req.params.id,
        userId: req.user.id,
        idempotencyKey: parsed.data.idempotencyKey || "",
      });

      return res.status(200).json(result);
    } catch (err) {
      const mapped = mapInterviewError(err, "Failed to finalize mock interview.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  return {
    startInterview,
    listInterviews,
    getInterviewById,
    submitAnswer,
    skipQuestion,
    endInterview,
  };
};

module.exports = {
  createMockInterviewController,
};
