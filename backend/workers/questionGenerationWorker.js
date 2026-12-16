/**
 * questionGenerationWorker.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Independent BullMQ worker process for Mode 2 resume-based question generation.
 * Start separately from Express API (`npm run worker:questions`); NEVER started
 * inside Vercel serverless HTTP functions.
 * ─────────────────────────────────────────────────────────────────────────────
 */

require("dotenv").config();
const mongoose = require("mongoose");
const { Worker } = require("bullmq");
const connectDB = require("../config/db");
const {
  isQueueRedisConfigured,
  createQueueWorkerConnection,
  verifyQueueRedisPolicy,
  closeRedisConnections,
} = require("../config/redis");
const { getQuestionQueueName, getQuestionWorkerOptions } = require("../queues/queueConfig");
const { getResumeQuestionService } = require("../services/resume/resumeQuestionService");
const { startWorkerHeartbeat, stopWorkerHeartbeat } = require("../utils/workerHeartbeat");

const logWorkerEvent = (level, payload) => {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: "question-generation-worker",
    ...payload,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

const createQuestionGenerationWorker = ({
  connection,
  questionService = getResumeQuestionService(),
  WorkerCtor = Worker,
  env = process.env,
} = {}) => {
  const queueName = getQuestionQueueName(env);
  const workerOpts = getQuestionWorkerOptions(env);

  const worker = new WorkerCtor(
    queueName,
    async (job) => {
      const {
        sessionId,
        userId,
        operation = "initial",
        mode = "append",
        questionCount = null,
        focusAreasOverride = null,
      } = job.data || {};

      return questionService.executeQuestionGeneration({
        sessionId,
        userId,
        operation,
        mode,
        questionCount,
        focusAreasOverride,
        useWorkerBudget: true,
        attemptsMade: job.attemptsMade || 0,
        reportProgress: async (progressPayload) => {
          if (typeof job.updateProgress === "function") {
            await job.updateProgress(progressPayload);
          }
        },
      });
    },
    {
      connection,
      ...workerOpts,
    }
  );

  worker.on("completed", (job) => {
    logWorkerEvent("info", {
      event: "job_completed",
      jobId: job?.id,
      sessionId: job?.data?.sessionId,
    });
  });

  worker.on("failed", async (job, err) => {
    const maxAttempts = job?.opts?.attempts || 1;
    const exhausted = (job?.attemptsMade || 0) >= maxAttempts;

    logWorkerEvent("warn", {
      event: "job_failed",
      jobId: job?.id,
      sessionId: job?.data?.sessionId,
      attemptsMade: job?.attemptsMade || 0,
      maxAttempts,
      exhausted,
      errorName: err?.name || "Error",
    });

    if (exhausted && job?.data?.sessionId) {
      try {
        await questionService.markQuestionJobExhausted({
          sessionId: job.data.sessionId,
          code: err?.code || "MAX_RETRIES_EXCEEDED",
          message: err?.message,
        });
      } catch (markErr) {
        logWorkerEvent("error", {
          event: "mark_exhausted_failed",
          sessionId: job?.data?.sessionId,
          message: markErr?.message,
        });
      }
    }
  });

  worker.on("error", (err) => {
    logWorkerEvent("error", {
      event: "worker_error",
      message: err?.message || "Unknown worker error",
    });
  });

  return worker;
};

const startQuestionGenerationWorker = async () => {
  if (!isQueueRedisConfigured()) {
    throw new Error(
      "QUEUE_REDIS_URL (or REDIS_URL) must be configured before starting question-generation worker."
    );
  }

  await connectDB();
  const connection = createQueueWorkerConnection();
  const policyCheck = await verifyQueueRedisPolicy(connection);

  if (!policyCheck.ok && policyCheck.policy) {
    logWorkerEvent("warn", {
      event: "redis_eviction_policy_warning",
      policy: policyCheck.policy,
      expected: "noeviction",
    });
  }

  const worker = createQuestionGenerationWorker({ connection });
  await worker.waitUntilReady();

startWorkerHeartbeat();
  logWorkerEvent("info", {
    event: "worker_started",
    queueName: getQuestionQueueName(),
  });

  const shutdown = async (signal) => {
    logWorkerEvent("info", { event: "worker_shutting_down", signal });
    stopWorkerHeartbeat();
    try {
      await worker.close();
      await connection.quit();
      await closeRedisConnections();
      await mongoose.disconnect();
    } catch (err) {
      logWorkerEvent("error", { event: "shutdown_error", message: err?.message });
    }
    process.exit(0);
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));

  return worker;
};

if (require.main === module) {
  startQuestionGenerationWorker().catch((err) => {
    logWorkerEvent("error", {
      event: "worker_startup_failed",
      message: err?.message || "Startup error",
    });
    process.exit(1);
  });
}

module.exports = {
  createQuestionGenerationWorker,
  startQuestionGenerationWorker,
};
