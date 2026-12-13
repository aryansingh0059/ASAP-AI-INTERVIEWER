/**
 * questionGenerationQueue.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Optional BullMQ queue producer for Mode 2 resume-based question generation.
 * Stores strictly minimal resource identifiers (`sessionId`, `userId`, etc.) —
 * never resume contents, job descriptions, or secrets.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { Queue } = require("bullmq");
const {
  isQueueRedisConfigured,
  createQueueProducerConnection,
} = require("../config/redis");
const {
  isQuestionQueueEnabled,
  getQuestionQueueName,
  getQuestionQueueJobOptions,
} = require("./queueConfig");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");

let sharedQueue = null;
let sharedProducerConn = null;

const getOrCreateQuestionGenerationQueue = ({ env = process.env, QueueCtor = Queue } = {}) => {
  if (!isQuestionQueueEnabled(env) || !isQueueRedisConfigured(env)) {
    return null;
  }

  if (sharedQueue) {
    return sharedQueue;
  }

  sharedProducerConn = createQueueProducerConnection({ env });
  if (!sharedProducerConn) {
    return null;
  }

  sharedQueue = new QueueCtor(getQuestionQueueName(env), {
    connection: sharedProducerConn,
    defaultJobOptions: getQuestionQueueJobOptions(env),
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
          component: "question-generation-queue",
          event: "queue_error",
          code: err?.code || null,
          message: err?.message || "Question queue Redis error",
        })
      );
    });
  }

  return sharedQueue;
};

const ensureQueueReady = async (queue, timeoutMs = 2500) => {
  if (!queue) return false;

  const client = await queue.client;
  if (client && client.status === "wait" && typeof client.connect === "function") {
    let timer;
    try {
      await Promise.race([
        client.connect(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Question queue Redis connect timeout")), timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  return !client?.status || client.status === "ready";
};

const isQuestionQueueReady = async ({ env = process.env, QueueCtor = Queue } = {}) => {
  if (!isQuestionQueueEnabled(env) || !isQueueRedisConfigured(env)) {
    return false;
  }

  try {
    const queue = getOrCreateQuestionGenerationQueue({ env, QueueCtor });
    return await ensureQueueReady(queue);
  } catch {
    return false;
  }
};

const enqueueQuestionGenerationJob = async (
  {
    sessionId,
    userId,
    operation = "initial",
    mode = "append",
    questionCount = null,
    focusAreasOverride = null,
    jobId,
  },
  { queue = undefined, env = process.env } = {}
) => {
  const activeQueue =
    queue !== undefined ? queue : getOrCreateQuestionGenerationQueue({ env });

  if (!activeQueue || !(await ensureQueueReady(activeQueue).catch(() => false))) {
    throw new ResumeProcessingError({
      message: "Question generation queue is unavailable.",
      code: "QUEUE_UNAVAILABLE",
      statusCode: 503,
    });
  }

  const job = await activeQueue.add(
    "generate-resume-questions",
    {
      sessionId: String(sessionId),
      userId: String(userId),
      operation,
      mode,
      questionCount: questionCount || null,
      focusAreasOverride: focusAreasOverride || null,
    },
    {
      jobId: jobId || `resume-session-${String(sessionId)}-${Date.now()}`,
    }
  );

  return {
    jobId: String(job.id),
    queueName: getQuestionQueueName(env),
  };
};

const getQuestionGenerationJob = async (
  jobId,
  { queue = undefined, env = process.env } = {}
) => {
  if (!jobId) return null;
  const activeQueue =
    queue !== undefined ? queue : getOrCreateQuestionGenerationQueue({ env });
  if (!activeQueue) return null;

  try {
    const ready = await ensureQueueReady(activeQueue);
    if (!ready) return null;
    const job = await activeQueue.getJob(String(jobId));
    if (!job) return { exists: false };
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

const closeQuestionGenerationQueue = async () => {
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
  isQuestionQueueReady,
  getOrCreateQuestionGenerationQueue,
  enqueueQuestionGenerationJob,
  getQuestionGenerationJob,
  closeQuestionGenerationQueue,
};
