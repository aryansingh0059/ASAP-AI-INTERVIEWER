const test = require("node:test");
const assert = require("node:assert/strict");

const { createMockInterviewController } = require("../controllers/mockInterviewController");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");

const USER_A = "65f1a2b3c4d5e6f7a8b9c001";
const INTERVIEW_ID = "65f1a2b3c4d5e6f7a8b9f001";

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

test("mockInterviewController validates requests, maps errors safely, and serves all 6 endpoints", async () => {
  const sampleInterview = {
    _id: INTERVIEW_ID,
    targetRole: "Full Stack Engineer",
    status: "in_progress",
    currentQuestion: { index: 1, text: "Explain event loop?" },
  };

  const fakeService = {
    async startInterview() {
      return { deduplicated: false, interview: sampleInterview };
    },
    async listUserInterviews() {
      return [sampleInterview];
    },
    async getInterviewState() {
      return sampleInterview;
    },
    async submitAnswer({ answerText }) {
      if (answerText === "EXPIRED_SIM") {
        const err = new ResumeProcessingError({
          message: "Expired",
          code: "INTERVIEW_EXPIRED",
          statusCode: 409,
        });
        err.interview = { ...sampleInterview, status: "expired" };
        throw err;
      }
      return { deduplicated: false, interview: sampleInterview };
    },
    async skipQuestion() {
      return { deduplicated: false, interview: sampleInterview };
    },
    async endInterview() {
      return { alreadyEnded: false, interview: { ...sampleInterview, status: "ended_early" } };
    },
  };

  const ctrl = createMockInterviewController({ interviewService: fakeService });

  // POST / -> 201
  const startRes = createMockRes();
  await ctrl.startInterview(
    {
      user: { id: USER_A },
      body: {
        targetRole: "Full Stack Engineer",
        difficulty: "Intermediate",
        interviewType: "Mixed",
        durationMinutes: 20,
      },
    },
    startRes
  );
  assert.equal(startRes.statusCode, 201);
  assert.equal(startRes.body.interview._id, INTERVIEW_ID);

  // Invalid duration -> 400
  const badStart = createMockRes();
  await ctrl.startInterview(
    {
      user: { id: USER_A },
      body: {
        targetRole: "Full Stack Engineer",
        difficulty: "Intermediate",
        interviewType: "Mixed",
        durationMinutes: 99,
      },
    },
    badStart
  );
  assert.equal(badStart.statusCode, 400);

  // Empty answer -> 400
  const badAnswer = createMockRes();
  await ctrl.submitAnswer(
    { user: { id: USER_A }, params: { id: INTERVIEW_ID }, body: { answerText: "   " } },
    badAnswer
  );
  assert.equal(badAnswer.statusCode, 400);

  // Expired interview -> 409 with interview snapshot
  const expiredRes = createMockRes();
  await ctrl.submitAnswer(
    { user: { id: USER_A }, params: { id: INTERVIEW_ID }, body: { answerText: "EXPIRED_SIM" } },
    expiredRes
  );
  assert.equal(expiredRes.statusCode, 409);
  assert.equal(expiredRes.body.code, "INTERVIEW_EXPIRED");
  assert.equal(expiredRes.body.interview.status, "expired");

  // GET /, GET /:id, POST /:id/skip, POST /:id/end -> 200
  const listRes = createMockRes();
  await ctrl.listInterviews({ user: { id: USER_A } }, listRes);
  assert.equal(listRes.statusCode, 200);
  assert.equal(listRes.body.interviews.length, 1);

  const getRes = createMockRes();
  await ctrl.getInterviewById({ user: { id: USER_A }, params: { id: INTERVIEW_ID } }, getRes);
  assert.equal(getRes.statusCode, 200);

  const skipRes = createMockRes();
  await ctrl.skipQuestion({ user: { id: USER_A }, params: { id: INTERVIEW_ID }, body: {} }, skipRes);
  assert.equal(skipRes.statusCode, 200);

  const endRes = createMockRes();
  await ctrl.endInterview({ user: { id: USER_A }, params: { id: INTERVIEW_ID }, body: {} }, endRes);
  assert.equal(endRes.statusCode, 200);
  assert.equal(endRes.body.interview.status, "ended_early");
});
