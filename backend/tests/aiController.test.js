const test = require("node:test");
const assert = require("node:assert/strict");

const { createAIController } = require("../controllers/aiController");
const { AIServiceError, ErrorCategory } = require("../services/ai/errorClassifier");

const createMockRes = () => {
  const res = {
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
  };
  return res;
};

test("generateInterviewQuestions preserves Mode 1 array contract", async () => {
  const expectedQuestions = [
    { question: "What is React reconciliation?", answer: "Diffing virtual DOM trees." },
    { question: "What is useMemo?", answer: "Memoizes expensive computed values." },
  ];

  const controller = createAIController({
    aiService: {
      generateInterviewQuestions: async (input) => {
        assert.equal(input.role, "Frontend Developer");
        assert.equal(input.experience, "2");
        assert.equal(input.numberOfQuestions, 2);
        return expectedQuestions;
      },
    },
  });

  const req = {
    body: {
      role: "Frontend Developer",
      experience: "2",
      topicsToFocus: "React, Hooks",
      numberOfQuestions: 2,
    },
  };
  const res = createMockRes();

  await controller.generateInterviewQuestions(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, expectedQuestions);
});

test("generateInterviewQuestions returns 400 on missing or invalid input", async () => {
  let called = false;
  const controller = createAIController({
    aiService: {
      generateInterviewQuestions: async () => {
        called = true;
        return [];
      },
    },
  });

  const req = { body: { role: "", experience: "2" } };
  const res = createMockRes();

  await controller.generateInterviewQuestions(req, res);

  assert.equal(called, false);
  assert.equal(res.statusCode, 400);
  assert.ok(typeof res.body.message === "string" && res.body.message.length > 0);
});

test("generateConceptExplanation preserves Mode 1 { title, explanation } contract", async () => {
  const expected = {
    title: "JavaScript Event Loop",
    explanation: "The event loop coordinates call stack and callback queues.",
  };

  const controller = createAIController({
    aiService: {
      generateConceptExplanation: async ({ question }) => {
        assert.equal(question, "How does the event loop work?");
        return expected;
      },
    },
  });

  const req = { body: { question: "How does the event loop work?" } };
  const res = createMockRes();

  await controller.generateConceptExplanation(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, expected);
});

test("generateConceptExplanation maps rate-limit to 429 and timeout to 504 without leaking secrets", async () => {
  const controllerRateLimit = createAIController({
    aiService: {
      generateConceptExplanation: async () => {
        throw new AIServiceError({
          message: "Rate limit hit",
          category: ErrorCategory.RATE_LIMIT,
          statusCode: 429,
        });
      },
    },
  });

  const res429 = createMockRes();
  await controllerRateLimit.generateConceptExplanation({ body: { question: "What is JWT?" } }, res429);
  assert.equal(res429.statusCode, 429);
  assert.match(res429.body.message, /busy/i);

  const controllerTimeout = createAIController({
    aiService: {
      generateConceptExplanation: async () => {
        throw new AIServiceError({
          message: "Timed out",
          category: ErrorCategory.TIMEOUT,
          statusCode: 504,
        });
      },
    },
  });

  const res504 = createMockRes();
  await controllerTimeout.generateConceptExplanation({ body: { question: "What is JWT?" } }, res504);
  assert.equal(res504.statusCode, 504);
  assert.match(res504.body.message, /timed out/i);
});
