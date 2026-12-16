require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const mongoose = require("mongoose");

const connectDB = require("./config/db");

const {
  checkRedisHealth,
  closeRedisConnections,
  createQueueProducerConnection,
} = require("./config/redis");

const {
  checkCloudWorkerHealth,
} = require("./utils/cloudWorkerHealth");

const { closeResumeQueue } = require("./queues/resumeQueue");

const {
  closeQuestionGenerationQueue,
} = require("./queues/questionGenerationQueue");

const { closeReportQueue } = require("./queues/reportQueue");

// ── Routes ─────────────────────────────────────────────────────

const authRoutes = require("./routes/authRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const questionRoutes = require("./routes/questionRoutes");
const resumeRoutes = require("./routes/resumeRoutes");
const resumeSessionRoutes = require("./routes/resumeSessionRoutes");
const mockInterviewRoutes = require("./routes/mockInterviewRoutes");
const reportRoutes = require("./routes/reportRoutes");

// ── Middleware & Controllers ───────────────────────────────────

const { protect } = require("./middlewares/authMiddleware");

const {
  aiQuestionsRateLimiter,
  aiExplanationRateLimiter,
} = require("./middlewares/rateLimiter");

const {
  generateInterviewQuestions,
  generateConceptExplanation,
} = require("./controllers/aiController");

// ── Express Application ────────────────────────────────────────

const app = express();

// ── Environment Configuration ──────────────────────────────────

const isProduction = process.env.NODE_ENV === "production";

// ── Cloud Queue Health Monitoring ──────────────────────────────

let cloudQueueHealthClient = null;

async function checkCloudQueueHealth() {
  if (process.env.CLOUD_COMBINED_MODE !== "true") {
    return {
      status: "external",
    };
  }

  if (!process.env.QUEUE_REDIS_URL) {
    return {
      status: "unavailable",
      ready: false,
    };
  }

  try {
    if (!cloudQueueHealthClient) {
      cloudQueueHealthClient =
        createQueueProducerConnection();
    }

    if (!cloudQueueHealthClient) {
      return {
        status: "unavailable",
        ready: false,
      };
    }

    return await checkRedisHealth({
      client: cloudQueueHealthClient,
    });
  } catch {
    return {
      status: "unhealthy",
      ready: false,
    };
  }
}

// ── Production-safe CORS ───────────────────────────────────────

const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const isAllowedOrigin = (origin) => {
  // Allow requests without an Origin header,
  // including Postman, curl and health checks.
  if (!origin) return true;

  const normalizedOrigin = origin.replace(/\/+$/, "");

  // Allow explicitly configured frontend domains.
  if (allowedOrigins.includes(normalizedOrigin)) {
    return true;
  }

  // Automatically allow localhost only during development.
  const isLocalhost =
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(
      normalizedOrigin
    );

  return !isProduction && isLocalhost;
};

// Reject explicitly unauthorized origins.
app.use((req, res, next) => {
  if (!isAllowedOrigin(req.headers.origin)) {
    return res.status(403).json({
      message: "Origin not allowed",
    });
  }

  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, isAllowedOrigin(origin));
    },
    credentials: true,
  })
);

// ── Request Middleware ─────────────────────────────────────────

app.use(express.json({ limit: "10mb" }));

app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);

// ── API & Cloud Infrastructure Health Check ────────────────────

app.get("/health", async (_req, res) => {
  try {
    await connectDB();

    const mongoReady =
      mongoose.connection.readyState === 1;

    const cloudMode =
      process.env.CLOUD_COMBINED_MODE === "true";

    // Check application cache and queue Redis independently.
    const [redis, queueRedis] = await Promise.all([
      checkRedisHealth(),
      checkCloudQueueHealth(),
    ]);

    // Verify heartbeat files of all combined cloud workers.
    const workerHealth = checkCloudWorkerHealth();

    // Strict dependency verification applies only in combined
    // cloud mode, preserving Docker Compose and Jenkins behavior.
    const dependenciesHealthy = cloudMode
      ? redis.status === "healthy" &&
        queueRedis.status === "healthy" &&
        workerHealth.healthy
      : true;

    const healthy =
      mongoReady && dependenciesHealthy;

    return res.status(healthy ? 200 : 503).json({
      status: healthy ? "ok" : "unhealthy",

      mongodb: mongoReady
        ? "connected"
        : "disconnected",

      redis,

      ...(cloudMode && {
        queueRedis,

        workers: workerHealth.workers,

        deploymentMode: "cloud-combined",
      }),

      uptimeSeconds: Math.round(process.uptime()),
    });
  } catch (err) {
    console.error(
      "[health] Service health check failed:",
      err?.code || err?.name || "UNKNOWN_ERROR"
    );

    return res.status(503).json({
      status: "unhealthy",
      error: "Service health check failed",
      uptimeSeconds: Math.round(process.uptime()),
    });
  }
});

// ── Database Connection Middleware ─────────────────────────────

app.use(async (_req, res, next) => {
  try {
    await connectDB();

    next();
  } catch (err) {
    console.error(
      "[database] Connection failed:",
      err?.code || err?.name || "UNKNOWN_ERROR"
    );

    return res.status(500).json({
      message: "Database connection failed",
    });
  }
});

// ── API Routes ──────────────────────────────────────────────────

app.use("/api/auth", authRoutes);

app.use("/api/sessions", sessionRoutes);

app.use("/api/questions", questionRoutes);

app.use("/api/resumes", resumeRoutes);

app.use("/api/resume-sessions", resumeSessionRoutes);

app.use("/api/interviews", mockInterviewRoutes);

app.use("/api/reports", reportRoutes);

// ── Protected AI Routes ─────────────────────────────────────────

app.post(
  "/api/ai/generate-questions",
  protect,
  aiQuestionsRateLimiter,
  generateInterviewQuestions
);

app.post(
  "/api/ai/generate-explanation",
  protect,
  aiExplanationRateLimiter,
  generateConceptExplanation
);

// ── Local Uploads ───────────────────────────────────────────────

// Cloudinary is recommended for persistent production storage.
// Local uploads are retained for existing fallback functionality.

app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"))
);

// ── Root Endpoint ───────────────────────────────────────────────

app.get("/", async (_req, res) => {
  const redis = await checkRedisHealth();

  res.json({
    message: "ASAP AI Interviewer API is running ✅",

    env: process.env.NODE_ENV,

    redis,
  });
});

// ── Server Startup ──────────────────────────────────────────────

// Supports local development, Docker, Render,
// and the combined cloud startup process.
// Skip automatic listening when imported or running on Vercel.

if (require.main === module && process.env.VERCEL !== "1") {
  const PORT = Number(process.env.PORT) || 8000;

  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  // ── Graceful Shutdown ────────────────────────────────────────

  const gracefulShutdown = async (signal) => {
    console.log(
      `Received ${signal}. Closing server, queue producer, Redis, and MongoDB connections...`
    );

    try {
      await closeResumeQueue();

      await closeQuestionGenerationQueue();

      await closeReportQueue();

      // Also closes the tracked cloud queue health connection.
      await closeRedisConnections();

      cloudQueueHealthClient = null;

      await mongoose.disconnect();
    } catch (err) {
      console.error(
        "Error during graceful shutdown:",
        err?.message || err
      );
    }

    server.close(() => process.exit(0));
  };

  process.once("SIGINT", () => gracefulShutdown("SIGINT"));

  process.once("SIGTERM", () => gracefulShutdown("SIGTERM"));
}

module.exports = app;