/**
 * aiController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Validates API inputs with Zod and delegates AI generation to `aiService.js`
 * (LangChain.js multi-provider router with Gemini + Groq fallback).
 * Preserves existing Mode 1 REST response shapes and status contracts.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { getAIService } = require("../services/ai/aiService");
const { ErrorCategory } = require("../services/ai/errorClassifier");
const {
  generateQuestionsInputSchema,
  generateExplanationInputSchema,
} = require("../validators/aiSchemas");

const mapAIErrorResponse = (error, defaultMessage) => {
  const category = error?.category;

  if (category === ErrorCategory.RATE_LIMIT || error?.status === 429) {
    return {
      status: 429,
      body: {
        message: "All AI models are currently busy. Please wait a moment and try again.",
      },
    };
  }

  if (category === ErrorCategory.TIMEOUT) {
    return {
      status: 504,
      body: {
        message: "AI request timed out. Please try again.",
      },
    };
  }

  return {
    status: 500,
    body: {
      message: defaultMessage,
    },
  };
};

const createAIController = ({ aiService = null } = {}) => {
  const service = () => aiService || getAIService();

  // ── Generate interview questions ─────────────────────────────────────────────
  // @route   POST /api/ai/generate-questions
  // @access  Private
  const generateInterviewQuestions = async (req, res) => {
    try {
      const parsed = generateQuestionsInputSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Missing required fields",
        });
      }

      const data = await service().generateInterviewQuestions(parsed.data);
      return res.status(200).json(data);
    } catch (error) {
      console.error(
        JSON.stringify({
          component: "ai-controller",
          operation: "generateInterviewQuestions",
          errorCategory: error?.category || "UNKNOWN",
          statusCode: error?.statusCode || 500,
        })
      );

      const mapped = mapAIErrorResponse(
        error,
        "Failed to generate questions. Please check your AI configuration and try again."
      );
      return res.status(mapped.status).json(mapped.body);
    }
  };

  // ── Generate concept explanation ────────────────────────────────────────────
  // @route   POST /api/ai/generate-explanation
  // @access  Private
  const generateConceptExplanation = async (req, res) => {
    try {
      const parsed = generateExplanationInputSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Missing required fields",
        });
      }

      const data = await service().generateConceptExplanation(parsed.data);
      return res.status(200).json(data);
    } catch (error) {
      console.error(
        JSON.stringify({
          component: "ai-controller",
          operation: "generateConceptExplanation",
          errorCategory: error?.category || "UNKNOWN",
          statusCode: error?.statusCode || 500,
        })
      );

      const mapped = mapAIErrorResponse(
        error,
        "Failed to generate explanation. Please check your AI configuration and try again."
      );
      return res.status(mapped.status).json(mapped.body);
    }
  };

  return {
    generateInterviewQuestions,
    generateConceptExplanation,
  };
};

const defaultController = createAIController();

module.exports = {
  createAIController,
  generateInterviewQuestions: defaultController.generateInterviewQuestions,
  generateConceptExplanation: defaultController.generateConceptExplanation,
};
