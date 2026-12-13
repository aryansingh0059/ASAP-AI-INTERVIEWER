const test = require("node:test");
const assert = require("node:assert/strict");

const { createGeminiProvider } = require("../services/ai/providers/geminiProvider");
const { createGroqProvider } = require("../services/ai/providers/groqProvider");
const { createProviderRouter, computeBackoffMs } = require("../services/ai/providerRouter");
const { createAIService } = require("../services/ai/aiService");
const { createAICacheService } = require("../services/cache/aiCacheService");
const { ErrorCategory } = require("../services/ai/errorClassifier");

const noopSleep = async () => {};
const disabledCache = createAICacheService({ enabled: false });

test("Gemini provider succeeds, forces maxRetries=0, and rotates models round-robin", async () => {
  const invokedConfigs = [];
  const gemini = createGeminiProvider({
    apiKey: "test-gemini-key",
    models: ["gemini-2.5-flash-lite", "gemini-2.5-flash"],
    modelFactory: (config) => {
      invokedConfigs.push(config);
      return {
        invoke: async () => ({
          content: JSON.stringify([
            { question: "What is event loop?", answer: "Single-threaded async loop." },
          ]),
        }),
      };
    },
  });

  const router = createProviderRouter({
    providers: { gemini },
    primaryProvider: "gemini",
    fallbackProvider: "none",
    sleepFn: noopSleep,
    logger: () => {},
  });
  const aiService = createAIService({ router, aiCacheService: disabledCache });

  const first = await aiService.generateInterviewQuestions({
    role: "Backend Engineer",
    experience: "2",
    topicsToFocus: "Node.js",
    numberOfQuestions: 1,
  });
  const second = await aiService.generateInterviewQuestions({
    role: "Backend Engineer",
    experience: "2",
    topicsToFocus: "Node.js",
    numberOfQuestions: 1,
  });

  assert.equal(first.length, 1);
  assert.equal(first[0].question, "What is event loop?");
  assert.equal(second.length, 1);
  assert.equal(invokedConfigs[0].maxRetries, 0);
  assert.equal(invokedConfigs[0].model, "gemini-2.5-flash-lite");
  assert.equal(invokedConfigs[1].model, "gemini-2.5-flash");
});

test("Groq provider succeeds with LangChain ChatGroq interface and maxRetries=0", async () => {
  const invokedConfigs = [];
  const groq = createGroqProvider({
    apiKey: "test-groq-key",
    models: ["llama-3.3-70b-versatile"],
    modelFactory: (config) => {
      invokedConfigs.push(config);
      return {
        invoke: async () => ({
          content: JSON.stringify({
            title: "Closures in JavaScript",
            explanation: "A closure captures variables from its lexical scope.",
          }),
        }),
      };
    },
  });

  const router = createProviderRouter({
    providers: { groq },
    primaryProvider: "groq",
    fallbackProvider: "none",
    sleepFn: noopSleep,
    logger: () => {},
  });
  const aiService = createAIService({ router, aiCacheService: disabledCache });

  const explanation = await aiService.generateConceptExplanation({
    question: "Explain closures in JavaScript.",
  });

  assert.equal(invokedConfigs[0].maxRetries, 0);
  assert.equal(invokedConfigs[0].model, "llama-3.3-70b-versatile");
  assert.equal(explanation.title, "Closures in JavaScript");
  assert.match(explanation.explanation, /lexical scope/);
});

test("Rate-limit (429) rotates Gemini model with bounded exponential backoff + jitter and succeeds", async () => {
  const sleepDelays = [];
  const modelsUsed = [];
  let callCount = 0;

  const gemini = createGeminiProvider({
    apiKey: "test-gemini-key",
    models: ["gemini-2.5-flash-lite", "gemini-2.5-flash"],
    modelFactory: (config) => ({
      invoke: async () => {
        callCount += 1;
        modelsUsed.push(config.model);
        if (callCount === 1) {
          const err = new Error("429 RESOURCE_EXHAUSTED quota exceeded");
          err.status = 429;
          throw err;
        }
        return {
          content: JSON.stringify([
            { question: "Explain Promise.all", answer: "Runs promises concurrently." },
          ]),
        };
      },
    }),
  });

  const router = createProviderRouter({
    providers: { gemini },
    primaryProvider: "gemini",
    fallbackProvider: "none",
    maxRetriesPerProvider: 2,
    baseBackoffMs: 100,
    maxBackoffMs: 1000,
    randomFn: () => 0.5,
    sleepFn: async (ms) => sleepDelays.push(ms),
    logger: () => {},
  });
  const aiService = createAIService({ router, aiCacheService: disabledCache });

  const questions = await aiService.generateInterviewQuestions({
    role: "Frontend Developer",
    experience: 3,
    topicsToFocus: "JavaScript",
    numberOfQuestions: 1,
  });

  assert.equal(questions.length, 1);
  assert.deepEqual(modelsUsed, ["gemini-2.5-flash-lite", "gemini-2.5-flash"]);
  assert.equal(sleepDelays.length, 1);
  assert.equal(sleepDelays[0], computeBackoffMs(0, { baseDelayMs: 100, maxBackoffMs: 1000, randomFn: () => 0.5 }));
});

test("Primary provider transient failures fall back to secondary provider and emit safe structured logs", async () => {
  const logs = [];
  let geminiAttempts = 0;
  let groqAttempts = 0;

  const gemini = createGeminiProvider({
    apiKey: "test-gemini-key",
    models: ["gemini-2.5-flash-lite"],
    modelFactory: () => ({
      invoke: async () => {
        geminiAttempts += 1;
        const err = new Error("503 Service Unavailable");
        err.status = 503;
        throw err;
      },
    }),
  });

  const groq = createGroqProvider({
    apiKey: "test-groq-key",
    models: ["llama-3.3-70b-versatile"],
    modelFactory: () => ({
      invoke: async () => {
        groqAttempts += 1;
        return {
          content: '```json\n{"title":"Indexes","explanation":"Indexes speed up lookups."}\n```',
        };
      },
    }),
  });

  const router = createProviderRouter({
    providers: { gemini, groq },
    primaryProvider: "gemini",
    fallbackProvider: "groq",
    maxRetriesPerProvider: 1,
    sleepFn: noopSleep,
    logger: (level, payload) => logs.push({ level, ...payload }),
  });
  const aiService = createAIService({ router, aiCacheService: disabledCache });

  const secretQuestion = "CONFIDENTIAL_RESUME_TOKEN_XYZ Explain database indexes";
  const result = await aiService.generateConceptExplanation({ question: secretQuestion });

  assert.equal(geminiAttempts, 2); // 1 initial + 1 retry
  assert.equal(groqAttempts, 1);
  assert.equal(result.title, "Indexes");

  const serializedLogs = JSON.stringify(logs);
  assert.ok(!serializedLogs.includes("CONFIDENTIAL_RESUME_TOKEN_XYZ"));
  assert.ok(!serializedLogs.includes("test-gemini-key"));
  assert.ok(logs.some((l) => l.event === "ai_provider_fallback" && l.fallbackFrom === "gemini" && l.provider === "groq"));
  assert.ok(logs.some((l) => l.event === "ai_request_succeeded" && l.provider === "groq"));
});

test("Permanent auth/config error (401) is NOT retried on same provider and immediately falls back", async () => {
  let geminiAttempts = 0;
  let groqAttempts = 0;

  const gemini = createGeminiProvider({
    apiKey: "bad-key",
    models: ["gemini-2.5-flash-lite", "gemini-2.5-flash"],
    modelFactory: () => ({
      invoke: async () => {
        geminiAttempts += 1;
        const err = new Error("401 API_KEY_INVALID");
        err.status = 401;
        throw err;
      },
    }),
  });

  const groq = createGroqProvider({
    apiKey: "valid-groq-key",
    models: ["llama-3.3-70b-versatile"],
    modelFactory: () => ({
      invoke: async () => {
        groqAttempts += 1;
        return {
          content: JSON.stringify([{ question: "Q1?", answer: "A1." }]),
        };
      },
    }),
  });

  const router = createProviderRouter({
    providers: { gemini, groq },
    primaryProvider: "gemini",
    fallbackProvider: "groq",
    maxRetriesPerProvider: 3,
    sleepFn: noopSleep,
    logger: () => {},
  });
  const aiService = createAIService({ router, aiCacheService: disabledCache });

  const result = await aiService.generateInterviewQuestions({
    role: "Fullstack",
    experience: "1",
    topicsToFocus: "React",
    numberOfQuestions: 1,
  });

  assert.equal(geminiAttempts, 1); // Fast-fail, zero retries on invalid auth
  assert.equal(groqAttempts, 1);
  assert.equal(result[0].question, "Q1?");
});

test("All providers failing exhausts bounded retries and rejects cleanly", async () => {
  let geminiAttempts = 0;
  let groqAttempts = 0;

  const gemini = createGeminiProvider({
    apiKey: "test-gemini-key",
    models: ["gemini-2.5-flash-lite"],
    modelFactory: () => ({
      invoke: async () => {
        geminiAttempts += 1;
        const err = new Error("429 Too Many Requests");
        err.status = 429;
        throw err;
      },
    }),
  });

  const groq = createGroqProvider({
    apiKey: "test-groq-key",
    models: ["llama-3.3-70b-versatile"],
    modelFactory: () => ({
      invoke: async () => {
        groqAttempts += 1;
        const err = new Error("429 Rate limit reached");
        err.status = 429;
        throw err;
      },
    }),
  });

  const router = createProviderRouter({
    providers: { gemini, groq },
    primaryProvider: "gemini",
    fallbackProvider: "groq",
    maxRetriesPerProvider: 1,
    sleepFn: noopSleep,
    logger: () => {},
  });
  const aiService = createAIService({ router, aiCacheService: disabledCache });

  await assert.rejects(
    () =>
      aiService.generateInterviewQuestions({
        role: "DevOps",
        experience: "4",
        topicsToFocus: "Docker",
        numberOfQuestions: 2,
      }),
    (err) => err.category === ErrorCategory.RATE_LIMIT && err.statusCode === 429
  );

  assert.equal(geminiAttempts, 2);
  assert.equal(groqAttempts, 2);
});

test("Invalid structured output (malformed JSON and Zod schema mismatch) is rejected", async () => {
  const geminiMalformed = createGeminiProvider({
    apiKey: "test-gemini-key",
    models: ["gemini-2.5-flash-lite"],
    modelFactory: () => ({
      invoke: async () => ({ content: "Here are some tips without JSON formatting." }),
    }),
  });

  const groqWrongShape = createGroqProvider({
    apiKey: "test-groq-key",
    models: ["llama-3.3-70b-versatile"],
    modelFactory: () => ({
      invoke: async () => ({
        content: JSON.stringify([{ question: "Missing answer field" }]),
      }),
    }),
  });

  const router = createProviderRouter({
    providers: { gemini: geminiMalformed, groq: groqWrongShape },
    primaryProvider: "gemini",
    fallbackProvider: "groq",
    maxRetriesPerProvider: 0,
    sleepFn: noopSleep,
    logger: () => {},
  });
  const aiService = createAIService({ router, aiCacheService: disabledCache });

  await assert.rejects(
    () =>
      aiService.generateInterviewQuestions({
        role: "QA",
        experience: "2",
        topicsToFocus: "Testing",
        numberOfQuestions: 1,
      }),
    (err) => err.category === ErrorCategory.INVALID_OUTPUT
  );
});

test("Timeout handling aborts stalled provider attempts and honors request deadline", async () => {
  let receivedAbortedSignal = false;

  const slowGemini = createGeminiProvider({
    apiKey: "test-gemini-key",
    models: ["gemini-2.5-flash-lite"],
    modelFactory: () => ({
      invoke: (_messages, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => {
            receivedAbortedSignal = true;
            reject(options.signal.reason || new Error("Aborted"));
          });
        }),
    }),
  });

  const router = createProviderRouter({
    providers: { gemini: slowGemini },
    primaryProvider: "gemini",
    fallbackProvider: "none",
    attemptTimeoutMs: 40,
    requestTimeoutMs: 70,
    maxRetriesPerProvider: 2,
    baseBackoffMs: 25,
    sleepFn: (ms) => new Promise((r) => setTimeout(r, ms)),
    logger: () => {},
  });
  const aiService = createAIService({ router, aiCacheService: disabledCache });

  await assert.rejects(
    () =>
      aiService.generateConceptExplanation({
        question: "Explain TCP handshake",
      }),
    (err) => err.category === ErrorCategory.TIMEOUT && err.statusCode === 504
  );

  assert.equal(receivedAbortedSignal, true);
});
