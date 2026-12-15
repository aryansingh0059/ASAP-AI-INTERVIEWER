/**
 * Isolated E2E Test Backend Server (Playwright webServer #1).
 * Spins up MongoMemoryServer + Express API with deterministic AI mocks on port 8002
 * and disables external BullMQ/Redis dependencies so browser E2E runs deterministically
 * without touching production MongoDB Atlas or local Redis.
 */
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, "../../backend");

const { MongoMemoryServer } = require(path.join(backendDir, "node_modules/mongodb-memory-server"));
const mongoose = require(path.join(backendDir, "node_modules/mongoose"));
const { installDeterministicAiMocks } = require(path.join(backendDir, "tests/helpers/testFixtures"));

const resolveCachedMongod = () => {
  const cacheDir = path.join(backendDir, "node_modules/.cache/mongodb-memory-server");
  if (!fs.existsSync(cacheDir)) return undefined;
  const bin = fs.readdirSync(cacheDir).find((f) => /^mongod/i.test(f) && /\.exe$/i.test(f));
  return bin ? path.join(cacheDir, bin) : undefined;
};

const start = async () => {
  const systemBinary = resolveCachedMongod();
  const mongo = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  process.env.MONGO_URI = mongo.getUri();
  process.env.JWT_SECRET = "e2e-isolated-jwt-secret-key-001";
  process.env.GEMINI_API_KEY = "mock-gemini-key";
  process.env.GROQ_API_KEY = "mock-groq-key";
  process.env.REDIS_ENABLED = "false";
  process.env.QUEUE_REPORTS_ENABLED = "false";
  process.env.QUEUE_QUESTIONS_ENABLED = "false";
  process.env.RESUME_INLINE_FALLBACK = "true";
  process.env.NODE_ENV = "test";
  process.env.PORT = "8002";

  const restoreAi = installDeterministicAiMocks();

  // Patch queues/resumeQueue BEFORE requiring server.js so top-level destructuring
  // inside resumeProcessingService receives the offline E2E inline processor cleanly.
  const resumeQueueModule = require(path.join(backendDir, "queues/resumeQueue"));
  const inlineJobs = new Map();
  resumeQueueModule.isResumeQueueAvailable = () => true;
  resumeQueueModule.getResumeQueueJob = async (jobId) => inlineJobs.get(jobId) || null;
  resumeQueueModule.enqueueResumeJob = async ({
    resumeId,
    userId,
    targetRole = "",
    experienceLevel = "",
    jobId: requestedJobId,
  }) => {
    const jobId = requestedJobId || `resume-${resumeId}`;
    inlineJobs.set(jobId, { id: jobId, getState: async () => "active" });
    setImmediate(async () => {
      try {
        const { getResumeProcessingService } = require(
          path.join(backendDir, "services/resume/resumeProcessingService")
        );
        await getResumeProcessingService().executeResumeProcessingJob({
          resumeId,
          userId,
          targetRole,
          experienceLevel,
          attemptsMade: 0,
        });
        inlineJobs.set(jobId, { id: jobId, getState: async () => "completed" });
      } catch (err) {
        console.error("E2E inline resume job failed:", err);
        inlineJobs.set(jobId, { id: jobId, getState: async () => "failed" });
      }
    });
    return {
      queued: true,
      deduplicated: false,
      jobId,
      status: "queued",
    };
  };

  const app = require(path.join(backendDir, "server.js"));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(8002, "127.0.0.1", resolve));
  console.log("[E2E Backend] Listening on http://127.0.0.1:8002 (MongoMemoryServer + Deterministic AI)");

  const shutdown = async () => {
    setTimeout(() => process.exit(0), 500).unref();
    restoreAi();
    server.closeAllConnections?.();
    server.close();
    await mongoose.disconnect().catch(() => {});
    await mongo.stop().catch(() => {});
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
};

start().catch((err) => {
  console.error("[E2E Backend] Startup error:", err);
  process.exit(1);
});
