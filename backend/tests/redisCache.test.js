const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildBaseRedisOptions,
  isRedisConfigured,
  getQueueRedisConfig,
  checkRedisHealth,
} = require("../config/redis");
const { createCacheService } = require("../services/cache/cacheService");
const {
  buildAICacheKey,
  createAICacheService,
  NON_CACHEABLE_OPERATIONS,
} = require("../services/cache/aiCacheService");
const { createAIService } = require("../services/ai/aiService");
const { interviewQuestionsOutputSchema } = require("../validators/aiSchemas");

/**
 * In-memory fake Redis implementing get/set(EX|PX|NX)/del/scan/eval/ping
 * with virtual clock support for deterministic TTL & lock tests.
 */
const createFakeRedis = ({ nowFn = () => Date.now(), failAll = false } = {}) => {
  const store = new Map(); // key -> { value, expiresAt: number | null }

  const purgeIfExpired = (key) => {
    const entry = store.get(key);
    if (entry && entry.expiresAt !== null && nowFn() >= entry.expiresAt) {
      store.delete(key);
      return null;
    }
    return entry || null;
  };

  const throwIfDown = () => {
    if (failAll) {
      const err = new Error("Connection is closed.");
      err.code = "ECONNREFUSED";
      throw err;
    }
  };

  return {
    status: failAll ? "reconnecting" : "ready",
    options: { tls: false },
    _store: store,
    ping: async () => {
      throwIfDown();
      return "PONG";
    },
    get: async (key) => {
      throwIfDown();
      const entry = purgeIfExpired(key);
      return entry ? entry.value : null;
    },
    set: async (key, value, ...args) => {
      throwIfDown();
      let ttlMs = null;
      let onlyIfAbsent = false;

      for (let i = 0; i < args.length; i += 1) {
        const flag = String(args[i]).toUpperCase();
        if (flag === "EX") {
          ttlMs = Number(args[i + 1]) * 1000;
          i += 1;
        } else if (flag === "PX") {
          ttlMs = Number(args[i + 1]);
          i += 1;
        } else if (flag === "NX") {
          onlyIfAbsent = true;
        }
      }

      const existing = purgeIfExpired(key);
      if (onlyIfAbsent && existing) {
        return null;
      }

      store.set(key, {
        value: String(value),
        expiresAt: ttlMs !== null ? nowFn() + ttlMs : null,
      });
      return "OK";
    },
    del: async (...keys) => {
      throwIfDown();
      let count = 0;
      for (const k of keys) {
        if (store.delete(k)) count += 1;
      }
      return count;
    },
    scan: async (_cursor, _matchFlag, pattern) => {
      throwIfDown();
      const prefix = pattern.replace(/\*$/, "");
      const matched = [];
      for (const key of store.keys()) {
        if (purgeIfExpired(key) && key.startsWith(prefix)) {
          matched.push(key);
        }
      }
      return ["0", matched];
    },
    eval: async (_script, _numKeys, key, expectedToken) => {
      throwIfDown();
      const entry = purgeIfExpired(key);
      if (entry && entry.value === expectedToken) {
        store.delete(key);
        return 1;
      }
      return 0;
    },
  };
};

test("Redis config parses local/TLS URLs and keeps queue options BullMQ-compatible", async () => {
  assert.equal(isRedisConfigured({ REDIS_ENABLED: "false", REDIS_URL: "redis://127.0.0.1:6379" }), false);
  assert.equal(isRedisConfigured({}), false);
  assert.equal(isRedisConfigured({ REDIS_URL: "redis://127.0.0.1:6379" }), true);

  const appOpts = buildBaseRedisOptions(
    { REDIS_URL: "rediss://default:secret@free-redis.example.com:6380" },
    { forQueue: false }
  );
  assert.equal(appOpts.host, "free-redis.example.com");
  assert.equal(appOpts.port, 6380);
  assert.equal(appOpts.maxRetriesPerRequest, 1);
  assert.equal(appOpts.enableOfflineQueue, false);
  assert.ok(appOpts.tls && appOpts.tls.rejectUnauthorized === true);

  const queueOpts = getQueueRedisConfig({ REDIS_URL: "redis://127.0.0.1:6379" });
  assert.equal(queueOpts.maxRetriesPerRequest, null);
  assert.equal(queueOpts.enableReadyCheck, false);
  assert.equal(queueOpts.enableOfflineQueue, true);

  const disabledHealth = await checkRedisHealth({ env: {} });
  assert.equal(disabledHealth.status, "disabled");

  const healthy = await checkRedisHealth({
    client: createFakeRedis(),
    env: { REDIS_URL: "redis://127.0.0.1:6379" },
  });
  assert.equal(healthy.status, "healthy");
  assert.equal(healthy.ready, true);

  const unhealthy = await checkRedisHealth({
    client: createFakeRedis({ failAll: true }),
    env: { REDIS_URL: "redis://127.0.0.1:6379" },
  });
  assert.equal(unhealthy.status, "unhealthy");
});

test("Cache hit, miss, TTL expiration, and fresh regeneration work end-to-end", async () => {
  let fakeNow = 1000;
  const fakeRedis = createFakeRedis({ nowFn: () => fakeNow });
  const cacheService = createCacheService({
    redisClientProvider: () => fakeRedis,
    logger: () => {},
  });
  const aiCacheService = createAICacheService({
    cacheService,
    questionsTtlSec: 60,
    nowFn: () => fakeNow,
    logger: () => {},
  });

  let generationCount = 0;
  const router = {
    execute: async () => {
      generationCount += 1;
      const data = [{ question: `Q${generationCount}?`, answer: `A${generationCount}.` }];
      return { text: JSON.stringify(data), data, provider: "gemini", model: "gemini-2.5-flash-lite" };
    },
  };
  const aiService = createAIService({ router, aiCacheService });

  const params = {
    role: "Backend Engineer",
    experience: "2",
    topicsToFocus: "Node.js, Redis",
    numberOfQuestions: 1,
  };

  // 1. Cache miss -> generates Q1
  const first = await aiService.generateInterviewQuestions(params);
  assert.equal(first[0].question, "Q1?");
  assert.equal(generationCount, 1);

  // 2. Cache hit -> returns Q1 without calling AI
  const second = await aiService.generateInterviewQuestions(params);
  assert.equal(second[0].question, "Q1?");
  assert.equal(generationCount, 1);

  // 3. Explicit fresh bypass -> calls AI (Q2) and updates cache
  const refreshed = await aiService.generateInterviewQuestions({ ...params, fresh: true });
  assert.equal(refreshed[0].question, "Q2?");
  assert.equal(generationCount, 2);

  // 4. Subsequent normal call gets refreshed Q2
  const afterRefresh = await aiService.generateInterviewQuestions(params);
  assert.equal(afterRefresh[0].question, "Q2?");
  assert.equal(generationCount, 2);

  // 5. Advance clock past TTL (60s) -> expires and regenerates Q3
  fakeNow += 61000;
  const afterExpire = await aiService.generateInterviewQuestions(params);
  assert.equal(afterExpire[0].question, "Q3?");
  assert.equal(generationCount, 3);
});

test("Deterministic keys normalize formatting and refuse caching user-scoped operations", async () => {
  const keyA = buildAICacheKey({
    operation: "interview_questions",
    role: " Frontend Developer ",
    topicsToFocus: "React, TypeScript",
    experience: "3",
    numberOfQuestions: 10,
  });
  const keyB = buildAICacheKey({
    operation: "interview_questions",
    role: "frontend   developer",
    topicsToFocus: "typescript, react",
    experience: "3",
    numberOfQuestions: "10",
  });
  const keyDifferentPrompt = buildAICacheKey({
    operation: "interview_questions",
    role: "Frontend Developer",
    topicsToFocus: "React, TypeScript",
    experience: "3",
    numberOfQuestions: 10,
    promptVersion: "v2",
  });

  assert.equal(keyA, keyB);
  assert.notEqual(keyA, keyDifferentPrompt);

  // Non-cacheable operations (resume / voice) must never read or write Redis
  const fakeRedis = createFakeRedis();
  const cacheService = createCacheService({
    redisClientProvider: () => fakeRedis,
    logger: () => {},
  });
  const aiCacheService = createAICacheService({ cacheService, logger: () => {} });

  let calls = 0;
  for (const op of NON_CACHEABLE_OPERATIONS) {
    await aiCacheService.getOrGenerate({
      operation: op,
      keyParams: { role: "Engineer" },
      schema: interviewQuestionsOutputSchema,
      generatorFn: async () => {
        calls += 1;
        return [{ question: `Private ${calls}`, answer: "Secret" }];
      },
    });
  }
  assert.equal(calls, NON_CACHEABLE_OPERATIONS.size);
  assert.equal(fakeRedis._store.size, 0);
});

test("Invalid cached JSON or schema mismatch is purged and regenerated; invalid AI output is never cached", async () => {
  const fakeRedis = createFakeRedis();
  const cacheService = createCacheService({
    redisClientProvider: () => fakeRedis,
    logger: () => {},
  });
  const aiCacheService = createAICacheService({ cacheService, logger: () => {} });

  const keyParams = {
    role: "Data Engineer",
    topicsToFocus: "SQL",
    experience: "2",
    numberOfQuestions: 1,
  };
  const cacheKey = buildAICacheKey({ operation: "interview_questions", ...keyParams });

  // Case A: Corrupted JSON in Redis
  await fakeRedis.set(cacheKey, "{not-valid-json");
  const fromCorrupted = await aiCacheService.getOrGenerate({
    operation: "interview_questions",
    keyParams,
    schema: interviewQuestionsOutputSchema,
    generatorFn: async () => [{ question: "Recovered?", answer: "Yes." }],
  });
  assert.equal(fromCorrupted.data[0].question, "Recovered?");

  // Case B: Schema-invalid object in Redis
  await fakeRedis.set(cacheKey, JSON.stringify([{ question: "Missing answer" }]));
  const fromBadShape = await aiCacheService.getOrGenerate({
    operation: "interview_questions",
    keyParams,
    schema: interviewQuestionsOutputSchema,
    generatorFn: async () => [{ question: "Revalidated?", answer: "Yes." }],
  });
  assert.equal(fromBadShape.data[0].question, "Revalidated?");

  // Case C: Invalid AI generator output must throw and leave cache empty
  await aiCacheService.invalidateQuestionsCache(keyParams);
  await assert.rejects(() =>
    aiCacheService.getOrGenerate({
      operation: "interview_questions",
      keyParams,
      schema: interviewQuestionsOutputSchema,
      generatorFn: async () => [{ wrongField: "bad" }],
    })
  );
  assert.equal(await fakeRedis.get(cacheKey), null);
});

test("AI generation continues seamlessly when Redis is down (fail-open)", async () => {
  const downRedis = createFakeRedis({ failAll: true });
  const cacheService = createCacheService({
    redisClientProvider: () => downRedis,
    logger: () => {},
  });
  const aiCacheService = createAICacheService({ cacheService, logger: () => {} });

  let calls = 0;
  const aiService = createAIService({
    router: {
      execute: async () => {
        calls += 1;
        const data = { title: "Fail-Open", explanation: "Worked without Redis." };
        return { text: JSON.stringify(data), data, provider: "gemini", model: "gemini-2.5-flash-lite" };
      },
    },
    aiCacheService,
  });

  const result = await aiService.generateConceptExplanation({ question: "What is fail-open?" });
  assert.equal(result.title, "Fail-Open");
  assert.equal(calls, 1);
});

test("Concurrent identical requests coalesce in-flight and avoid stampede regeneration", async () => {
  const fakeRedis = createFakeRedis();
  const cacheService = createCacheService({
    redisClientProvider: () => fakeRedis,
    logger: () => {},
  });
  const aiCacheService = createAICacheService({ cacheService, logger: () => {} });

  let calls = 0;
  const aiService = createAIService({
    router: {
      execute: async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 30));
        const data = [{ question: "Concurrent Q?", answer: "Single LLM execution." }];
        return { text: JSON.stringify(data), data, provider: "gemini", model: "gemini-2.5-flash-lite" };
      },
    },
    aiCacheService,
  });

  const params = {
    role: "System Architect",
    experience: "5",
    topicsToFocus: "Caching",
    numberOfQuestions: 1,
  };

  const results = await Promise.all([
    aiService.generateInterviewQuestions(params),
    aiService.generateInterviewQuestions(params),
    aiService.generateInterviewQuestions(params),
    aiService.generateInterviewQuestions(params),
  ]);

  assert.equal(calls, 1);
  for (const r of results) {
    assert.equal(r[0].question, "Concurrent Q?");
  }
});

test("Cache invalidation removes targeted and prefixed keys", async () => {
  const fakeRedis = createFakeRedis();
  const cacheService = createCacheService({
    redisClientProvider: () => fakeRedis,
    logger: () => {},
  });
  const aiCacheService = createAICacheService({ cacheService, logger: () => {} });

  const qParams = { role: "Backend", topicsToFocus: "Express", experience: "2", numberOfQuestions: 1 };
  const eParams = { question: "What is middleware?" };

  let qCalls = 0;
  let eCalls = 0;

  await aiCacheService.getOrGenerate({
    operation: "interview_questions",
    keyParams: qParams,
    schema: interviewQuestionsOutputSchema,
    generatorFn: async () => {
      qCalls += 1;
      return [{ question: `Q${qCalls}`, answer: "Ans" }];
    },
  });

  await aiCacheService.getOrGenerate({
    operation: "concept_explanation",
    keyParams: eParams,
    schema: require("../validators/aiSchemas").conceptExplanationOutputSchema,
    generatorFn: async () => {
      eCalls += 1;
      return { title: `T${eCalls}`, explanation: "Exp" };
    },
  });

  await aiCacheService.invalidateQuestionsCache(qParams);
  const qAfter = await aiCacheService.getOrGenerate({
    operation: "interview_questions",
    keyParams: qParams,
    schema: interviewQuestionsOutputSchema,
    generatorFn: async () => {
      qCalls += 1;
      return [{ question: `Q${qCalls}`, answer: "Ans" }];
    },
  });
  assert.equal(qCalls, 2);
  assert.equal(qAfter.data[0].question, "Q2");

  const deletedAll = await aiCacheService.invalidateAllAICache();
  assert.ok(deletedAll >= 2);
});
