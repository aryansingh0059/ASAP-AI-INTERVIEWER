const test = require("node:test");
const assert = require("node:assert/strict");

const { createResumeSessionController } = require("../controllers/resumeSessionController");
const sessionController = require("../controllers/sessionController");
const questionController = require("../controllers/questionController");
const Session = require("../models/Session");
const Question = require("../models/Question");

const USER_A = "65f1a2b3c4d5e6f7a8b9c001";
const USER_B = "65f1a2b3c4d5e6f7a8b9c002";
const RESUME_1 = "65f1a2b3c4d5e6f7a8b9c010";
const SESSION_1 = "65f1a2b3c4d5e6f7a8b9c020";
const QUESTION_1 = "65f1a2b3c4d5e6f7a8b9c030";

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

test("resumeSessionController supports sync 201, async BullMQ 202, idempotency, retry, and regenerate", async () => {
  const sessionRecord = {
    _id: SESSION_1,
    user: USER_A,
    mode: "resume",
    resume: RESUME_1,
    role: "Full Stack Engineer",
    experience: "2",
    topicsToFocus: "React, Node.js",
    generationStatus: "queued",
    generationStage: "queued",
    generationProgress: 0,
    generationJobId: `resume-session-${SESSION_1}-initial`,
    questions: [],
    toObject() {
      return { ...this };
    },
    async save() {
      return this;
    },
  };

  let enqueuedJobs = [];
  const fakeService = {
    async createPendingResumeSession({ config }) {
      if (config.idempotencyKey === "idem-existing") {
        return {
          deduplicated: true,
          session: { ...sessionRecord, generationStatus: "completed" },
        };
      }
      return { deduplicated: false, session: sessionRecord };
    },
    async executeQuestionGeneration({ operation }) {
      return {
        ...sessionRecord,
        generationStatus: "completed",
        generationStage: "completed",
        generationProgress: 100,
        lastOp: operation,
        questions: [{ _id: QUESTION_1, question: "Explain your React state flow?" }],
      };
    },
    async getOwnedSessionStatus({ sessionId, userId }) {
      if (String(userId) !== USER_A) {
        const err = new Error("Forbidden");
        err.statusCode = 403;
        throw err;
      }
      return {
        sessionId,
        generationStatus: "completed",
        generationStage: "completed",
        generationProgress: 100,
        session: { ...sessionRecord, generationStatus: "completed" },
      };
    },
  };

  // Sync mode -> 201
  const syncCtrl = createResumeSessionController({
    questionService: fakeService,
    isQueueReadyFn: async () => false,
    SessionModel: { async findById() { return sessionRecord; } },
  });

  const validBody = {
    resumeId: RESUME_1,
    targetRole: "Full Stack Engineer",
    experienceLevel: "2",
    difficulty: "Intermediate",
    interviewType: "Mixed",
    preferredDurationMinutes: 30,
    questionCount: 10,
  };

  const syncRes = createMockRes();
  await syncCtrl.createResumeSession({ user: { id: USER_A }, body: validBody }, syncRes);
  assert.equal(syncRes.statusCode, 201);
  assert.equal(syncRes.body.generationStatus, "completed");
  assert.equal(syncRes.body.session.questions.length, 1);

  // Invalid config -> 400
  const badRes = createMockRes();
  await syncCtrl.createResumeSession(
    { user: { id: USER_A }, body: { ...validBody, difficulty: "Impossible" } },
    badRes
  );
  assert.equal(badRes.statusCode, 400);

  // Async BullMQ mode -> 202
  const asyncCtrl = createResumeSessionController({
    questionService: fakeService,
    isQueueReadyFn: async () => true,
    enqueueJobFn: async (payload) => {
      enqueuedJobs.push(payload);
      return { jobId: payload.jobId };
    },
    SessionModel: { async findById() { return sessionRecord; } },
  });

  const asyncRes = createMockRes();
  await asyncCtrl.createResumeSession({ user: { id: USER_A }, body: validBody }, asyncRes);
  assert.equal(asyncRes.statusCode, 202);
  assert.equal(asyncRes.body.generationStatus, "queued");
  assert.equal(enqueuedJobs.length, 1);
  assert.equal(enqueuedJobs[0].resumeId, undefined); // minimal session/user identifiers only

  // Idempotency replay -> 200 deduplicated
  const replayRes = createMockRes();
  await syncCtrl.createResumeSession(
    { user: { id: USER_A }, body: { ...validBody, idempotencyKey: "idem-existing" } },
    replayRes
  );
  assert.equal(replayRes.statusCode, 200);
  assert.equal(replayRes.body.deduplicated, true);

  // Retry failed session -> 200 sync
  sessionRecord.generationStatus = "failed";
  const retryRes = createMockRes();
  await syncCtrl.retryResumeSession({ user: { id: USER_A }, params: { id: SESSION_1 } }, retryRes);
  assert.equal(retryRes.statusCode, 200);
  assert.equal(retryRes.body.generationStatus, "completed");

  // Cross-user regenerate blocked -> 403
  sessionRecord.generationStatus = "completed";
  const forbiddenRegen = createMockRes();
  await syncCtrl.regenerateResumeSessionQuestions(
    { user: { id: USER_B }, params: { id: SESSION_1 }, body: { mode: "append", questionCount: 5 } },
    forbiddenRegen
  );
  assert.equal(forbiddenRegen.statusCode, 403);
});

test("existing Mode 1 sessionController and questionController enforce strict ownership without breaking owner flow", async () => {
  const origSessionFindById = Session.findById;
  const origQuestionFindById = Question.findById;
  const origQuestionInsertMany = Question.insertMany;

  const ownedSessionDoc = {
    _id: SESSION_1,
    user: USER_A,
    mode: "domain",
    role: "React Developer",
    questions: [QUESTION_1],
    async save() {
      return this;
    },
  };
  const ownedQuestionDoc = {
    _id: QUESTION_1,
    session: SESSION_1,
    question: "What is Virtual DOM?",
    answer: "In-memory UI representation",
    note: "",
    isPinned: false,
    async save() {
      return this;
    },
  };

  Session.findById = () => {
    const chain = {
      select() { return chain; },
      populate() { return chain; },
      exec: async () => ownedSessionDoc,
      then(resolve, reject) {
        return Promise.resolve(ownedSessionDoc).then(resolve, reject);
      },
    };
    return chain;
  };
  Question.findById = async () => ownedQuestionDoc;
  Question.insertMany = async (docs) =>
    docs.map((d, i) => ({ _id: `q-${i}`, ...d }));

  try {
    // Owner can read Mode 1 session
    const ownerRead = createMockRes();
    await sessionController.getSessionById({ user: { id: USER_A }, params: { id: SESSION_1 } }, ownerRead);
    assert.equal(ownerRead.statusCode, 200);
    assert.equal(ownerRead.body.success, true);

    // Cross-user read blocked with 403
    const otherRead = createMockRes();
    await sessionController.getSessionById({ user: { id: USER_B }, params: { id: SESSION_1 } }, otherRead);
    assert.equal(otherRead.statusCode, 403);

    // Cross-user pin & note blocked with 403
    const otherPin = createMockRes();
    await questionController.togglePinQuestion({ user: { id: USER_B }, params: { id: QUESTION_1 } }, otherPin);
    assert.equal(otherPin.statusCode, 403);

    const otherNote = createMockRes();
    await questionController.updateQuestionNote(
      { user: { id: USER_B }, params: { id: QUESTION_1 }, body: { note: "hijack" } },
      otherNote
    );
    assert.equal(otherNote.statusCode, 403);

    // Owner pin, note, and Mode 1 addQuestions succeed identically
    const ownerPin = createMockRes();
    await questionController.togglePinQuestion({ user: { id: USER_A }, params: { id: QUESTION_1 } }, ownerPin);
    assert.equal(ownerPin.statusCode, 200);
    assert.equal(ownerPin.body.question.isPinned, true);

    const ownerNote = createMockRes();
    await questionController.updateQuestionNote(
      { user: { id: USER_A }, params: { id: QUESTION_1 }, body: { note: "Remember fiber tree" } },
      ownerNote
    );
    assert.equal(ownerNote.statusCode, 200);
    assert.equal(ownerNote.body.question.note, "Remember fiber tree");

    const ownerAdd = createMockRes();
    await questionController.addQuestionsToSession(
      { user: { id: USER_A }, body: { sessionId: SESSION_1, questions: [{ question: "Q2?", answer: "A2" }] } },
      ownerAdd
    );
    assert.equal(ownerAdd.statusCode, 201);
  } finally {
    Session.findById = origSessionFindById;
    Question.findById = origQuestionFindById;
    Question.insertMany = origQuestionInsertMany;
  }
});
