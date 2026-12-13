const test = require("node:test");
const assert = require("node:assert/strict");

const { createInMemoryCheckpointer } = require("../services/interview/interviewCheckpointer");
const { createMockInterviewService } = require("../services/interview/mockInterviewService");

const USER_A = "65f1a2b3c4d5e6f7a8b9c001";
const USER_B = "65f1a2b3c4d5e6f7a8b9c002";

const createInMemoryInterviewModel = () => {
  const records = [];
  let seq = 1;

  const wrap = (raw) => ({
    ...raw,
    toObject() {
      const { toObject: _t, save: _s, ...rest } = this;
      return JSON.parse(JSON.stringify(rest));
    },
    async save() {
      const idx = records.findIndex((r) => String(r._id) === String(this._id));
      const copy = this.toObject();
      if (idx === -1) records.push(copy);
      else records[idx] = copy;
      return this;
    },
  });

  function Model(data = {}) {
    return wrap({
      _id: `65f1a2b3c4d5e6f7a8b9f${String(seq++).padStart(3, "0")}`,
      turns: [],
      coveredTopics: [],
      processedIdempotencyKeys: [],
      inFlightRequestId: null,
      inFlightSince: null,
      createdAt: new Date(),
      ...data,
    });
  }

  Model.findById = async (id) => {
    const found = records.find((r) => String(r._id) === String(id));
    return found ? wrap(found) : null;
  };

  Model.findOne = async (filter) => {
    const found = records.find((r) =>
      Object.entries(filter).every(([k, v]) => String(r[k]) === String(v))
    );
    return found ? wrap(found) : null;
  };

  Model.find = () => {
    const exec = async () => records.map((r) => wrap(r));
    const chain = {
      sort() { return chain; },
      select() { return chain; },
      then(resolve, reject) { return exec().then(resolve, reject); },
    };
    return chain;
  };

  Model.findOneAndUpdate = async (filter, update) => {
    const idx = records.findIndex((r) => {
      if (String(r._id) !== String(filter._id)) return false;
      // Atomic check: only acquire if no active non-stale lock
      if (r.inFlightRequestId) return false;
      return true;
    });
    if (idx === -1) return null;
    records[idx] = { ...records[idx], ...(update.$set || {}) };
    return wrap(records[idx]);
  };

  Model.updateOne = async (filter, update) => {
    const idx = records.findIndex(
      (r) =>
        String(r._id) === String(filter._id) &&
        String(r.inFlightRequestId) === String(filter.inFlightRequestId)
    );
    if (idx !== -1 && update.$set) {
      records[idx] = { ...records[idx], ...update.$set };
    }
  };

  return { Model, records };
};

const createSlowOrFailingAIService = ({ delayMs = 0, failOnSecondCall = false } = {}) => {
  let count = 0;
  return {
    async generateStructuredOutput({ operation, userPrompt, schema }) {
      count += 1;
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      if (failOnSecondCall && count === 2) {
        const err = new Error("Simulated transient AI failure");
        err.category = "TRANSIENT";
        err.statusCode = 502;
        throw err;
      }

      if (operation === "interview_evaluation") {
        return {
          data: schema.parse({
            overallScore: 88,
            strengths: ["Concise explanation"],
            improvements: ["Discuss monitoring"],
            summary: "Solid performance.",
          }),
        };
      }

      if (userPrompt.includes("Score each dimension strictly from 0 to 100")) {
        return {
          data: schema.parse({
            technicalAccuracy: 85,
            conceptualUnderstanding: 88,
            relevance: 92,
            completeness: 84,
            problemSolving: 86,
            communicationClarity: 90,
            evidenceBasedFeedback: "Candidate clearly explained their reasoning.",
            strengths: ["Structured"],
            gaps: [],
            suggestedFollowUpAction: "next_topic",
          }),
        };
      }

      return {
        data: schema.parse({
          question: `Question #${count}: Explain database indexing?`,
          topic: `Topic-${count}`,
          category: "Technical",
          resumeSection: "",
          evidence: "",
          isResumeGrounded: false,
        }),
      };
    },
  };
};

test("mockInterviewService handles idempotency, concurrent locks (409), ownership (403), spoiler hiding, and AI failure retry recovery", async () => {
  const { Model } = createInMemoryInterviewModel();
  const checkpointer = createInMemoryCheckpointer();
  let currentMs = 1_700_000_000_000;

  const svc = createMockInterviewService({
    MockInterviewModel: Model,
    getCheckpointerFn: async () => checkpointer,
    cacheService: {
      async getJson() { return { hit: false }; },
      async setJson() { return true; },
      async del() { return 1; },
      async acquireLock() { return { acquired: false, token: null, skipped: true }; },
      async releaseLock() { return false; },
    },
    aiService: createSlowOrFailingAIService({ delayMs: 25, failOnSecondCall: true }),
    nowFn: () => currentMs,
  });

  const started = await svc.startInterview({
    userId: USER_A,
    config: {
      resumeId: null,
      targetRole: "Backend Engineer",
      difficulty: "Intermediate",
      interviewType: "Technical",
      durationMinutes: 15,
      focusAreas: ["Databases"],
      language: "English",
      maxQuestions: 3,
    },
  });

  const id = started.interview._id;
  assert.equal(started.interview.status, "in_progress");
  assert.ok(started.interview.currentQuestion.text);

  // Ownership check
  await assert.rejects(
    () => svc.getInterviewState({ interviewId: id, userId: USER_B }),
    (err) => err.statusCode === 403 && err.code === "FORBIDDEN"
  );

  // Call #2 fails mid-turn (simulated transient AI outage) -> DB must NOT record partial turn, lock must release cleanly
  await assert.rejects(
    () =>
      svc.submitAnswer({
        interviewId: id,
        userId: USER_A,
        answerText: "B-tree indexes speed up range and equality lookups.",
        idempotencyKey: "turn-retry-key",
      }),
    (err) => err.category === "TRANSIENT"
  );

  const afterFailure = await svc.getInterviewState({ interviewId: id, userId: USER_A });
  assert.equal(afterFailure.turns.length, 0);
  assert.equal(afterFailure.currentQuestion.index, 1);

  // Concurrent double submit with same answer: one wins, simultaneous second hits 409 TURN_IN_PROGRESS
  const [res1, res2] = await Promise.allSettled([
    svc.submitAnswer({
      interviewId: id,
      userId: USER_A,
      answerText: "B-tree indexes speed up range and equality lookups.",
      idempotencyKey: "turn-retry-key",
    }),
    svc.submitAnswer({
      interviewId: id,
      userId: USER_A,
      answerText: "B-tree indexes speed up range and equality lookups.",
      idempotencyKey: "different-key-concurrent",
    }),
  ]);

  assert.equal(res1.status, "fulfilled");
  assert.equal(res2.status, "rejected");
  assert.equal(res2.reason.statusCode, 409);
  assert.equal(res2.reason.code, "TURN_IN_PROGRESS");

  // Mid-interview spoiler protection: turns[0].evaluation must be null while in_progress
  assert.equal(res1.value.interview.status, "in_progress");
  assert.equal(res1.value.interview.turns.length, 1);
  assert.equal(res1.value.interview.turns[0].evaluation, null);
  assert.equal(res1.value.interview.finalSummary, null);

  // Idempotent replay with same key returns saved transition without running AI again
  const replay = await svc.submitAnswer({
    interviewId: id,
    userId: USER_A,
    answerText: "B-tree indexes speed up range and equality lookups.",
    idempotencyKey: "turn-retry-key",
  });
  assert.equal(replay.deduplicated, true);
  assert.equal(replay.interview.turns.length, 1);

  // Idempotent early end reveals evaluations & summary, second end returns alreadyEnded=true
  const ended1 = await svc.endInterview({ interviewId: id, userId: USER_A });
  assert.equal(ended1.alreadyEnded, false);
  assert.equal(ended1.interview.status, "ended_early");
  assert.ok(ended1.interview.finalSummary);
  assert.ok(ended1.interview.turns[0].evaluation);

  const ended2 = await svc.endInterview({ interviewId: id, userId: USER_A });
  assert.equal(ended2.alreadyEnded, true);
  assert.equal(ended2.interview.status, "ended_early");
});

test("mockInterviewService enforces server deadline expiry across GET and POST answer", async () => {
  const { Model } = createInMemoryInterviewModel();
  const checkpointer = createInMemoryCheckpointer();
  let currentMs = 1_700_000_000_000;

  const svc = createMockInterviewService({
    MockInterviewModel: Model,
    getCheckpointerFn: async () => checkpointer,
    cacheService: {
      async getJson() { return { hit: false }; },
      async setJson() { return true; },
      async del() { return 1; },
      async acquireLock() { return { acquired: false, token: null, skipped: true }; },
      async releaseLock() { return false; },
    },
    aiService: createSlowOrFailingAIService(),
    nowFn: () => currentMs,
  });

  const started = await svc.startInterview({
    userId: USER_A,
    config: {
      resumeId: null,
      targetRole: "React Developer",
      difficulty: "Beginner",
      interviewType: "Mixed",
      durationMinutes: 10,
      focusAreas: ["Hooks"],
      language: "English",
    },
  });

  // Jump past 10-minute deadline
  currentMs += 11 * 60_000;

  // Submitting answer after expiry rejects with 409 INTERVIEW_EXPIRED and attaches finalized summary
  await assert.rejects(
    () =>
      svc.submitAnswer({
        interviewId: started.interview._id,
        userId: USER_A,
        answerText: "Late submission",
      }),
    (err) => err.statusCode === 409 && err.code === "INTERVIEW_EXPIRED" && err.interview?.status === "expired"
  );

  // Subsequent GET recovers finalized expired state cleanly
  const state = await svc.getInterviewState({
    interviewId: started.interview._id,
    userId: USER_A,
  });
  assert.equal(state.status, "expired");
  assert.ok(state.finalSummary);
});
