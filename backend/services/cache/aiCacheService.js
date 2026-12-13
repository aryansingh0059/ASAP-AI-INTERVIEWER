const crypto = require("crypto");
const { createCacheService } = require("./cacheService");
const { PROMPT_VERSION } = require("../../prompts/interviewPrompts");
const { parseGeminiModels } = require("../ai/providers/geminiProvider");
const { parseGroqModels } = require("../ai/providers/groqProvider");

const CACHE_KEY_PREFIX = "asap:ai:v1:";
const DEFAULT_QUESTIONS_TTL_SEC = 86400; // 24 hours
const DEFAULT_EXPLANATION_TTL_SEC = 604800; // 7 days
const DEFAULT_LOCK_TTL_MS = 15000;
const DEFAULT_LOCK_WAIT_MS = 2500;
const DEFAULT_POLL_INTERVAL_MS = 150;

// Operations containing candidate/user PII or session state must NEVER be shared in cache.
const NON_CACHEABLE_OPERATIONS = new Set([
  "resume_analysis",
  "resume_questions",
  "voice_turn",
  "interview_evaluation",
]);

const parsePositiveInt = (value, fallback, min = 0) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= min ? Math.floor(num) : fallback;
};

const normalizeText = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const normalizeTopicList = (topics) =>
  String(topics || "")
    .split(",")
    .map((t) => normalizeText(t))
    .filter(Boolean)
    .sort()
    .join(",");

const getActiveModelSignature = (env = process.env) => ({
  primary: (env.AI_PRIMARY_PROVIDER || "gemini").trim().toLowerCase(),
  fallback: (env.AI_FALLBACK_PROVIDER || "groq").trim().toLowerCase(),
  order: (env.AI_PROVIDER_ORDER || "").trim().toLowerCase(),
  geminiModels: parseGeminiModels(env),
  groqModels: parseGroqModels(env),
});

/**
 * Build a deterministic SHA-256 cache key incorporating domain/role, stack,
 * difficulty, experience, question count, language, model config, and prompt version.
 */
const buildAICacheKey = ({
  operation,
  role = "",
  domain = "",
  topicsToFocus = "",
  techStack = "",
  experience = "",
  difficulty = "",
  numberOfQuestions = null,
  language = "en",
  question = "",
  promptVersion = PROMPT_VERSION,
  modelConfig = getActiveModelSignature(),
}) => {
  const canonical =
    operation === "concept_explanation"
      ? {
          operation,
          promptVersion,
          question: normalizeText(question),
          language: normalizeText(language || "en"),
          modelConfig,
        }
      : {
          operation,
          promptVersion,
          domain: normalizeText(domain || role),
          role: normalizeText(role),
          techStack: normalizeTopicList(techStack || topicsToFocus),
          difficulty: normalizeText(difficulty),
          experience: normalizeText(experience),
          numberOfQuestions: numberOfQuestions !== null ? Number(numberOfQuestions) : null,
          language: normalizeText(language || "en"),
          modelConfig,
        };

  const digest = crypto
    .createHash("sha256")
    .update(JSON.stringify(canonical))
    .digest("hex");

  return `${CACHE_KEY_PREFIX}${operation}:${digest}`;
};

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const defaultLogger = (level, payload) => {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: "ai-cache",
    ...payload,
  });
  if (level === "warn") console.warn(line);
  else console.log(line);
};

/**
 * Create the AI cache-aside service with single-flight coalescing,
 * distributed Redis locks, and strict Zod validation.
 */
const createAICacheService = ({
  cacheService = createCacheService(),
  enabled = String(process.env.AI_CACHE_ENABLED || "true").toLowerCase() !== "false",
  questionsTtlSec = parsePositiveInt(
    process.env.AI_CACHE_QUESTIONS_TTL_SEC,
    DEFAULT_QUESTIONS_TTL_SEC,
    1
  ),
  explanationTtlSec = parsePositiveInt(
    process.env.AI_CACHE_EXPLANATION_TTL_SEC,
    DEFAULT_EXPLANATION_TTL_SEC,
    1
  ),
  lockTtlMs = parsePositiveInt(process.env.AI_CACHE_LOCK_TTL_MS, DEFAULT_LOCK_TTL_MS, 500),
  lockWaitMs = parsePositiveInt(process.env.AI_CACHE_LOCK_WAIT_MS, DEFAULT_LOCK_WAIT_MS, 0),
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  sleepFn = defaultSleep,
  nowFn = Date.now,
  logger = defaultLogger,
} = {}) => {
  const inFlightRequests = new Map();

  const getTtlForOperation = (operation, explicitTtl) => {
    if (Number.isFinite(explicitTtl) && explicitTtl > 0) return explicitTtl;
    return operation === "concept_explanation" ? explanationTtlSec : questionsTtlSec;
  };

  const generateWithLockAndCache = async ({
    cacheKey,
    operation,
    schema,
    bypassCache,
    ttlSeconds,
    generatorFn,
  }) => {
    const lockKey = `${cacheKey}:lock`;
    let lock = { acquired: false, token: null, skipped: true };

    if (!bypassCache) {
      lock = await cacheService.acquireLock(lockKey, lockTtlMs);

      // Another instance currently holds the lock -> wait briefly for it to populate cache
      if (!lock.acquired && !lock.skipped && lockWaitMs > 0) {
        const waitUntil = nowFn() + lockWaitMs;
        while (nowFn() < waitUntil) {
          await sleepFn(pollIntervalMs);
          const polled = await cacheService.getJson(cacheKey, {
            validatorFn: (val) => schema.parse(val),
          });
          if (polled.hit) {
            logger("info", { event: "ai_cache_hit_after_lock_wait", operation, cacheKey });
            return { data: polled.value, cacheStatus: "HIT_AFTER_WAIT" };
          }
        }
      }
    }

    try {
      const rawData = await generatorFn();
      // Strictly validate before writing to cache so corrupted AI data is never cached
      const validated = schema.parse(rawData);
      await cacheService.setJson(cacheKey, validated, { ttlSeconds });
      logger("info", {
        event: bypassCache ? "ai_cache_refreshed" : "ai_cache_populated",
        operation,
        cacheKey,
        ttlSeconds,
      });
      return {
        data: validated,
        cacheStatus: bypassCache ? "BYPASSED" : "MISS",
      };
    } finally {
      if (lock.acquired && lock.token) {
        await cacheService.releaseLock(lockKey, lock.token);
      }
    }
  };

  const getOrGenerate = async ({
    operation,
    keyParams,
    schema,
    bypassCache = false,
    cacheable = true,
    ttlSeconds = null,
    generatorFn,
  }) => {
    if (!enabled || !cacheable || NON_CACHEABLE_OPERATIONS.has(operation)) {
      const data = await generatorFn();
      const validated = schema.parse(data);
      return { data: validated, cacheStatus: "DISABLED" };
    }

    const cacheKey = buildAICacheKey({ operation, ...keyParams });
    const resolvedTtl = getTtlForOperation(operation, ttlSeconds);

    if (!bypassCache) {
      const cached = await cacheService.getJson(cacheKey, {
        validatorFn: (val) => schema.parse(val),
      });
      if (cached.hit) {
        logger("info", { event: "ai_cache_hit", operation, cacheKey });
        return { data: cached.value, cacheStatus: "HIT" };
      }

      // Single-flight coalescing for identical concurrent misses in this process
      if (inFlightRequests.has(cacheKey)) {
        logger("info", { event: "ai_cache_coalesced", operation, cacheKey });
        const shared = await inFlightRequests.get(cacheKey);
        return { data: shared.data, cacheStatus: "COALESCED" };
      }
    }

    const executionPromise = generateWithLockAndCache({
      cacheKey,
      operation,
      schema,
      bypassCache,
      ttlSeconds: resolvedTtl,
      generatorFn,
    });

    if (!bypassCache) {
      inFlightRequests.set(cacheKey, executionPromise);
    }

    try {
      return await executionPromise;
    } finally {
      if (!bypassCache) {
        inFlightRequests.delete(cacheKey);
      }
    }
  };

  const invalidateQuestionsCache = async (keyParams) => {
    const cacheKey = buildAICacheKey({
      operation: "interview_questions",
      ...keyParams,
    });
    return cacheService.del(cacheKey);
  };

  const invalidateExplanationCache = async (keyParams) => {
    const cacheKey = buildAICacheKey({
      operation: "concept_explanation",
      ...keyParams,
    });
    return cacheService.del(cacheKey);
  };

  const invalidateAllAICache = async () => cacheService.delByPrefix(CACHE_KEY_PREFIX);

  return {
    getOrGenerate,
    invalidateQuestionsCache,
    invalidateExplanationCache,
    invalidateAllAICache,
  };
};

module.exports = {
  CACHE_KEY_PREFIX,
  NON_CACHEABLE_OPERATIONS,
  buildAICacheKey,
  getActiveModelSignature,
  createAICacheService,
};
