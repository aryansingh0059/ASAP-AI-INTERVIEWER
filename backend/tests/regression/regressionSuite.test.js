/**
 * Dedicated Backend Regression Suite (Task 17).
 * Covers every previously fixed bug & critical regression boundary deterministically.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const { installDeterministicAiMocks, startIsolatedMongo } = require("../helpers/testFixtures");

let mongo;
let app;
let restoreAi;

test.before(async () => {
  mongo = await startIsolatedMongo();
  process.env.MONGO_URI = mongo.getUri();
  process.env.JWT_SECRET = "regression-jwt-secret-001";
  process.env.GEMINI_API_KEY = "mock-gemini-key";
  process.env.GROQ_API_KEY = "mock-groq-key";
  process.env.REDIS_ENABLED = "false";
  process.env.QUEUE_REPORTS_ENABLED = "false";
  process.env.QUEUE_QUESTIONS_ENABLED = "false";
  process.env.NODE_ENV = "test";
  restoreAi = installDeterministicAiMocks();
  app = require("../../server");
});

test.after(async () => {
  if (restoreAi) restoreAi();
  await mongoose.disconnect().catch(() => {});
  if (mongo) await mongo.stop();
});

test("Regression: Assessment analytics preserves genuine 0/100 scores and excludes missing/failed assessments", async () => {
  const { createReportProcessingService } = require("../../services/assessment/reportProcessingService");
  const { createAIService } = require("../../services/ai/aiService");
  assert.equal(typeof createAIService, "function");

  const svc = createReportProcessingService({
    SessionModel: {
      find: () => ({
        select: () => ({
          populate: () => ({
            lean: async () => [{ mode: "domain", questions: [{ isPinned: false }, { isPinned: true }] }],
          }),
        }),
      }),
    },
    ResumeModel: { countDocuments: async () => 1 },
    MockInterviewModel: {
      find: () => ({
        sort: () => ({
          select: () => ({
            lean: async () => [
              {
                _id: "iv-zero",
                targetRole: "Backend",
                interviewType: "Technical",
                difficulty: "Intermediate",
                status: "completed",
                createdAt: new Date("2026-12-01T00:00:00Z"),
                finalSummary: { overallScore: 0 },
              },
              {
                _id: "iv-missing",
                targetRole: "Backend",
                interviewType: "Technical",
                difficulty: "Intermediate",
                status: "completed",
                createdAt: new Date("2026-12-02T00:00:00Z"),
                finalSummary: null,
              },
            ],
          }),
        }),
      }),
    },
    AssessmentReportModel: {
      find: () => ({
        sort: () => ({
          lean: async () => [
            {
              _id: "rep-zero",
              interview: "iv-zero",
              interviewMeta: { targetRole: "Backend", interviewType: "Technical", difficulty: "Intermediate" },
              rubricId: "technical",
              rubricVersion: "tech-v1",
              status: "completed",
              completedAt: new Date("2026-12-01T00:05:00Z"),
              report: { overallScore: 0, answeredAverageScore: 0, topicCoverage: [] },
            },
            {
              _id: "rep-failed",
              interview: "iv-missing",
              rubricId: "technical",
              rubricVersion: "tech-v1",
              status: "failed",
              report: null,
            },
          ],
        }),
      }),
    },
  });

  const analytics = await svc.getDashboardAnalytics({ userId: "507f1f77bcf86cd799430011" });
  assert.equal(analytics.assessments.completedReports, 1);
  assert.equal(analytics.assessments.failedReports, 1);
  assert.equal(analytics.assessments.rubricGroups[0].averageScore, 0);
  assert.equal(analytics.assessments.scoreTrend[0].overallScore, 0);
  assert.equal(analytics.interviewHistory[0].overallScore, 0);
  assert.equal(analytics.interviewHistory[1].overallScore, null);
});

test("Regression: Auth and Session endpoints reject missing/malformed payloads cleanly with 4xx (not 500)", async () => {
  // Missing registration fields must return 400 rather than crashing bcrypt.hash with 500
  const emptyReg = await request(app).post("/api/auth/register").send({});
  assert.equal(emptyReg.status, 400);

  const reg = await request(app).post("/api/auth/register").send({
    name: "Reg User",
    email: "reg.user@example.com",
    password: "Password!123",
  });
  assert.equal(reg.status, 201);

  // Invalid session payload without questions array must return 400 rather than crashing questions.map with 500
  const badSess = await request(app)
    .post("/api/sessions/create")
    .set("Authorization", `Bearer ${reg.body.token}`)
    .send({ role: "Backend", experience: "2", topicsToFocus: "SQL" });
  assert.equal(badSess.status, 400);

  // Regression: Creating multiple sessions without idempotencyKey must not hit duplicate key on { user, idempotencyKey: null }
  const s1 = await request(app)
    .post("/api/sessions/create")
    .set("Authorization", `Bearer ${reg.body.token}`)
    .send({ role: "Backend", experience: "2", topicsToFocus: "SQL", questions: [{ question: "Q1?", answer: "A1" }] });
  assert.equal(s1.status, 201);
  const s2 = await request(app)
    .post("/api/sessions/create")
    .set("Authorization", `Bearer ${reg.body.token}`)
    .send({ role: "Frontend", experience: "2", topicsToFocus: "React", questions: [{ question: "Q2?", answer: "A2" }] });
  assert.equal(s2.status, 201);

  // Regression: Creating multiple mock interviews without createIdempotencyKey must not hit duplicate key on { user, createIdempotencyKey: null }
  const m1 = await request(app)
    .post("/api/interviews")
    .set("Authorization", `Bearer ${reg.body.token}`)
    .send({ targetRole: "Backend", difficulty: "Intermediate", interviewType: "Technical", durationMinutes: 10 });
  assert.equal(m1.status, 201);
  const m2 = await request(app)
    .post("/api/interviews")
    .set("Authorization", `Bearer ${reg.body.token}`)
    .send({ targetRole: "Frontend", difficulty: "Beginner", interviewType: "HR", durationMinutes: 10 });
  assert.equal(m2.status, 201);

  // Legitimate uniqueness: duplicate non-null string idempotencyKey for same user still throws E11000
  const Session = require("../../models/Session");
  await Session.create({
    user: reg.body._id,
    role: "Unique Role",
    experience: "2",
    topicsToFocus: "Redis",
    idempotencyKey: "dup-string-key-001",
    questions: [],
  });
  await assert.rejects(
    () =>
      Session.create({
        user: reg.body._id,
        role: "Unique Role 2",
        experience: "2",
        topicsToFocus: "Redis",
        idempotencyKey: "dup-string-key-001",
        questions: [],
      }),
    (err) => err?.code === 11000
  );
});
