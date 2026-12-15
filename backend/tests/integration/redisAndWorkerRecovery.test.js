/**
 * Real Redis & BullMQ Worker Recovery Integration Tests (Tasks 7 & 8).
 *
 * Uses isolated test prefixes (`test:phase8b:*`) and isolated MongoMemoryServer.
 * NEVER executes FLUSHDB/FLUSHALL or touches production Redis keys.
 * Skips cleanly when local Redis/Queue Redis daemons are not running on host.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const mongoose = require("mongoose");
const { Queue } = require("bullmq");
const { MongoMemoryServer } = require("mongodb-memory-server");

const canConnectTcp = (host, port, timeoutMs = 800) =>
  new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.once("timeout", () => finish(false));
  });

const REQUIRE_REDIS =
  String(process.env.REQUIRE_REDIS_INTEGRATION || "").toLowerCase() === "true";

const TEST_CACHE_REDIS_URL = process.env.TEST_REDIS_URL || "redis://127.0.0.1:6379";
const TEST_QUEUE_REDIS_URL = process.env.TEST_QUEUE_REDIS_URL || "redis://127.0.0.1:6380";

const parseRedisEndpoint = (urlStr, fallbackPort) => {
  const parsed = new URL(urlStr);
  return {
    host: parsed.hostname || "127.0.0.1",
    port: Number(parsed.port || fallbackPort),
    label: `${parsed.hostname || "127.0.0.1"}:${Number(parsed.port || fallbackPort)}`,
  };
};

const cacheEndpoint = parseRedisEndpoint(TEST_CACHE_REDIS_URL, 6379);
const queueEndpoint = parseRedisEndpoint(TEST_QUEUE_REDIS_URL, 6380);

let cacheRedisOnline = false;
let queueRedisOnline = false;

test.before(async () => {
  cacheRedisOnline = await canConnectTcp(cacheEndpoint.host, cacheEndpoint.port);
  queueRedisOnline = await canConnectTcp(queueEndpoint.host, queueEndpoint.port);
});

test("Real Redis cache hit, miss, TTL expiration, and isolated key cleanup", async (t) => {
  if (!cacheRedisOnline) {
    if (REQUIRE_REDIS) {
      assert.fail(`Strict CI mode requires Cache Redis running on ${cacheEndpoint.label}`);
    }
    t.skip(`Cache Redis not running on ${cacheEndpoint.label}`);
    return;
  }

  const IORedis = require("ioredis");
  const { createCacheService } = require("../../services/cache/cacheService");
  const client = new IORedis(TEST_CACHE_REDIS_URL, { maxRetriesPerRequest: 2 });
  const prefixKey = `test:phase8b:cache:${Date.now()}`;
  const cache = createCacheService({ redisClientProvider: () => client });

  try {
    await client.ping();
    assert.deepEqual(await cache.getJson(prefixKey), {
      hit: false,
      value: null,
      available: true,
    });
    assert.equal(await cache.setJson(prefixKey, { ok: true }, { ttlSeconds: 1 }), true);
    assert.deepEqual(await cache.getJson(prefixKey), {
      hit: true,
      value: { ok: true },
      available: true,
    });

    // Wait past 1s TTL deterministically
    await new Promise((r) => setTimeout(r, 1250));
    assert.deepEqual(await cache.getJson(prefixKey), {
      hit: false,
      value: null,
      available: true,
    });
  } finally {
    await client.del(prefixKey).catch(() => {});
    await client.quit().catch(() => {});
  }
});

test("Regression: interview finalized while reportWorker is offline recovers cleanly once worker starts", async (t) => {
  if (!queueRedisOnline) {
    if (REQUIRE_REDIS) {
      assert.fail(`Strict CI mode requires Queue Redis running on ${queueEndpoint.label}`);
    }
    t.skip(`Queue Redis not running on ${queueEndpoint.label}`);
    return;
  }

  const { installDeterministicAiMocks, startIsolatedMongo } = require("../helpers/testFixtures");
  const mongo = await startIsolatedMongo();
  const IORedis = require("ioredis");
  const restoreAi = installDeterministicAiMocks();

  await mongoose.connect(mongo.getUri());
  const MockInterview = require("../../models/MockInterview");
  const AssessmentReport = require("../../models/AssessmentReport");
  const { createReportProcessingService } = require("../../services/assessment/reportProcessingService");
  const { createReportWorker } = require("../../workers/reportWorker");

  const testQueueName = `test-interview-report-${Date.now()}`;
  const producerConn = new IORedis(TEST_QUEUE_REDIS_URL, { maxRetriesPerRequest: null });
  const workerConn = new IORedis(TEST_QUEUE_REDIS_URL, { maxRetriesPerRequest: null });
  const queue = new Queue(testQueueName, { connection: producerConn });

  let worker = null;
  try {
    const userId = new mongoose.Types.ObjectId();
    const interview = await MockInterview.create({
      user: userId,
      targetRole: "Backend Engineer",
      difficulty: "Intermediate",
      interviewType: "Technical",
      durationMinutes: 15,
      maxQuestions: 5,
      threadId: `test-thread-${Date.now()}`,
      status: "completed",
      startedAt: new Date(Date.now() - 120000),
      deadlineAt: new Date(Date.now() + 600000),
      completedAt: new Date(),
      turns: [
        {
          questionId: "q1",
          index: 1,
          topic: "Caching",
          questionText: "Explain cache-aside.",
          answerText: "Check Redis first, load from MongoDB on miss, set TTL.",
          skipped: false,
          answeredAt: new Date(),
        },
      ],
    });

    const reportService = createReportProcessingService({
      MockInterviewModel: MockInterview,
      AssessmentReportModel: AssessmentReport,
      isQueueReadyFn: async () => true,
      enqueueJobFn: async ({ reportId, interviewId, userId: uid, jobId }) => {
        await queue.add(
          "generate-report",
          { reportId: String(reportId), interviewId: String(interviewId), userId: String(uid) },
          { jobId }
        );
        return { jobId, queueName: testQueueName };
      },
      getQueueJobFn: async (jobId) => {
        const j = await queue.getJob(jobId);
        return j ? { exists: true, state: await j.getState() } : { exists: false };
      },
      env: { ...process.env, QUEUE_REPORTS_NAME: testQueueName },
    });

    // Step 1-3: Enqueue report while NO worker is running -> status stays queued & no duplicates
    const created = await reportService.createAndEnqueueReport({
      interviewId: interview._id,
      userId,
    });
    const dedupCheck = await reportService.createAndEnqueueReport({
      interviewId: interview._id,
      userId,
    });
    assert.equal(String(created.reportId), String(dedupCheck.reportId));
    assert.equal(await AssessmentReport.countDocuments({ interview: interview._id }), 1);

    const beforeStart = await AssessmentReport.findById(created.reportId);
    assert.equal(beforeStart.status, "queued");

    // Step 4-5: Start reportWorker -> consumes queued job and completes report
    process.env.GEMINI_API_KEY = "mock-gemini-key";
    worker = createReportWorker({
      connection: workerConn,
      reportService,
      env: { ...process.env, QUEUE_REPORTS_NAME: testQueueName },
    });

    const deadline = Date.now() + 15000;
    let finalDoc = null;
    while (Date.now() < deadline) {
      finalDoc = await AssessmentReport.findById(created.reportId);
      if (finalDoc?.status === "completed") break;
      await new Promise((r) => setTimeout(r, 150));
    }

    assert.equal(finalDoc?.status, "completed");
    assert.ok(finalDoc.report.overallScore > 0);
    assert.equal(await AssessmentReport.countDocuments({ interview: interview._id }), 1);
  } finally {
    restoreAi();
    if (worker) await worker.close().catch(() => {});
    await queue.obliterate({ force: true }).catch(() => {});
    await queue.close().catch(() => {});
    await producerConn.quit().catch(() => {});
    await workerConn.quit().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    await mongo.stop();
  }
});
