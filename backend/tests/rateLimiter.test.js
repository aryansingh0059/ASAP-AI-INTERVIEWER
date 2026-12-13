const test = require("node:test");
const assert = require("node:assert/strict");

const {
  createRateLimiter,
  createMemoryWindowStore,
  ipKeyGenerator,
  userOrIpKeyGenerator,
} = require("../middlewares/rateLimiter");

const createMockRes = () => ({
  statusCode: 200,
  headers: {},
  body: null,
  setHeader(key, value) {
    this.headers[key] = value;
  },
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

const createRateRedisMock = (nowFn) => {
  const counters = new Map();
  return {
    status: "ready",
    eval: async (_lua, _numKeys, key, windowMsStr) => {
      const windowMs = Number(windowMsStr);
      const now = nowFn();
      let entry = counters.get(key);
      if (!entry || entry.resetAt <= now) {
        entry = { count: 0, resetAt: now + windowMs };
      }
      entry.count += 1;
      counters.set(key, entry);
      return [entry.count, Math.max(1, entry.resetAt - now)];
    },
  };
};

test("Distributed Redis rate limiter enforces per-IP auth limits and returns 429 + Retry-After", async () => {
  let fakeNow = 10000;
  const redisMock = createRateRedisMock(() => fakeNow);

  const limiter = createRateLimiter({
    name: "auth-test",
    windowMs: 60000,
    max: 2,
    keyGenerator: ipKeyGenerator,
    redisClientProvider: () => redisMock,
    nowFn: () => fakeNow,
  });

  const req = { ip: "203.0.113.10", headers: {} };

  let nextCalls = 0;
  const res1 = createMockRes();
  await limiter(req, res1, () => { nextCalls += 1; });
  assert.equal(nextCalls, 1);
  assert.equal(res1.headers["RateLimit-Limit"], "2");
  assert.equal(res1.headers["RateLimit-Remaining"], "1");

  const res2 = createMockRes();
  await limiter(req, res2, () => { nextCalls += 1; });
  assert.equal(nextCalls, 2);
  assert.equal(res2.headers["RateLimit-Remaining"], "0");

  // 3rd request exceeds max=2
  const res3 = createMockRes();
  await limiter(req, res3, () => { nextCalls += 1; });
  assert.equal(nextCalls, 2);
  assert.equal(res3.statusCode, 429);
  assert.ok(Number(res3.headers["Retry-After"]) >= 1);
  assert.ok(res3.body.retryAfterSeconds >= 1);

  // Advance past window -> resets cleanly
  fakeNow += 61000;
  const res4 = createMockRes();
  await limiter(req, res4, () => { nextCalls += 1; });
  assert.equal(nextCalls, 3);
});

test("User-keyed rate limiter isolates different authenticated users behind the same IP", async () => {
  const redisMock = createRateRedisMock(() => 5000);
  const limiter = createRateLimiter({
    name: "ai-test",
    windowMs: 60000,
    max: 1,
    keyGenerator: userOrIpKeyGenerator,
    redisClientProvider: () => redisMock,
  });

  const userAReq = { ip: "198.51.100.1", headers: {}, user: { _id: "user-a" } };
  const userBReq = { ip: "198.51.100.1", headers: {}, user: { _id: "user-b" } };

  let passedA = 0;
  let passedB = 0;

  await limiter(userAReq, createMockRes(), () => { passedA += 1; });
  const resA2 = createMockRes();
  await limiter(userAReq, resA2, () => { passedA += 1; });

  await limiter(userBReq, createMockRes(), () => { passedB += 1; });

  assert.equal(passedA, 1);
  assert.equal(resA2.statusCode, 429);
  assert.equal(passedB, 1);
});

test("Rate limiter honors memory-fallback, fail-closed, and fail-open policies when Redis is down", async () => {
  const downRedis = {
    status: "reconnecting",
    eval: async () => {
      throw new Error("Redis down");
    },
  };

  // 1. memory-fallback still enforces limits locally
  const memLimiter = createRateLimiter({
    name: "auth-mem",
    windowMs: 60000,
    max: 1,
    keyGenerator: ipKeyGenerator,
    failurePolicy: "memory-fallback",
    redisClientProvider: () => downRedis,
    memoryStore: createMemoryWindowStore(() => 1000),
  });

  let memPassed = 0;
  await memLimiter({ ip: "1.1.1.1", headers: {} }, createMockRes(), () => { memPassed += 1; });
  const memBlocked = createMockRes();
  await memLimiter({ ip: "1.1.1.1", headers: {} }, memBlocked, () => { memPassed += 1; });
  assert.equal(memPassed, 1);
  assert.equal(memBlocked.statusCode, 429);

  // 2. fail-closed returns 503 for strict security-critical mode
  const closedLimiter = createRateLimiter({
    name: "auth-closed",
    windowMs: 60000,
    max: 10,
    failurePolicy: "fail-closed",
    redisClientProvider: () => downRedis,
  });
  const closedRes = createMockRes();
  let closedPassed = 0;
  await closedLimiter({ ip: "1.1.1.1", headers: {} }, closedRes, () => { closedPassed += 1; });
  assert.equal(closedPassed, 0);
  assert.equal(closedRes.statusCode, 503);

  // 3. fail-open allows request through
  const openLimiter = createRateLimiter({
    name: "ai-open",
    windowMs: 60000,
    max: 1,
    failurePolicy: "fail-open",
    redisClientProvider: () => downRedis,
  });
  let openPassed = 0;
  await openLimiter({ ip: "1.1.1.1", headers: {} }, createMockRes(), () => { openPassed += 1; });
  await openLimiter({ ip: "1.1.1.1", headers: {} }, createMockRes(), () => { openPassed += 1; });
  assert.equal(openPassed, 2);
});
