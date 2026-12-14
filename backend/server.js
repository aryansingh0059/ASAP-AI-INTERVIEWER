require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const connectDB = require("./config/db");
const { checkRedisHealth, closeRedisConnections } = require("./config/redis");
const { closeResumeQueue } = require("./queues/resumeQueue");
const { closeQuestionGenerationQueue } = require("./queues/questionGenerationQueue");
const { closeReportQueue } = require("./queues/reportQueue");
const authRoutes = require("./routes/authRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const questionRoutes = require("./routes/questionRoutes");
const resumeRoutes = require("./routes/resumeRoutes");
const resumeSessionRoutes = require("./routes/resumeSessionRoutes");
const mockInterviewRoutes = require("./routes/mockInterviewRoutes");
const reportRoutes = require("./routes/reportRoutes");
const { protect } = require("./middlewares/authMiddleware");
const { aiQuestionsRateLimiter, aiExplanationRateLimiter } = require("./middlewares/rateLimiter");
const { generateInterviewQuestions, generateConceptExplanation } = require("./controllers/aiController");

const app = express();

// ── CORS ──────────────────────────────────────────────────────────────────────
// Allow local dev, configured FRONTEND_URL(s), and Vercel preview/production domains
const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (Postman, curl, mobile apps)
      if (!origin) return callback(null, true);

      const normalizedOrigin = origin.replace(/\/+$/, "");
      const isLocalhost = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(normalizedOrigin);
      const isVercel = /\.vercel\.app$/.test(normalizedOrigin);
      const isFrontend = allowedOrigins.includes(normalizedOrigin);

      if (isLocalhost || isVercel || isFrontend) {
        return callback(null, true);
      }

      return callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
  })
);

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Ensure DB is connected before processing any request
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    res.status(500).json({ message: "Database connection failed", error: err.message });
  }
});

// ── Routes ───────────────────────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/questions", questionRoutes);
app.use("/api/resumes", resumeRoutes);
app.use("/api/resume-sessions", resumeSessionRoutes);
app.use("/api/interviews", mockInterviewRoutes);
app.use("/api/reports", reportRoutes);

app.post("/api/ai/generate-questions", protect, aiQuestionsRateLimiter, generateInterviewQuestions);
app.post("/api/ai/generate-explanation", protect, aiExplanationRateLimiter, generateConceptExplanation);

// Serve uploads folder (local only — on Vercel use Cloudinary URLs directly)
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ── Health check ─────────────────────────────────────────────────────────────
app.get("/", async (req, res) => {
  const redis = await checkRedisHealth();
  res.json({
    message: "ASAP AI Interviewer API is running ✅",
    env: process.env.NODE_ENV,
    redis,
  });
});

// ── Start server (local only — Vercel handles this automatically) ─────────────
if (process.env.NODE_ENV !== "production") {
  const PORT = process.env.PORT || 8000;
  const server = app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

  const gracefulShutdown = async (signal) => {
    console.log(`Received ${signal}. Closing server, queue producer, and Redis connections...`);
    await closeResumeQueue();
    await closeQuestionGenerationQueue();
    await closeReportQueue();
    await closeRedisConnections();
    server.close(() => process.exit(0));
  };

  process.once("SIGINT", () => gracefulShutdown("SIGINT"));
  process.once("SIGTERM", () => gracefulShutdown("SIGTERM"));
}

module.exports = app;
