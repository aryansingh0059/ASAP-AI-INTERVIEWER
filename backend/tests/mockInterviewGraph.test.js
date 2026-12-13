const test = require("node:test");
const assert = require("node:assert/strict");
const { Command } = require("@langchain/langgraph");

const { createInMemoryCheckpointer } = require("../services/interview/interviewCheckpointer");
const { createInterviewGraph } = require("../services/interview/interviewGraph");

const buildMockAI = ({
  followUpDecision = "next_topic",
  onGenerate = null,
} = {}) => {
  let qCounter = 0;
  let evalCounter = 0;

  return {
    async generateStructuredOutput({ operation, userPrompt, schema }) {
      if (typeof onGenerate === "function") {
        onGenerate({ operation, userPrompt });
      }

      if (operation === "interview_evaluation") {
        return {
          data: schema.parse({
            overallScore: 84,
            strengths: ["Clear REST API design", "Solid Redis trade-off reasoning"],
            improvements: ["Mention cache stampede protection explicitly"],
            summary: "Strong backend performance grounded in submitted answers.",
          }),
          provider: "gemini",
          model: "gemini-2.5-flash",
        };
      }

      // Distinguish answer evaluation vs next question by prompt rubric
      if (userPrompt.includes("Score each dimension strictly from 0 to 100")) {
        evalCounter += 1;
        const action =
          typeof followUpDecision === "function"
            ? followUpDecision(evalCounter)
            : followUpDecision;

        return {
          data: schema.parse({
            technicalAccuracy: 80,
            conceptualUnderstanding: 82,
            relevance: 90,
            completeness: 75,
            problemSolving: 78,
            communicationClarity: 85,
            evidenceBasedFeedback: `Evaluated response #${evalCounter} based strictly on submitted explanation.`,
            strengths: ["Accurate fundamentals"],
            gaps: ["Missing failure-mode edge case"],
            suggestedFollowUpAction: action,
          }),
          provider: "gemini",
          model: "gemini-2.5-flash",
        };
      }

      qCounter += 1;
      const isFollowUp = userPrompt.includes("Adaptive Follow-Up Context:");
      return {
        data: schema.parse({
          question: isFollowUp
            ? `Follow-up question #${qCounter}: How would you handle failover edge cases?`
            : `Interview question #${qCounter}: Explain topic ${qCounter} architecture?`,
          topic: isFollowUp ? "Follow-Up Depth" : `Topic-${qCounter}`,
          category: "Technical",
          resumeSection: "Projects",
          evidence: "Built distributed API",
          isResumeGrounded: true,
        }),
        provider: "gemini",
        model: "gemini-2.5-flash",
      };
    },
  };
};

test("LangGraph pauses for real candidate input, enforces maxFollowUpsPerTopic, and persists across re-instantiated graphs", async () => {
  const checkpointer = createInMemoryCheckpointer();
  let currentMs = 1_700_000_000_000;
  const nowFn = () => currentMs;

  // Always request follow_up so we prove deterministic server cap (maxFollowUpsPerTopic=1) overrides AI!
  const mockAI = buildMockAI({ followUpDecision: "follow_up" });

  const graphA = createInterviewGraph({
    checkpointer,
    aiService: mockAI,
    nowFn,
  });

  const threadConfig = { configurable: { thread_id: "thread-persist-1" } };

  const startState = await graphA.invoke(
    {
      interviewId: "int-1",
      userId: "user-1",
      targetRole: "Backend Engineer",
      difficulty: "Intermediate",
      interviewType: "Technical",
      focusAreas: ["Node.js", "Redis"],
      language: "English",
      durationMinutes: 20,
      maxQuestions: 4,
      maxFollowUpsPerTopic: 1,
    },
    threadConfig
  );

  // Graph paused at waitForCandidateInput with Question 1 (zero fake candidate answers generated)
  assert.equal(startState.interviewStatus, "in_progress");
  assert.equal(startState.candidateAnswers.length, 0);
  assert.equal(startState.currentQuestion.index, 1);
  assert.ok(startState.__interrupt__?.length > 0);

  // Re-instantiate Graph B with the same checkpointer (simulates server restart / page reload reconnect)
  const graphB = createInterviewGraph({
    checkpointer,
    aiService: mockAI,
    nowFn,
  });

  // Turn 1 answer -> followUpCount was 0 < 1 -> transitions to adaptive follow-up (Q2)
  const afterTurn1 = await graphB.invoke(
    new Command({
      resume: {
        action: "answer",
        answerText: "We used stateless JWT auth with Redis cache-aside.",
        idempotencyKey: "k1",
      },
    }),
    threadConfig
  );

  assert.equal(afterTurn1.candidateAnswers.length, 1);
  assert.equal(afterTurn1.evaluations.length, 1);
  assert.equal(afterTurn1.followUpCount, 1);
  assert.equal(afterTurn1.currentQuestion.isFollowUp, true);
  assert.equal(afterTurn1.currentQuestion.index, 2);

  // Turn 2 answer -> AI still says "follow_up", but followUpCount===1 === maxFollowUpsPerTopic -> server forces next_topic (Q3)
  const afterTurn2 = await graphB.invoke(
    new Command({
      resume: {
        action: "answer",
        answerText: "On Redis outage we fail open cleanly to MongoDB.",
        idempotencyKey: "k2",
      },
    }),
    threadConfig
  );

  assert.equal(afterTurn2.followUpCount, 0);
  assert.equal(afterTurn2.currentQuestion.isFollowUp, false);
  assert.equal(afterTurn2.currentQuestion.index, 3);

  // Turn 3 skipped -> never triggers follow-up or answer evaluation -> moves to Q4
  const afterSkip = await graphB.invoke(
    new Command({
      resume: {
        action: "skip",
        idempotencyKey: "k3",
      },
    }),
    threadConfig
  );

  assert.equal(afterSkip.candidateAnswers.length, 3);
  assert.equal(afterSkip.candidateAnswers[2].skipped, true);
  assert.equal(afterSkip.evaluations.length, 2); // Skipped turn was NOT evaluated
  assert.equal(afterSkip.currentQuestion.index, 4);

  // Turn 4 (hits maxQuestions=4) -> deterministically transitions to finalizeInterview
  const finished = await graphB.invoke(
    new Command({
      resume: {
        action: "answer",
        answerText: "Use compound indexes covering query filter and sort fields.",
        idempotencyKey: "k4",
      },
    }),
    threadConfig
  );

  assert.equal(finished.interviewStatus, "completed");
  assert.equal(finished.currentQuestion, null);
  assert.equal(finished.finalSummary.answeredCount, 3);
  assert.equal(finished.finalSummary.skippedCount, 1);
  assert.equal(finished.finalSummary.overallScore, 84);
});

test("LangGraph enforces server-side deadline expiry deterministically", async () => {
  const checkpointer = createInMemoryCheckpointer();
  let currentMs = 1_700_000_000_000;
  const mockAI = buildMockAI();

  const graph = createInterviewGraph({
    checkpointer,
    aiService: mockAI,
    nowFn: () => currentMs,
  });

  const cfg = { configurable: { thread_id: "thread-expiry-1" } };

  await graph.invoke(
    {
      interviewId: "int-exp",
      userId: "user-1",
      targetRole: "Frontend Engineer",
      difficulty: "Beginner",
      interviewType: "Mixed",
      focusAreas: ["React"],
      durationMinutes: 10,
      maxQuestions: 5,
    },
    cfg
  );

  // Advance server clock beyond 10 minute deadline
  currentMs += 11 * 60_000;

  const expiredState = await graph.invoke(
    new Command({
      resume: {
        action: "answer",
        answerText: "Late answer after deadline",
        idempotencyKey: "late-1",
      },
    }),
    cfg
  );

  assert.equal(expiredState.interviewStatus, "expired");
  assert.equal(expiredState.candidateAnswers.length, 0);
  assert.equal(expiredState.finalSummary.answeredCount, 0);
  assert.equal(expiredState.finalSummary.overallScore, 0);
});
