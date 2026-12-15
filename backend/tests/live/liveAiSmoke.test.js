/**
 * Opt-in Live Generative AI Provider Smoke Tests (Task 5).
 * Excluded from standard `npm test` / `npm run test:ci` so free-tier quotas
 * are never exhausted automatically.
 *
 * Run manually with: RUN_LIVE_AI_TESTS=true npm run test:live-ai
 */
const test = require("node:test");
const assert = require("node:assert/strict");

require("dotenv").config();

const RUN_LIVE = String(process.env.RUN_LIVE_AI_TESTS || "").toLowerCase() === "true";

const runMinimalDomainCheck = async (providerInstance, providerName) => {
  const { createProviderRouter } = require("../../services/ai/providerRouter");
  const { createAIService } = require("../../services/ai/aiService");
  const { createAICacheService } = require("../../services/cache/aiCacheService");
  const { questionAnswerPrompt } = require("../../prompts/interviewPrompts");
  const { interviewQuestionsOutputSchema } = require("../../validators/aiSchemas");

  const router = createProviderRouter({
    providers: { [providerName]: providerInstance },
    primaryProvider: providerName,
    fallbackProvider: providerName,
    maxRetriesPerProvider: 1,
    requestTimeoutMs: 25000,
  });

  const aiService = createAIService({
    router,
    aiCacheService: createAICacheService({ enabled: false }),
  });

  const result = await aiService.generateStructuredOutput({
    operation: "generate_interview_questions",
    userPrompt: questionAnswerPrompt("Backend Engineer", "2", "HTTP status codes", 1),
    schema: interviewQuestionsOutputSchema,
  });

  assert.ok(Array.isArray(result.data));
  assert.ok(result.data.length >= 1);
  assert.equal(typeof result.data[0].question, "string");
  assert.ok(result.data[0].question.trim().length > 5);
  assert.equal(typeof result.data[0].answer, "string");
  assert.ok(result.data[0].answer.trim().length > 5);
  return { provider: result.provider, model: result.model };
};

test(
  "Live Gemini smoke test verifies authentication, configured model availability, and Zod output",
  { skip: !RUN_LIVE || !process.env.GEMINI_API_KEY },
  async () => {
    const { createGeminiProvider } = require("../../services/ai/providers/geminiProvider");
    const meta = await runMinimalDomainCheck(createGeminiProvider(), "gemini");
    assert.equal(meta.provider, "gemini");
  }
);

test(
  "Live Groq smoke test verifies authentication, configured model availability, and Zod output",
  { skip: !RUN_LIVE || !process.env.GROQ_API_KEY },
  async () => {
    const { createGroqProvider } = require("../../services/ai/providers/groqProvider");
    const meta = await runMinimalDomainCheck(createGroqProvider(), "groq");
    assert.equal(meta.provider, "groq");
  }
);
