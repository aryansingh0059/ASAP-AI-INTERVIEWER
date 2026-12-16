/**
 * reportWorker.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Independent BullMQ worker process for generating post-interview Assessment
 * Reports (`interview-report`). Start separately (`npm run worker:reports`).
 * NEVER started inside Vercel HTTP serverless endpoints.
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
const { getReportQueueName, getReportWorkerOptions } = require("../queues/queueConfig");
const { getReportProcessingService } = require("../services/assessment/reportProcessingService");
const { startWorkerHeartbeat, stopWorkerHeartbeat } = require("../utils/workerHeartbeat");

const logWorkerEvent = (level, payload) => {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: "report-worker",
    ...payload,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

const createReportWorker = ({
  connection,
  reportService = getReportProcessingService(),
  WorkerCtor = Worker,
  env = process.env,
} = {}) => {
  const queueName = getReportQueueName(env);
  const workerOpts = getReportWorkerOptions(env);

  const worker = new WorkerCtor(
    queueName,
    async (job) => {
      const { reportId, interviewId, userId } = job.data || {};
      return reportService.executeReportJob({
        reportId,
        interviewId,
        userId,
        attemptsMade: job.attemptsMade || 0,
        useWorkerBudget: true,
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
      interviewId: job?.data?.interviewId,
      skipped: Boolean(result?.skipped),
    });
  });

  worker.on("failed", async (job, err) => {
    const maxAttempts = job?.opts?.attempts || 1;
    const exhausted = (job?.attemptsMade || 0) >= maxAttempts;

    logWorkerEvent("warn", {
      event: "job_failed",
      jobId: job?.id,
      interviewId: job?.data?.interviewId,
      attemptsMade: job?.attemptsMade || 0,
      maxAttempts,
      exhausted,
      errorName: err?.name || "Error",
    });

    if (exhausted && job?.data?.reportId) {
      try {
        await reportService.markReportJobExhausted({
          reportId: job.data.reportId,
          code: err?.code || "MAX_RETRIES_EXCEEDED",
          message: err?.message,
        });
      } catch (markErr) {
        logWorkerEvent("error", {
          event: "mark_exhausted_failed",
          reportId: job?.data?.reportId,
          message: markErr?.message,
        });
      }
    }
  });

  worker.on("error", (err) => {
    logWorkerEvent("error", {
      event: "worker_error",
      message: err?.message || "Unknown report worker error",
    });
  });

  return worker;
};

const startReportWorker = async () => {
  if (!isQueueRedisConfigured()) {
    throw new Error(
      "QUEUE_REDIS_URL (or REDIS_URL) must be configured before starting report worker."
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

  const worker = createReportWorker({ connection });
  await worker.waitUntilReady();

startWorkerHeartbeat();
  logWorkerEvent("info", {
    event: "worker_started",
    queueName: getReportQueueName(),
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
  startReportWorker().catch((err) => {
    logWorkerEvent("error", {
      event: "worker_startup_failed",
      message: err?.message || "Startup error",
    });
    process.exit(1);
  });
}

module.exports = {
  createReportWorker,
  startReportWorker,
};
