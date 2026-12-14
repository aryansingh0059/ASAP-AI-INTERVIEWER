/**
 * reportQueue.js
 * ─────────────────────────────────────────────────────────────────────────────
 * BullMQ queue producer for asynchronous post-interview assessment report
 * generation (`interview-report`). Stores strictly minimal identifiers
 * (`reportId`, `interviewId`, `userId`) — never full transcripts or secrets.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { Queue } = require("bullmq");
const {
  isQueueRedisConfigured,
  createQueueProducerConnection,
} = require("../config/redis");
const {
  isReportQueueEnabled,
  getReportQueueName,
  getReportQueueJobOptions,
} = require("./queueConfig");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");

let sharedQueue = null;
let sharedProducerConn = null;

const getOrCreateReportQueue = ({ env = process.env, QueueCtor = Queue } = {}) => {
  if (!isReportQueueEnabled(env) || !isQueueRedisConfigured(env)) {
    return null;
  }

  if (sharedQueue) {
    return sharedQueue;
  }

  sharedProducerConn = createQueueProducerConnection({ env });
  if (!sharedProducerConn) {
    return null;
  }

  sharedQueue = new QueueCtor(getReportQueueName(env), {
    connection: sharedProducerConn,
    defaultJobOptions: getReportQueueJobOptions(env),
  });

  let lastQueueErrorLogAt = 0;
  if (typeof sharedQueue.on === "function") {
    sharedQueue.on("error", (err) => {
      const now = Date.now();
      if (now - lastQueueErrorLogAt < 30000) return;
      lastQueueErrorLogAt = now;
      console.warn(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "warn",
          component: "report-queue",
          event: "queue_error",
          code: err?.code || null,
          message: err?.message || "Report queue Redis error",
        })
      );
    });
  }

  return sharedQueue;
};

const ensureQueueReady = async (queue, timeoutMs = 2000) => {
  if (!queue) return false;
  const client = await queue.client;
  if (client && client.status === "wait" && typeof client.connect === "function") {
    let timer;
    try {
      await Promise.race([
        client.connect(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Report queue connect timeout")), timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  return !client?.status || client.status === "ready";
};

const isReportQueueReady = async ({ env = process.env, QueueCtor = Queue } = {}) => {
  if (!isReportQueueEnabled(env) || !isQueueRedisConfigured(env)) {
    return false;
  }
  try {
    const q = getOrCreateReportQueue({ env, QueueCtor });
    return await ensureQueueReady(q);
  } catch {
    return false;
  }
};

const enqueueReportJob = async (
  { reportId, interviewId, userId, jobId },
  { queue = undefined, env = process.env } = {}
) => {
  const activeQueue = queue !== undefined ? queue : getOrCreateReportQueue({ env });
  if (!activeQueue || !(await ensureQueueReady(activeQueue).catch(() => false))) {
    throw new ResumeProcessingError({
      message: "Report generation queue is unavailable.",
      code: "QUEUE_UNAVAILABLE",
      statusCode: 503,
    });
  }

  const deterministicJobId = jobId || `report-${String(interviewId)}`;
  const job = await activeQueue.add(
    "generate-assessment-report",
    {
      reportId: String(reportId),
      interviewId: String(interviewId),
      userId: String(userId),
    },
    {
      ...getReportQueueJobOptions(env),
      jobId: deterministicJobId,
    }
  );

  return {
    jobId: String(job?.id || deterministicJobId),
    queueName: getReportQueueName(env),
  };
};

const getReportQueueJob = async (jobId, { queue = undefined, env = process.env } = {}) => {
  if (!jobId) return null;
  const activeQueue = queue !== undefined ? queue : getOrCreateReportQueue({ env });
  if (!activeQueue) return null;

  try {
    const ready = await ensureQueueReady(activeQueue);
    if (!ready) return null;
    const job = await activeQueue.getJob(String(jobId));
    if (!job) return { exists: false, state: "missing" };
    const state = await job.getState();
    return {
      exists: true,
      id: String(job.id),
      state,
      attemptsMade: job.attemptsMade || 0,
      failedReason: job.failedReason || null,
    };
  } catch {
    return null;
  }
};

const closeReportQueue = async () => {
  const q = sharedQueue;
  const conn = sharedProducerConn;
  sharedQueue = null;
  sharedProducerConn = null;

  if (q && typeof q.close === "function") {
    try {
      await q.close();
    } catch {
      // ignore close errors during shutdown
    }
  }
  if (conn && typeof conn.quit === "function") {
    try {
      await conn.quit();
    } catch {
      // ignore
    }
  }
};

module.exports = {
  isReportQueueReady,
  getOrCreateReportQueue,
  enqueueReportJob,
  getReportQueueJob,
  closeReportQueue,
};
