/**
 * rubricRegistry.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Configurable, versioned evaluation rubrics tailored by interview type.
 *
 * Weights for every rubric MUST sum strictly to 1.0 (100%).
 * Weighted calculations run deterministically in JavaScript—never inside LLM
 * text generation.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const RUBRIC_DEFINITIONS = Object.freeze({
  Technical: {
    rubricId: "technical",
    rubricVersion: "tech-v1",
    label: "Technical Interview Rubric (v1)",
    criteria: [
      { key: "technicalAccuracy", label: "Technical Accuracy", weight: 0.35 },
      { key: "conceptualUnderstanding", label: "Conceptual Understanding", weight: 0.25 },
      { key: "answerRelevance", label: "Answer Relevance", weight: 0.15 },
      { key: "problemSolvingAbility", label: "Problem-Solving Ability", weight: 0.15 },
      { key: "communicationClarity", label: "Communication Clarity", weight: 0.10 },
    ],
  },
  "Project-Based": {
    rubricId: "project-based",
    rubricVersion: "project-v1",
    label: "Project Architecture Interview Rubric (v1)",
    criteria: [
      { key: "technicalAccuracy", label: "Technical Accuracy", weight: 0.30 },
      { key: "problemSolvingAbility", label: "Problem-Solving & Trade-Offs", weight: 0.25 },
      { key: "conceptualUnderstanding", label: "System & Conceptual Depth", weight: 0.20 },
      { key: "answerRelevance", label: "Ownership & Relevance", weight: 0.15 },
      { key: "communicationClarity", label: "Communication Clarity", weight: 0.10 },
    ],
  },
  Mixed: {
    rubricId: "mixed",
    rubricVersion: "mixed-v1",
    label: "Mixed Technical & Behavioral Rubric (v1)",
    criteria: [
      { key: "technicalAccuracy", label: "Technical Accuracy", weight: 0.30 },
      { key: "conceptualUnderstanding", label: "Conceptual Understanding", weight: 0.20 },
      { key: "answerRelevance", label: "Answer Relevance", weight: 0.20 },
      { key: "problemSolvingAbility", label: "Problem-Solving Ability", weight: 0.15 },
      { key: "communicationClarity", label: "Communication Clarity", weight: 0.15 },
    ],
  },
  Behavioral: {
    rubricId: "behavioral",
    rubricVersion: "behavioral-v1",
    label: "Behavioral STAR Interview Rubric (v1)",
    criteria: [
      { key: "actionOwnership", label: "Individual Action & Ownership", weight: 0.30 },
      { key: "situationTaskClarity", label: "Situation & Context Framing", weight: 0.20 },
      { key: "problemSolvingDecisionMaking", label: "Decision Rationale & Trade-Offs", weight: 0.20 },
      { key: "impactOutcomeReflection", label: "Impact & Reflection", weight: 0.15 },
      { key: "communicationClarity", label: "Communication Clarity", weight: 0.15 },
    ],
  },
  HR: {
    rubricId: "hr",
    rubricVersion: "hr-v1",
    label: "HR & Role Alignment Rubric (v1)",
    criteria: [
      { key: "answerRelevance", label: "Directness & Relevance", weight: 0.25 },
      { key: "motivationRoleFit", label: "Role Motivation & Growth Mindset", weight: 0.25 },
      { key: "selfAwarenessReflection", label: "Self-Awareness & Ownership", weight: 0.25 },
      { key: "collaborationValues", label: "Collaboration & Constructiveness", weight: 0.15 },
      { key: "communicationClarity", label: "Communication Clarity", weight: 0.10 },
    ],
  },
});

const getRubricForInterviewType = (interviewType) =>
  RUBRIC_DEFINITIONS[interviewType] || RUBRIC_DEFINITIONS.Mixed;

const clampCriterionScore = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
};

/**
 * Computes weighted turn score deterministically from rubric weights and raw
 * per-criterion scores (`0..100`). Never delegates multiplication/addition to LLM.
 */
const computeWeightedTurnScore = (rubric, rawScoresByKey = {}, { skipped = false } = {}) => {
  const criteria = rubric?.criteria || [];
  if (skipped) {
    return {
      criterionScores: criteria.map((c) => ({
        key: c.key,
        label: c.label,
        weight: c.weight,
        score: 0,
        weightedContribution: 0,
        summary: "Question skipped by candidate.",
      })),
      turnScore: 0,
    };
  }

  let exactSum = 0;
  const criterionScores = criteria.map((c) => {
    const score = clampCriterionScore(rawScoresByKey[c.key]);
    const contrib = Number((score * c.weight).toFixed(2));
    exactSum += score * c.weight;
    return {
      key: c.key,
      label: c.label,
      weight: c.weight,
      score,
      weightedContribution: contrib,
      summary: "",
    };
  });

  return {
    criterionScores,
    turnScore: Math.max(0, Math.min(100, Math.round(exactSum))),
  };
};

/**
 * Aggregates deterministic overall session metrics across all turns.
 * - `answeredAverageScore`: average weighted score of answered turns (`0` if none)
 * - `overallScore`: penalized average across total questions (answered + skipped,
 *   where skipped contributes `0`) so skipping reduces session score transparently.
 */
const aggregateReportMetrics = ({ rubric, questionReviews = [], startedAt, completedAt }) => {
  const criteria = rubric?.criteria || [];
  const totalQuestions = questionReviews.length;
  const answered = questionReviews.filter((r) => !r.skipped);
  const skipped = questionReviews.filter((r) => r.skipped);

  const answeredCount = answered.length;
  const skippedCount = skipped.length;

  const answeredAverageScore =
    answeredCount > 0
      ? Math.round(answered.reduce((acc, r) => acc + r.turnScore, 0) / answeredCount)
      : 0;

  const overallScore =
    totalQuestions > 0
      ? Math.round(questionReviews.reduce((acc, r) => acc + (r.skipped ? 0 : r.turnScore), 0) / totalQuestions)
      : 0;

  const criterionScores = criteria.map((c) => {
    const avg =
      answeredCount > 0
        ? Math.round(
            answered.reduce((acc, rev) => {
              const found = (rev.criterionScores || []).find((cs) => cs.key === c.key);
              return acc + (found ? found.score : 0);
            }, 0) / answeredCount
          )
        : 0;

    return {
      key: c.key,
      label: c.label,
      weight: c.weight,
      score: avg,
      weightedContribution: Number((avg * c.weight).toFixed(2)),
      summary: `${c.label} (${Math.round(c.weight * 100)}% weight)`,
    };
  });

  const topicMap = new Map();
  for (const rev of questionReviews) {
    const topicName = String(rev.topic || "General").trim() || "General";
    if (!topicMap.has(topicName)) {
      topicMap.set(topicName, {
        topic: topicName,
        questionsAsked: 0,
        answeredCount: 0,
        skippedCount: 0,
        scoreSum: 0,
      });
    }
    const bucket = topicMap.get(topicName);
    bucket.questionsAsked += 1;
    if (rev.skipped) {
      bucket.skippedCount += 1;
    } else {
      bucket.answeredCount += 1;
      bucket.scoreSum += rev.turnScore;
    }
  }

  const topicCoverage = Array.from(topicMap.values()).map((b) => ({
    topic: b.topic,
    questionsAsked: b.questionsAsked,
    answeredCount: b.answeredCount,
    skippedCount: b.skippedCount,
    averageScore: b.answeredCount > 0 ? Math.round(b.scoreSum / b.answeredCount) : 0,
  }));

  const startMs = startedAt ? new Date(startedAt).getTime() : 0;
  const endMs = completedAt ? new Date(completedAt).getTime() : 0;
  const interviewDurationSeconds =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
      ? Math.round((endMs - startMs) / 1000)
      : 0;

  return {
    overallScore,
    answeredAverageScore,
    criterionScores,
    topicCoverage,
    answeredCount,
    skippedCount,
    totalQuestions,
    interviewDurationSeconds,
  };
};

module.exports = {
  RUBRIC_DEFINITIONS,
  getRubricForInterviewType,
  clampCriterionScore,
  computeWeightedTurnScore,
  aggregateReportMetrics,
};
