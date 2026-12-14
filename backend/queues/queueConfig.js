/**
 * queueConfig.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Reusable BullMQ queue, retry, retention, worker concurrency, and bounded
 * overall execution policies.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const parsePositiveInt = (value, fallback, min = 1) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= min ? Math.floor(num) : fallback;
};

const getResumeQueueName = (env = process.env) =>
  (env.QUEUE_RESUME_NAME || "resume-processing").trim() || "resume-processing";

const getResumeQueueJobOptions = (env = process.env) => ({
  attempts: parsePositiveInt(env.QUEUE_RESUME_ATTEMPTS, 3, 1),
  backoff: {
    type: "exponential",
    delay: parsePositiveInt(env.QUEUE_RESUME_BACKOFF_MS, 2000, 100),
  },
  removeOnComplete: {
    age: parsePositiveInt(env.QUEUE_COMPLETED_RETENTION_SEC, 86400, 60),
    count: parsePositiveInt(env.QUEUE_COMPLETED_MAX_COUNT, 200, 10),
  },
  removeOnFail: {
    age: parsePositiveInt(env.QUEUE_FAILED_RETENTION_SEC, 604800, 60),
    count: parsePositiveInt(env.QUEUE_FAILED_MAX_COUNT, 500, 10),
  },
});

const getResumeWorkerOptions = (env = process.env) => ({
  concurrency: parsePositiveInt(env.QUEUE_RESUME_CONCURRENCY, 2, 1),
  lockDuration: parsePositiveInt(env.QUEUE_RESUME_LOCK_DURATION_MS, 60000, 10000),
  stalledInterval: parsePositiveInt(env.QUEUE_RESUME_STALLED_INTERVAL_MS, 30000, 5000),
  maxStalledCount: parsePositiveInt(env.QUEUE_RESUME_MAX_STALLED_COUNT, 2, 1),
});

/**
 * Bounded overall execution policy so BullMQ job retries and inner AI provider
 * retries never multiply unboundedly.
 */
const getResumeExecutionBudget = (env = process.env) => ({
  overallDeadlineMs: parsePositiveInt(env.RESUME_JOB_OVERALL_DEADLINE_MS, 120000, 5000),
  aiMaxRetriesPerProvider: parsePositiveInt(env.QUEUE_AI_MAX_RETRIES, 1, 0),
  aiRequestTimeoutMs: parsePositiveInt(env.QUEUE_AI_REQUEST_TIMEOUT_MS, 20000, 1000),
  staleJobGraceMs: parsePositiveInt(env.RESUME_STALE_JOB_GRACE_MS, 60000, 5000),
});

const isQuestionQueueEnabled = (env = process.env) =>
  String(env.QUEUE_QUESTIONS_ENABLED || "false").toLowerCase() === "true";

const getQuestionQueueName = (env = process.env) =>
  (env.QUEUE_QUESTIONS_NAME || "question-generation").trim() || "question-generation";

const getQuestionQueueJobOptions = (env = process.env) => ({
  attempts: parsePositiveInt(env.QUEUE_QUESTIONS_ATTEMPTS, 2, 1),
  backoff: {
    type: "exponential",
    delay: parsePositiveInt(env.QUEUE_QUESTIONS_BACKOFF_MS, 2000, 100),
  },
  removeOnComplete: {
    age: parsePositiveInt(env.QUEUE_COMPLETED_RETENTION_SEC, 86400, 60),
    count: parsePositiveInt(env.QUEUE_COMPLETED_MAX_COUNT, 200, 10),
  },
  removeOnFail: {
    age: parsePositiveInt(env.QUEUE_FAILED_RETENTION_SEC, 604800, 60),
    count: parsePositiveInt(env.QUEUE_FAILED_MAX_COUNT, 500, 10),
  },
});

const getQuestionWorkerOptions = (env = process.env) => ({
  concurrency: parsePositiveInt(env.QUEUE_QUESTIONS_CONCURRENCY, 2, 1),
  lockDuration: parsePositiveInt(env.QUEUE_RESUME_LOCK_DURATION_MS, 60000, 10000),
  stalledInterval: parsePositiveInt(env.QUEUE_RESUME_STALLED_INTERVAL_MS, 30000, 5000),
  maxStalledCount: parsePositiveInt(env.QUEUE_RESUME_MAX_STALLED_COUNT, 2, 1),
});

const isReportQueueEnabled = (env = process.env) =>
  String(env.QUEUE_REPORTS_ENABLED ?? "true").toLowerCase() !== "false";

const getReportQueueName = (env = process.env) =>
  (env.QUEUE_REPORTS_NAME || "interview-report").trim() || "interview-report";

const getReportQueueJobOptions = (env = process.env) => ({
  attempts: parsePositiveInt(env.QUEUE_REPORTS_ATTEMPTS, 3, 1),
  backoff: {
    type: "exponential",
    delay: parsePositiveInt(env.QUEUE_REPORTS_BACKOFF_MS, 2000, 100),
  },
  removeOnComplete: {
    age: parsePositiveInt(env.QUEUE_COMPLETED_RETENTION_SEC, 86400, 60),
    count: parsePositiveInt(env.QUEUE_COMPLETED_MAX_COUNT, 200, 10),
  },
  removeOnFail: {
    age: parsePositiveInt(env.QUEUE_FAILED_RETENTION_SEC, 604800, 60),
    count: parsePositiveInt(env.QUEUE_FAILED_MAX_COUNT, 500, 10),
  },
});

const getReportWorkerOptions = (env = process.env) => ({
  concurrency: parsePositiveInt(env.QUEUE_REPORTS_CONCURRENCY, 2, 1),
  lockDuration: parsePositiveInt(env.QUEUE_RESUME_LOCK_DURATION_MS, 60000, 10000),
  stalledInterval: parsePositiveInt(env.QUEUE_RESUME_STALLED_INTERVAL_MS, 30000, 5000),
  maxStalledCount: parsePositiveInt(env.QUEUE_RESUME_MAX_STALLED_COUNT, 2, 1),
});

module.exports = {
  parsePositiveInt,
  getResumeQueueName,
  getResumeQueueJobOptions,
  getResumeWorkerOptions,
  getResumeExecutionBudget,
  isQuestionQueueEnabled,
  getQuestionQueueName,
  getQuestionQueueJobOptions,
  getQuestionWorkerOptions,
  isReportQueueEnabled,
  getReportQueueName,
  getReportQueueJobOptions,
  getReportWorkerOptions,
};
