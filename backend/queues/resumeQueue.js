/**
 * resumeQueue.js
 * ─────────────────────────────────────────────────────────────────────────────
 * BullMQ Queue producer for background resume processing.
 * Uses a fast-fail producer connection (`enableOfflineQueue: false`) so HTTP
 * upload requests fail fast with HTTP 503 if queue Redis is unavailable.
 * Never starts a persistent Worker inside HTTP / Vercel endpoints.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { Queue } = require("bullmq");
const {
  isQueueRedisConfigured,
  createQueueProducerConnection,
} = require("../config/redis");
const { getResumeQueueName, getResumeQueueJobOptions } = require("./queueConfig");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");

let sharedQueue = null;
let sharedProducerConn = null;

const getOrCreateResumeQueue = ({ env = process.env, QueueCtor = Queue } = {}) => {
  if (!isQueueRedisConfigured(env)) {
    return null;
  }

  if (sharedQueue) {
    return sharedQueue;
  }

  sharedProducerConn = createQueueProducerConnection({ env });
  if (!sharedProducerConn) {
    return null;
  }

  sharedQueue = new QueueCtor(getResumeQueueName(env), {
    connection: sharedProducerConn,
    defaultJobOptions: getResumeQueueJobOptions(env),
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
          component: "resume-queue",
          event: "queue_error",
          code: err?.code || null,
          message: err?.message || "Resume queue Redis error",
        })
      );
    });
  }

  return sharedQueue;
};

const ensureQueueReady = async (queue, timeoutMs = 3000) => {
  if (!queue) {
    throw new ResumeProcessingError({
      message: "Background resume queue is not configured.",
      code: "QUEUE_UNAVAILABLE",
      statusCode: 503,
    });
  }

  const client = await queue.client;
  if (client && client.status === "wait" && typeof client.connect === "function") {
    let timer;
    try {
      await Promise.race([
        client.connect(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Queue Redis connect timeout")), timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  if (client && client.status && client.status !== "ready") {
    throw new ResumeProcessingError({
      message: "Background processing queue is temporarily unavailable. Please retry.",
      code: "QUEUE_UNAVAILABLE",
      statusCode: 503,
    });
  }
};

/**
 * Enqueue a minimal resource-identifier payload (never raw PDF bytes or secrets).
 */
const enqueueResumeJob = async (
  { resumeId, userId, targetRole = "", experienceLevel = "", jobId },
  { queue = undefined, env = process.env } = {}
) => {
  const activeQueue = queue !== undefined ? queue : getOrCreateResumeQueue({ env });
  try {
    await ensureQueueReady(activeQueue);
    const job = await activeQueue.add(
      "process-resume",
      {
        resumeId: String(resumeId),
        userId: String(userId),
        targetRole: String(targetRole || ""),
        experienceLevel: String(experienceLevel || ""),
      },
      {
        ...getResumeQueueJobOptions(env),
        jobId: String(jobId),
      }
    );
    return {
      jobId: String(job?.id || jobId),
      queueName: getResumeQueueName(env),
    };
  } catch (err) {
    if (err instanceof ResumeProcessingError) {
      throw err;
    }
    throw new ResumeProcessingError({
      message: "Failed to enqueue resume for background processing. Please retry.",
      code: "QUEUE_UNAVAILABLE",
      statusCode: 503,
      cause: err,
    });
  }
};

/**
 * Inspect an existing BullMQ job state safely without throwing if Redis is down.
 */
const getResumeQueueJob = async (jobId, { queue = undefined, env = process.env } = {}) => {
  if (!jobId) return null;
  const activeQueue = queue !== undefined ? queue : getOrCreateResumeQueue({ env });
  if (!activeQueue) return null;

  try {
    const client = await activeQueue.client;
    if (client && client.status === "wait" && typeof client.connect === "function") {
      await client.connect();
    }
    if (client && client.status && client.status !== "ready") {
      return null;
    }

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

const closeResumeQueue = async () => {
  const queue = sharedQueue;
  sharedQueue = null;
  sharedProducerConn = null;

  if (queue && typeof queue.close === "function") {
    try {
      await queue.close();
    } catch {
      // ignore close errors during shutdown
    }
  }
};

module.exports = {
  getOrCreateResumeQueue,
  enqueueResumeJob,
  getResumeQueueJob,
  closeResumeQueue,
};
