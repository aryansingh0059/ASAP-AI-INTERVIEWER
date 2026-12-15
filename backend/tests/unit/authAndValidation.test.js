const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const jwt = require("jsonwebtoken");

const User = require("../../models/User");
const { protect } = require("../../middlewares/authMiddleware");
const {
  generateQuestionsInputSchema,
  generateExplanationInputSchema,
  interviewQuestionsOutputSchema,
  resumeInterviewConfigSchema,
  resumeRegenerateInputSchema,
  mockInterviewCreateSchema,
  mockInterviewAnswerSchema,
  assessmentReportAIOutputSchema,
} = require("../../validators/aiSchemas");
const {
  RUBRIC_DEFINITIONS,
  getRubricForInterviewType,
  computeWeightedTurnScore,
  aggregateReportMetrics,
} = require("../../services/assessment/rubricRegistry");
const { startWorkerHeartbeat, stopWorkerHeartbeat } = require("../../utils/workerHeartbeat");

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

test("protect middleware enforces Bearer JWT validity, expiry, signature, and existing user", async () => {
  const origSecret = process.env.JWT_SECRET;
  const origFindById = User.findById;
  process.env.JWT_SECRET = "unit-test-jwt-secret-key-001";

  try {
    // 1. Missing authorization header -> 401
    {
      const res = createMockRes();
      let nextCalled = false;
      await protect({ headers: {} }, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 401);
    }

    // 2. Malformed Bearer token -> 401
    {
      const res = createMockRes();
      await protect({ headers: { authorization: "Bearer not-a-jwt" } }, res, () => {});
      assert.equal(res.statusCode, 401);
    }

    // 3. Expired token -> 401
    {
      const expired = jwt.sign({ id: "507f1f77bcf86cd799430011" }, process.env.JWT_SECRET, {
        expiresIn: "-10s",
      });
      const res = createMockRes();
      await protect({ headers: { authorization: `Bearer ${expired}` } }, res, () => {});
      assert.equal(res.statusCode, 401);
    }

    // 4. Token signed with wrong secret -> 401
    {
      const badSig = jwt.sign({ id: "507f1f77bcf86cd799430011" }, "different-secret");
      const res = createMockRes();
      await protect({ headers: { authorization: `Bearer ${badSig}` } }, res, () => {});
      assert.equal(res.statusCode, 401);
    }

    // 5. Deleted user -> 401
    {
      User.findById = () => ({ select: async () => null });
      const valid = jwt.sign({ id: "507f1f77bcf86cd799430011" }, process.env.JWT_SECRET);
      const res = createMockRes();
      await protect({ headers: { authorization: `Bearer ${valid}` } }, res, () => {});
      assert.equal(res.statusCode, 401);
    }

    // 6. Valid token & existing user -> calls next() and attaches req.user
    {
      const fakeUser = { _id: "507f1f77bcf86cd799430011", name: "Test User" };
      User.findById = () => ({ select: async () => fakeUser });
      const valid = jwt.sign({ id: fakeUser._id }, process.env.JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${valid}` } };
      const res = createMockRes();
      let nextCalled = false;
      await protect(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.deepEqual(req.user, fakeUser);
    }
  } finally {
    process.env.JWT_SECRET = origSecret;
    User.findById = origFindById;
  }
});

test("Zod input and output schemas enforce boundaries, enums, and score limits", () => {
  assert.equal(
    generateQuestionsInputSchema.safeParse({
      role: "Backend Engineer",
      experience: 3,
      topicsToFocus: "Redis",
      numberOfQuestions: 10,
    }).success,
    true
  );

  assert.equal(
    generateQuestionsInputSchema.safeParse({
      role: "",
      experience: "2",
      topicsToFocus: "Redis",
      numberOfQuestions: 31,
    }).success,
    false
  );

  assert.equal(generateExplanationInputSchema.safeParse({ question: "" }).success, false);
  assert.equal(interviewQuestionsOutputSchema.safeParse([]).success, false);

  assert.equal(
    resumeInterviewConfigSchema.safeParse({
      resumeId: "507f1f77bcf86cd799430011",
      targetRole: "Backend Engineer",
      experienceLevel: "2-4 years",
      difficulty: "Hardcore", // invalid enum
      interviewType: "Technical",
      preferredDurationMinutes: 30,
      questionCount: 10,
    }).success,
    false
  );

  assert.equal(
    resumeRegenerateInputSchema.safeParse({ mode: "append", questionCount: 5 }).success,
    true
  );
  assert.equal(
    resumeRegenerateInputSchema.safeParse({ mode: "destroy", questionCount: 5 }).success,
    false
  );

  assert.equal(
    mockInterviewCreateSchema.safeParse({
      targetRole: "Backend Engineer",
      difficulty: "Intermediate",
      interviewType: "Technical",
      durationMinutes: 20,
    }).success,
    true
  );

  assert.equal(mockInterviewAnswerSchema.safeParse({ answerText: "" }).success, false);

  // Out-of-range criterion score > 100 rejected
  const badReport = assessmentReportAIOutputSchema.safeParse({
    executiveSummary: "Solid summary",
    technicalStrengths: ["Good"],
    areasForImprovement: ["Edge cases"],
    missingConcepts: [],
    learningRecommendations: [],
    turnAssessments: [
      {
        questionId: "q1",
        feedback: "Clear explanation",
        suggestedImprovedAnswer: "Mention locking",
        insufficientEvidence: false,
        criterionScores: { technicalAccuracy: 105 },
      },
    ],
  });
  assert.equal(badReport.success, false);
});

test("Rubric registry, turn scoring, aggregation boundaries, and worker heartbeat work deterministically", () => {
  for (const rubric of Object.values(RUBRIC_DEFINITIONS)) {
    const sum = rubric.criteria.reduce((acc, c) => acc + c.weight, 0);
    assert.ok(Math.abs(sum - 1.0) < 1e-6);
  }

  const behavioral = getRubricForInterviewType("Behavioral");
  assert.equal(behavioral.rubricId, "behavioral");
  assert.equal(getRubricForInterviewType("UnknownType").rubricId, "mixed");

  const techRubric = getRubricForInterviewType("Technical");
  const { turnScore } = computeWeightedTurnScore(techRubric, {
    technicalAccuracy: 100,
    conceptualUnderstanding: 100,
    answerRelevance: 100,
    problemSolvingAbility: 100,
    communicationClarity: 100,
  });
  assert.equal(turnScore, 100);

  const aggEmpty = aggregateReportMetrics({ questionReviews: [], rubric: techRubric });
  assert.equal(aggEmpty.overallScore, 0);
  assert.equal(aggEmpty.answeredCount, 0);

  // Heartbeat creation & shutdown cleanup
  const hbPath = path.join(os.tmpdir(), `asap-hb-${Date.now()}.tmp`);
  startWorkerHeartbeat({ filePath: hbPath, intervalMs: 60000 });
  assert.equal(fs.existsSync(hbPath), true);
  stopWorkerHeartbeat(hbPath);
  assert.equal(fs.existsSync(hbPath), false);
});
