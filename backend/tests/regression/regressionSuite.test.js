/**
 * Dedicated Backend Regression Suite (Task 17).
 * Covers every previously fixed bug & critical regression boundary deterministically.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const {
  installDeterministicAiMocks,
  installDeterministicCloudinaryMock,
  startIsolatedMongo,
  buildSyntheticPdfBuffer,
  VALID_1X1_PNG_BUFFER,
} = require("../helpers/testFixtures");
const { closeResumeQueue } = require("../../queues/resumeQueue");

let mongo;
let app;
let restoreAi;
let restoreCloudinary;

test.before(async () => {
  mongo = await startIsolatedMongo();
  process.env.MONGO_URI = mongo.getUri();
  process.env.JWT_SECRET = "regression-jwt-secret-001";
  process.env.GEMINI_API_KEY = "mock-gemini-key";
  process.env.GROQ_API_KEY = "mock-groq-key";
  process.env.REDIS_ENABLED = "false";
  process.env.REDIS_URL = "";
  process.env.QUEUE_REDIS_URL = "";
  process.env.QUEUE_RESUMES_ENABLED = "false";
  process.env.QUEUE_REPORTS_ENABLED = "false";
  process.env.QUEUE_QUESTIONS_ENABLED = "false";
  process.env.NODE_ENV = "test";
  restoreAi = installDeterministicAiMocks();
  restoreCloudinary = installDeterministicCloudinaryMock();
  app = require("../../server");
});

test.after(async () => {
  if (restoreAi) restoreAi();
  if (restoreCloudinary) restoreCloudinary();
  await closeResumeQueue().catch(() => {});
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

  // Ensure Mongoose partial unique indexes finish building before testing null-key and E11000 constraints
  const Session = require("../../models/Session");
  const MockInterview = require("../../models/MockInterview");
  await Promise.all([Session.init(), MockInterview.init()]);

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

test("Regression (Multer 2.x): upload validation handles malformed multipart, oversized files, invalid types, and valid uploads", async () => {
  const reg = await request(app).post("/api/auth/register").send({
    name: "Upload Tester",
    email: `upload.reg.${Date.now()}@example.com`,
    password: "Password!123",
  });
  assert.equal(reg.status, 201);
  const authHeader = `Bearer ${reg.body.token}`;

  // 1. Malformed multipart request without boundary -> clean 400 (no crash)
  const malformedImg = await request(app)
    .post("/api/auth/upload-image")
    .set("Content-Type", "multipart/form-data")
    .send("corrupted-multipart-payload");
  assert.equal(malformedImg.status, 400);

  const malformedPdf = await request(app)
    .post("/api/resumes/upload")
    .set("Authorization", authHeader)
    .set("Content-Type", "multipart/form-data; boundary=broken-boundary")
    .send("--broken-boundary--broken");
  assert.equal(malformedPdf.status, 400);

  // 2. Oversized image (> 5 MB) -> 400; oversized PDF (> 5 MB) -> 413
  const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 128, 0x41);
  const tooBigImg = await request(app)
    .post("/api/auth/upload-image")
    .attach("image", oversizedBuffer, { filename: "huge.png", contentType: "image/png" });
  assert.equal(tooBigImg.status, 400);

  const tooBigPdf = await request(app)
    .post("/api/resumes/upload")
    .set("Authorization", authHeader)
    .attach("resume", oversizedBuffer, { filename: "huge.pdf", contentType: "application/pdf" });
  assert.equal(tooBigPdf.status, 413);
  assert.equal(tooBigPdf.body.code, "FILE_TOO_LARGE");

  // 3. Disallowed MIME type & spoofed magic bytes
  const badMimeImg = await request(app)
    .post("/api/auth/upload-image")
    .attach("image", Buffer.from("plain text"), { filename: "notes.txt", contentType: "text/plain" });
  assert.equal(badMimeImg.status, 400);

  const spoofedImg = await request(app)
    .post("/api/auth/upload-image")
    .attach("image", Buffer.from("NOT_REAL_PNG_MAGIC_BYTES"), { filename: "spoof.png", contentType: "image/png" });
  assert.equal(spoofedImg.status, 400);

  const badMimePdf = await request(app)
    .post("/api/resumes/upload")
    .set("Authorization", authHeader)
    .attach("resume", VALID_1X1_PNG_BUFFER, { filename: "avatar.png", contentType: "image/png" });
  assert.equal(badMimePdf.status, 415);

  const spoofedPdf = await request(app)
    .post("/api/resumes/upload")
    .set("Authorization", authHeader)
    .attach("resume", Buffer.from("NOT_A_PDF_MAGIC_HEADER"), { filename: "fake.pdf", contentType: "application/pdf" });
  assert.equal(spoofedPdf.status, 415);
  assert.equal(spoofedPdf.body.code, "INVALID_PDF_SIGNATURE");

  // 4. Valid profile image & valid PDF resume uploads pass Multer 2.x parsing cleanly
  const validImg = await request(app)
    .post("/api/auth/upload-image")
    .attach("image", VALID_1X1_PNG_BUFFER, { filename: "avatar.png", contentType: "image/png" });
  assert.equal(validImg.status, 200);
  assert.equal(validImg.body.storage, "cloudinary");
  assert.ok(validImg.body.imageUrl.startsWith("https://res.cloudinary.com/"));

  // Verify Multer 2.x PDF resume middleware directly captures full buffer + metadata
  const express = require("express");
  const { handleResumeUpload } = require("../../middlewares/resumeUploadMiddleware");
  const pdfTestApp = express();
  pdfTestApp.post("/test-pdf", handleResumeUpload("resume"), (req, res) => {
    res.status(200).json({
      originalname: req.file?.originalname,
      mimetype: req.file?.mimetype,
      size: req.file?.size,
      isPdfHeader: req.file?.buffer?.subarray(0, 5).toString("ascii") === "%PDF-",
    });
  });
  const syntheticPdf = buildSyntheticPdfBuffer();
  const validPdf = await request(pdfTestApp)
    .post("/test-pdf")
    .attach("resume", syntheticPdf, { filename: "candidate.pdf", contentType: "application/pdf" });
  assert.equal(validPdf.status, 200);
  assert.equal(validPdf.body.originalname, "candidate.pdf");
  assert.equal(validPdf.body.mimetype, "application/pdf");
  assert.equal(validPdf.body.size, syntheticPdf.length);
  assert.equal(validPdf.body.isPdfHeader, true);
});
