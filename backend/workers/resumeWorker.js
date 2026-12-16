/**
 * resumeWorker.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Independent BullMQ worker process for background resume processing.
 * Start separately from Express API (`npm run worker:resume`); NEVER imported
 * or started inside Vercel serverless HTTP handlers.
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
const { getResumeQueueName, getResumeWorkerOptions } = require("../queues/queueConfig");
const { getResumeProcessingService } = require("../services/resume/resumeProcessingService");
const { startWorkerHeartbeat, stopWorkerHeartbeat } = require("../utils/workerHeartbeat");

const logWorkerEvent = (level, payload) => {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: "resume-worker",
    ...payload,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

const createResumeWorker = ({
  connection,
  resumeService = getResumeProcessingService(),
  WorkerCtor = Worker,
  env = process.env,
} = {}) => {
  const queueName = getResumeQueueName(env);
  const workerOpts = getResumeWorkerOptions(env);

  const worker = new WorkerCtor(
    queueName,
    async (job) => {
      const { resumeId, userId, targetRole, experienceLevel } = job.data || {};
      return resumeService.executeResumeProcessingJob({
        resumeId,
        userId,
        targetRole,
        experienceLevel,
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

  worker.on("completed", (job, result) => {
    logWorkerEvent("info", {
      event: "job_completed",
      jobId: job?.id,
      resumeId: job?.data?.resumeId,
      skipped: Boolean(result?.skipped),
    });
  });

  worker.on("failed", async (job, err) => {
    const maxAttempts = job?.opts?.attempts || 1;
    const exhausted = (job?.attemptsMade || 0) >= maxAttempts;

    logWorkerEvent("warn", {
      event: "job_failed",
      jobId: job?.id,
      resumeId: job?.data?.resumeId,
      attemptsMade: job?.attemptsMade || 0,
      maxAttempts,
      exhausted,
      errorName: err?.name || "Error",
    });

    if (exhausted && job?.data?.resumeId) {
      try {
        await resumeService.markResumeJobExhausted({
          resumeId: job.data.resumeId,
          message: err?.message,
        });
      } catch (markErr) {
        logWorkerEvent("error", {
          event: "mark_exhausted_failed",
          jobId: job?.id,
          message: markErr?.message,
        });
      }
    }
  });

  worker.on("stalled", (jobId) => {
    logWorkerEvent("warn", { event: "job_stalled", jobId });
  });

  worker.on("error", (err) => {
    logWorkerEvent("error", {
      event: "worker_error",
      code: err?.code || null,
      message: err?.message || "Worker error",
    });
  });

  return worker;
};

const startResumeWorker = async () => {
  if (!isQueueRedisConfigured()) {
    throw new Error("Queue Redis is not configured. Set QUEUE_REDIS_URL or REDIS_URL before starting worker.");
  }

  await connectDB();
  const workerConnection = createQueueWorkerConnection();
  await workerConnection.connect();
  await verifyQueueRedisPolicy(workerConnection, {
    strict: String(process.env.QUEUE_REDIS_STRICT_POLICY || "false").toLowerCase() === "true",
  });

  const worker = createResumeWorker({ connection: workerConnection });
  await worker.waitUntilReady();

startWorkerHeartbeat();

  logWorkerEvent("info", {
    event: "worker_started",
    queueName: getResumeQueueName(),
    concurrency: getResumeWorkerOptions().concurrency,
  });

  const shutdown = async (signal) => {
    logWorkerEvent("info", { event: "worker_shutting_down", signal });
    stopWorkerHeartbeat();
    try {
      await worker.close();
      await closeRedisConnections();
      await mongoose.disconnect();
    } catch (err) {
      logWorkerEvent("error", { event: "worker_shutdown_error", message: err?.message });
    } finally {
      process.exit(0);
    }
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));

  return worker;
};

if (require.main === module) {
  startResumeWorker().catch((err) => {
    logWorkerEvent("error", { event: "worker_boot_failed", message: err?.message });
    process.exit(1);
  });
}

module.exports = {
  createResumeWorker,
  startResumeWorker,
};
