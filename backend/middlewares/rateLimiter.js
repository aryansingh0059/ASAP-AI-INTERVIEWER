/**
 * rateLimiter.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Distributed Redis-backed fixed-window rate limiter with atomic Lua INCR+PEXPIRE,
 * standard RateLimit-* / Retry-After headers, and explicit fallback policies.
 *
 * Failure Policy when Redis is unavailable or disabled:
 *  - Security-critical endpoints (auth: login, register, upload-image):
 *      Default: `memory-fallback` (bounded in-process window store so brute-force
 *      protection remains active in single-instance / $0 setups).
 *      Strict option: `RATE_LIMIT_AUTH_FAILURE_POLICY=fail-closed` (HTTP 503).
 *  - Ordinary / AI endpoints (generate-questions, generate-explanation, future modes):
 *      Default: `memory-fallback` (or `RATE_LIMIT_AI_FAILURE_POLICY=fail-open`)
 *      so Redis outages never block normal interview practice.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { getRedisClient } = require("../config/redis");
const { resolveReadyClient } = require("../services/cache/cacheService");

const RATE_LIMIT_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
if ttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { current, ttl }
`;

const MAX_MEMORY_ENTRIES = 10000;

const parsePositiveInt = (value, fallback, min = 1) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= min ? Math.floor(num) : fallback;
};

const extractClientIp = (req) => {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
};

const ipKeyGenerator = (req) => `ip:${extractClientIp(req)}`;

const userOrIpKeyGenerator = (req) => {
  const userId = req.user?._id || req.user?.id;
  if (userId) {
    return `user:${String(userId)}`;
  }
  return ipKeyGenerator(req);
};

/**
 * Bounded in-memory fixed-window fallback store used when Redis is unavailable
 * and failurePolicy is `memory-fallback`.
 */
const createMemoryWindowStore = (nowFn = Date.now) => {
  const store = new Map();

  const increment = (key, windowMs) => {
    const now = nowFn();
    const existing = store.get(key);

    if (!existing || existing.resetAt <= now) {
      if (store.size >= MAX_MEMORY_ENTRIES) {
        // Evict expired entries first, then oldest entry
        for (const [k, v] of store.entries()) {
          if (v.resetAt <= now) store.delete(k);
        }
        if (store.size >= MAX_MEMORY_ENTRIES) {
          const oldestKey = store.keys().next().value;
          if (oldestKey) store.delete(oldestKey);
        }
      }
      const entry = { count: 1, resetAt: now + windowMs };
      store.set(key, entry);
      return { count: 1, ttlMs: windowMs };
    }

    existing.count += 1;
    return { count: existing.count, ttlMs: Math.max(1, existing.resetAt - now) };
  };

  const clear = () => store.clear();

  return { increment, clear };
};

const consumeRedisWindow = async (client, key, windowMs) => {
  if (typeof client.eval === "function") {
    const result = await client.eval(RATE_LIMIT_LUA, 1, key, String(windowMs));
    return {
      count: Number(result[0]),
      ttlMs: Math.max(1, Number(result[1])),
    };
  }

  // Fallback for minimal mock Redis clients without eval
  const count = await client.incr(key);
  if (count === 1 && typeof client.pexpire === "function") {
    await client.pexpire(key, windowMs);
  }
  const ttlMs = typeof client.pttl === "function" ? await client.pttl(key) : windowMs;
  return { count: Number(count), ttlMs: Math.max(1, Number(ttlMs) || windowMs) };
};

const createRateLimiter = ({
  name = "default",
  windowMs = 600000,
  max = 30,
  keyGenerator = userOrIpKeyGenerator,
  failurePolicy = "memory-fallback", // "memory-fallback" | "fail-open" | "fail-closed"
  enabled = String(process.env.RATE_LIMIT_ENABLED || "true").toLowerCase() !== "false",
  redisClientProvider = () => getRedisClient(),
  memoryStore = createMemoryWindowStore(),
  message = "Too many requests. Please try again later.",
  nowFn = Date.now,
} = {}) => {
  return async (req, res, next) => {
    if (!enabled) {
      return next();
    }

    const identifier = keyGenerator(req);
    const redisKey = `asap:rl:v1:${name}:${identifier}`;

    let usage = null;

    const client = await resolveReadyClient(redisClientProvider);
    if (client) {
      try {
        usage = await consumeRedisWindow(client, redisKey, windowMs);
      } catch {
        usage = null;
      }
    }

    if (!usage) {
      if (failurePolicy === "fail-closed") {
        return res.status(503).json({
          message: "Rate limiting service temporarily unavailable. Please try again shortly.",
        });
      }
      if (failurePolicy === "fail-open") {
        return next();
      }
      // Default: memory-fallback
      usage = memoryStore.increment(redisKey, windowMs);
    }

    const remaining = Math.max(0, max - usage.count);
    const resetUnixSec = Math.ceil((nowFn() + usage.ttlMs) / 1000);
    const retryAfterSeconds = Math.max(1, Math.ceil(usage.ttlMs / 1000));

    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(resetUnixSec));

    if (usage.count > max) {
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        message,
        retryAfterSeconds,
      });
    }

    return next();
  };
};

// ── Preconfigured Endpoint Rate Limiters ──────────────────────────────────────

const authRateLimiter = createRateLimiter({
  name: "auth",
  windowMs: parsePositiveInt(process.env.RATE_LIMIT_AUTH_WINDOW_MS, 900000),
  max: parsePositiveInt(process.env.RATE_LIMIT_AUTH_MAX, 20),
  keyGenerator: ipKeyGenerator,
  failurePolicy: process.env.RATE_LIMIT_AUTH_FAILURE_POLICY || "memory-fallback",
  message: "Too many authentication attempts. Please try again later.",
});

const aiQuestionsRateLimiter = createRateLimiter({
  name: "ai-questions",
  windowMs: parsePositiveInt(process.env.RATE_LIMIT_AI_WINDOW_MS, 600000),
  max: parsePositiveInt(process.env.RATE_LIMIT_AI_QUESTIONS_MAX, 20),
  keyGenerator: userOrIpKeyGenerator,
  failurePolicy: process.env.RATE_LIMIT_AI_FAILURE_POLICY || "memory-fallback",
  message: "AI question generation rate limit exceeded. Please wait before trying again.",
});

const aiExplanationRateLimiter = createRateLimiter({
  name: "ai-explanation",
  windowMs: parsePositiveInt(process.env.RATE_LIMIT_AI_WINDOW_MS, 600000),
  max: parsePositiveInt(process.env.RATE_LIMIT_AI_EXPLAIN_MAX, 40),
  keyGenerator: userOrIpKeyGenerator,
  failurePolicy: process.env.RATE_LIMIT_AI_FAILURE_POLICY || "memory-fallback",
  message: "Concept explanation rate limit exceeded. Please wait before trying again.",
});

// Ready-to-mount limiters for Phase 3 (Resume) and Phase 4 (Voice Interviews)
const resumeRateLimiter = createRateLimiter({
  name: "resume",
  windowMs: parsePositiveInt(process.env.RATE_LIMIT_RESUME_WINDOW_MS, 900000),
  max: parsePositiveInt(process.env.RATE_LIMIT_RESUME_MAX, 10),
  keyGenerator: userOrIpKeyGenerator,
  failurePolicy: process.env.RATE_LIMIT_AI_FAILURE_POLICY || "memory-fallback",
  message: "Resume processing rate limit exceeded. Please wait before uploading again.",
});

const voiceInterviewRateLimiter = createRateLimiter({
  name: "voice-interview",
  windowMs: parsePositiveInt(process.env.RATE_LIMIT_VOICE_WINDOW_MS, 300000),
  max: parsePositiveInt(process.env.RATE_LIMIT_VOICE_MAX, 60),
  keyGenerator: userOrIpKeyGenerator,
  failurePolicy: process.env.RATE_LIMIT_AI_FAILURE_POLICY || "memory-fallback",
  message: "Voice interview turn rate limit exceeded. Please slow down slightly.",
});

module.exports = {
  RATE_LIMIT_LUA,
  extractClientIp,
  ipKeyGenerator,
  userOrIpKeyGenerator,
  createMemoryWindowStore,
  createRateLimiter,
  authRateLimiter,
  aiQuestionsRateLimiter,
  aiExplanationRateLimiter,
  resumeRateLimiter,
  voiceInterviewRateLimiter,
};
