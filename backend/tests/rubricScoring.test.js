const test = require("node:test");
const assert = require("node:assert/strict");

const {
  RUBRIC_DEFINITIONS,
  getRubricForInterviewType,
  computeWeightedTurnScore,
  aggregateReportMetrics,
} = require("../services/assessment/rubricRegistry");
const { createAssessmentEngineService } = require("../services/assessment/assessmentEngineService");
const { assessmentReportAIOutputSchema } = require("../validators/aiSchemas");
const AssessmentReport = require("../models/AssessmentReport");

test("All configured rubrics have criteria weights summing strictly to 1.0", () => {
  for (const [type, rubric] of Object.entries(RUBRIC_DEFINITIONS)) {
    const sum = rubric.criteria.reduce((acc, c) => acc + c.weight, 0);
    assert.ok(
      Math.abs(sum - 1.0) < 1e-6,
      `Expected ${type} rubric weights to sum to 1.0, got ${sum}`
    );
    assert.ok(rubric.rubricId && rubric.rubricVersion);
  }

  // Fallback for unknown types defaults cleanly to Mixed
  const fallback = getRubricForInterviewType("UnknownType");
  assert.equal(fallback.rubricId, "mixed");
});

test("computeWeightedTurnScore computes exact Technical weights deterministically", () => {
  const techRubric = getRubricForInterviewType("Technical");
  const result = computeWeightedTurnScore(techRubric, {
    technicalAccuracy: 80, // 0.35 -> 28
    conceptualUnderstanding: 70, // 0.25 -> 17.5
    answerRelevance: 90, // 0.15 -> 13.5
    problemSolvingAbility: 60, // 0.15 -> 9
    communicationClarity: 100, // 0.10 -> 10
  });

  // 28 + 17.5 + 13.5 + 9 + 10 = 78
  assert.equal(result.turnScore, 78);
  assert.equal(result.criterionScores.length, 5);
  assert.equal(result.criterionScores[0].weightedContribution, 28);

  const skipped = computeWeightedTurnScore(techRubric, { technicalAccuracy: 99 }, { skipped: true });
  assert.equal(skipped.turnScore, 0);
  assert.ok(skipped.criterionScores.every((c) => c.score === 0));
});

test("aggregateReportMetrics penalizes skipped questions in overallScore transparently", () => {
  const techRubric = getRubricForInterviewType("Technical");
  const q1 = computeWeightedTurnScore(techRubric, {
    technicalAccuracy: 80,
    conceptualUnderstanding: 80,
    answerRelevance: 80,
    problemSolvingAbility: 80,
    communicationClarity: 80,
  });
  const q2 = computeWeightedTurnScore(techRubric, {}, { skipped: true });

  const metrics = aggregateReportMetrics({
    rubric: techRubric,
    questionReviews: [
      { ...q1, topic: "Caching", skipped: false },
      { ...q2, topic: "Caching", skipped: true },
    ],
    startedAt: "2026-12-14T10:00:00.000Z",
    completedAt: "2026-12-14T10:15:00.000Z",
  });

  assert.equal(metrics.answeredCount, 1);
  assert.equal(metrics.skippedCount, 1);
  assert.equal(metrics.totalQuestions, 2);
  assert.equal(metrics.answeredAverageScore, 80);
  assert.equal(metrics.overallScore, 40);
  assert.equal(metrics.interviewDurationSeconds, 900);
  assert.equal(metrics.topicCoverage.length, 1);
  assert.equal(metrics.topicCoverage[0].averageScore, 80);
});

test("assessmentReportAIOutputSchema rejects invalid scores > 100 or < 0", () => {
  assert.throws(() =>
    assessmentReportAIOutputSchema.parse({
      turnAssessments: [
        {
          questionId: "q-1",
          criterionScores: { technicalAccuracy: 145 },
          insufficientEvidence: false,
          feedback: "Detailed answer on indexing.",
          strengths: [],
          missingConcepts: [],
          suggestedImprovedAnswer: "",
        },
      ],
      technicalStrengths: ["Good"],
      areasForImprovement: ["More detail"],
      missingConcepts: [],
      learningRecommendations: [],
      executiveSummary: "Solid effort.",
    })
  );
});

test("generateStructuredAssessment returns 0 scores without LLM call when 0 turns answered", async () => {
  let aiCalled = false;
  const engine = createAssessmentEngineService({
    aiService: {
      generateStructuredOutput: async () => {
        aiCalled = true;
        throw new Error("Should not call LLM");
      },
    },
  });

  const { rubric, report } = await engine.generateStructuredAssessment({
    interviewDoc: {
      targetRole: "Backend Engineer",
      interviewType: "Technical",
      status: "ended_early",
      startedAt: new Date("2026-12-14T10:00:00.000Z"),
      completedAt: new Date("2026-12-14T10:02:00.000Z"),
      focusAreas: ["Redis"],
      turns: [
        {
          questionId: "q-1",
          index: 1,
          topic: "Redis",
          questionText: "Explain Redis eviction policies.",
          skipped: true,
          answerText: "",
        },
      ],
    },
  });

  assert.equal(aiCalled, false);
  assert.equal(rubric.rubricVersion, "tech-v1");
  assert.equal(report.overallScore, 0);
  assert.equal(report.answeredCount, 0);
  assert.equal(report.skippedCount, 1);
  assert.equal(report.completionStatus, "ended_early");
  assert.equal(report.educationalDisclaimer, AssessmentReport.EDUCATIONAL_PRACTICE_DISCLAIMER);
});

test("generateStructuredAssessment computes deterministic totals from mocked LLM criterion scores", async () => {
  const engine = createAssessmentEngineService({
    aiService: {
      generateStructuredOutput: async () => ({
        data: {
          turnAssessments: [
            {
              questionId: "q-1",
              criterionScores: {
                technicalAccuracy: 90, // 31.5
                conceptualUnderstanding: 80, // 20
                answerRelevance: 100, // 15
                problemSolvingAbility: 80, // 12
                communicationClarity: 90, // 9 -> total 87.5 -> 88
              },
              insufficientEvidence: false,
              feedback: "Accurately explained cache-aside invalidation and TTL jitter.",
              strengths: ["Clear explanation of write-through vs cache-aside"],
              missingConcepts: ["Thundering herd lock"],
              suggestedImprovedAnswer: "Mention singleflight / distributed lock during cold cache.",
            },
          ],
          technicalStrengths: ["Strong grasp of Redis TTL semantics"],
          areasForImprovement: ["Cover stampede mitigation patterns"],
          missingConcepts: ["Distributed mutex / singleflight"],
          learningRecommendations: [
            {
              topic: "Cache Stampede Prevention",
              reason: "Missing lock-based mitigation on expired hot keys.",
              priority: "medium",
              suggestedPractice: "Implement Mutex/Promise coalescing on top of Redis GET.",
            },
          ],
          executiveSummary: "Demonstrated strong fundamentals in caching with room on concurrency edge cases.",
        },
      }),
    },
  });

  const { report } = await engine.generateStructuredAssessment({
    interviewDoc: {
      targetRole: "Backend Engineer",
      interviewType: "Technical",
      status: "completed",
      startedAt: new Date("2026-12-14T10:00:00.000Z"),
      completedAt: new Date("2026-12-14T10:10:00.000Z"),
      turns: [
        {
          questionId: "q-1",
          index: 1,
          topic: "Caching",
          questionText: "How do you prevent stale reads in Redis?",
          answerText: "I use cache-aside with TTL and invalidate the key after DB commits.",
          skipped: false,
        },
        {
          questionId: "q-2",
          index: 2,
          topic: "Queues",
          questionText: "How does BullMQ handle stalled jobs?",
          answerText: "",
          skipped: true,
        },
      ],
    },
  });

  assert.equal(report.questionReviews[0].turnScore, 88);
  assert.equal(report.questionReviews[1].turnScore, 0);
  assert.equal(report.answeredAverageScore, 88);
  assert.equal(report.overallScore, 44);
  assert.equal(report.educationalDisclaimer, AssessmentReport.EDUCATIONAL_PRACTICE_DISCLAIMER);
});
