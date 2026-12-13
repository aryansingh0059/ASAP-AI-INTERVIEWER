const { createGeminiProvider } = require("./providers/geminiProvider");
const { createGroqProvider } = require("./providers/groqProvider");
const { createProviderRouter } = require("./providerRouter");
const { validateStructuredResponse } = require("./responseValidator");
const { createAICacheService } = require("../cache/aiCacheService");
const {
  interviewQuestionsOutputSchema,
  conceptExplanationOutputSchema,
} = require("../../validators/aiSchemas");
const {
  questionAnswerPrompt,
  conceptExplainPrompt,
} = require("../../prompts/interviewPrompts");

const DEFAULT_JSON_SYSTEM_PROMPT =
  "You are a precise technical interview assistant. Follow instructions strictly and return only valid JSON when JSON is requested.";

/**
 * Create a provider-independent AI service instance.
 * Accepts injectable `router` and `aiCacheService` for deterministic unit testing.
 */
const createAIService = ({ router = null, aiCacheService = null } = {}) => {
  const getRouter = () => {
    if (router) return router;
    const providers = {
      gemini: createGeminiProvider(),
      groq: createGroqProvider(),
    };
    return createProviderRouter({ providers });
  };

  let defaultCacheService = aiCacheService;
  const getCacheService = () => {
    if (!defaultCacheService) {
      defaultCacheService = createAICacheService();
    }
    return defaultCacheService;
  };

  const generateText = async ({
    operation = "generate_text",
    systemPrompt = "",
    userPrompt,
    overrideOrder = null,
  }) => {
    const result = await getRouter().execute({
      operation,
      systemPrompt,
      userPrompt,
      overrideOrder,
    });
    return result.text;
  };

  const generateStructuredOutput = async ({
    operation = "generate_structured_output",
    systemPrompt = DEFAULT_JSON_SYSTEM_PROMPT,
    userPrompt,
    schema,
    overrideOrder = null,
  }) => {
    const result = await getRouter().execute({
      operation,
      systemPrompt,
      userPrompt,
      overrideOrder,
      validateFn: (rawText, meta) => validateStructuredResponse(rawText, schema, meta),
    });
    return result;
  };

  const generateInterviewQuestions = async ({
    role,
    experience,
    topicsToFocus,
    numberOfQuestions,
    difficulty = "",
    language = "en",
    fresh = false,
    bypassCache = false,
  }) => {
    const userPrompt = questionAnswerPrompt(
      role,
      experience,
      topicsToFocus,
      numberOfQuestions
    );

    const { data } = await getCacheService().getOrGenerate({
      operation: "interview_questions",
      keyParams: {
        role,
        topicsToFocus,
        experience,
        difficulty,
        numberOfQuestions,
        language,
      },
      schema: interviewQuestionsOutputSchema,
      bypassCache: Boolean(fresh || bypassCache),
      cacheable: true,
      generatorFn: async () => {
        const result = await generateStructuredOutput({
          operation: "generate_interview_questions",
          userPrompt,
          schema: interviewQuestionsOutputSchema,
        });
        return result.data;
      },
    });

    return data;
  };

  const generateConceptExplanation = async ({
    question,
    language = "en",
    fresh = false,
    bypassCache = false,
  }) => {
    const userPrompt = conceptExplainPrompt(question);

    const { data } = await getCacheService().getOrGenerate({
      operation: "concept_explanation",
      keyParams: {
        question,
        language,
      },
      schema: conceptExplanationOutputSchema,
      bypassCache: Boolean(fresh || bypassCache),
      cacheable: true,
      generatorFn: async () => {
        const result = await generateStructuredOutput({
          operation: "generate_concept_explanation",
          userPrompt,
          schema: conceptExplanationOutputSchema,
        });
        return result.data;
      },
    });

    return data;
  };

  return {
    generateText,
    generateStructuredOutput,
    generateInterviewQuestions,
    generateConceptExplanation,
  };
};

// Lazy default singleton so env changes in tests or imports behave cleanly
let defaultInstance = null;
const getAIService = () => {
  if (!defaultInstance) {
    defaultInstance = createAIService();
  }
  return defaultInstance;
};

module.exports = {
  DEFAULT_JSON_SYSTEM_PROMPT,
  createAIService,
  getAIService,
};
