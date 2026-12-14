/**
 * assessmentEngineService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Phase 7 Assessment Scoring Engine:
 *  - Selects interview-type-specific weighted rubric (`rubricRegistry.js`)
 *  - Uses LangChain multi-provider `aiService` ONLY for observable criterion
 *    scoring + evidence-grounded qualitative feedback validated with Zod
 *  - Calculates all weighted turn scores, criterion averages, topic coverage,
 *    and session overall score deterministically in backend JavaScript
 *  - Treats skipped & insufficient answers transparently with zero fabrication
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { getAIService } = require("../ai/aiService");
const { assessmentReportPrompt } = require("../../prompts/interviewPrompts");
const { assessmentReportAIOutputSchema } = require("../../validators/aiSchemas");
const { EDUCATIONAL_PRACTICE_DISCLAIMER } = require("../../models/AssessmentReport");
const {
  getRubricForInterviewType,
  computeWeightedTurnScore,
  aggregateReportMetrics,
} = require("./rubricRegistry");

const SYSTEM_PROMPT_ASSESSMENT =
  "You are a fair, unbiased technical and behavioral interview coach producing structured educational assessment reports. Never evaluate personal characteristics or accent; score strictly on observable answer content and return ONLY valid JSON.";

const createAssessmentEngineService = ({ aiService = null } = {}) => {
  const getAI = () => aiService || getAIService();

  const generateStructuredAssessment = async ({ interviewDoc }) => {
    const rubric = getRubricForInterviewType(interviewDoc.interviewType);
    const turns = Array.isArray(interviewDoc.turns) ? interviewDoc.turns : [];
    const answeredTurns = turns.filter((t) => !t.skipped && String(t.answerText || "").trim());
    const skippedTurns = turns.filter((t) => t.skipped || !String(t.answerText || "").trim());

    const completionStatus =
      interviewDoc.status === "expired" || interviewDoc.status === "ended_early"
        ? interviewDoc.status
        : "completed";

    // Handle zero-answered interviews cleanly and deterministically without LLM calls
    if (answeredTurns.length === 0) {
      const skippedReviews = skippedTurns.map((t, idx) => {
        const weighted = computeWeightedTurnScore(rubric, {}, { skipped: true });
        return {
          questionId: String(t.questionId || `q-${idx + 1}`),
          index: Number(t.index || idx + 1),
          topic: t.topic || "General",
          category: t.category || interviewDoc.interviewType,
          isFollowUp: Boolean(t.isFollowUp),
          questionText: t.questionText,
          candidateAnswer: "",
          skipped: true,
          insufficientEvidence: true,
          criterionScores: weighted.criterionScores,
          turnScore: 0,
          feedback: "Question skipped or no answer submitted.",
          strengths: [],
          missingConcepts: [],
          suggestedImprovedAnswer: "",
        };
      });

      const metrics = aggregateReportMetrics({
        rubric,
        questionReviews: skippedReviews,
        startedAt: interviewDoc.startedAt,
        completedAt: interviewDoc.completedAt || new Date(),
      });

      return {
        rubric,
        report: {
          ...metrics,
          questionReviews: skippedReviews,
          technicalStrengths: ["Interview started cleanly"],
          areasForImprovement: [
            "Complete at least one question response to receive criterion-level evaluation.",
          ],
          missingConcepts: [],
          learningRecommendations: [
            {
              topic: (interviewDoc.focusAreas || [])[0] || interviewDoc.targetRole,
              reason: "No submitted responses were available to assess.",
              priority: "high",
              suggestedPractice: `Practice answering core ${interviewDoc.targetRole} questions aloud or in writing.`,
            },
          ],
          completionStatus,
          executiveSummary:
            "No candidate answers were submitted before the interview finished, so all criterion scores remain 0 with no fabricated observations.",
          educationalDisclaimer: EDUCATIONAL_PRACTICE_DISCLAIMER,
        },
      };
    }

    const prompt = assessmentReportPrompt({
      targetRole: interviewDoc.targetRole,
      difficulty: interviewDoc.difficulty,
      interviewType: interviewDoc.interviewType,
      language: interviewDoc.language || "English",
      rubric,
      answeredTurns,
      skippedTurns,
      completionStatus,
    });

    const aiRes = await getAI().generateStructuredOutput({
      operation: "interview_evaluation",
      systemPrompt: SYSTEM_PROMPT_ASSESSMENT,
      userPrompt: prompt,
      schema: assessmentReportAIOutputSchema,
    });

    const parsedAI = aiRes.data;
    const byQuestionId = new Map(
      (parsedAI.turnAssessments || []).map((item) => [String(item.questionId), item])
    );

    const questionReviews = turns.map((turn, idx) => {
      const qId = String(turn.questionId || `q-${idx + 1}`);
      const isSkipped = Boolean(turn.skipped) || !String(turn.answerText || "").trim();

      if (isSkipped) {
        const weighted = computeWeightedTurnScore(rubric, {}, { skipped: true });
        return {
          questionId: qId,
          index: Number(turn.index || idx + 1),
          topic: turn.topic || "General",
          category: turn.category || interviewDoc.interviewType,
          isFollowUp: Boolean(turn.isFollowUp),
          questionText: turn.questionText,
          candidateAnswer: "",
          skipped: true,
          insufficientEvidence: true,
          criterionScores: weighted.criterionScores,
          turnScore: 0,
          feedback: "Question skipped by candidate.",
          strengths: [],
          missingConcepts: [],
          suggestedImprovedAnswer: "",
        };
      }

      const aiTurn = byQuestionId.get(qId) || parsedAI.turnAssessments[idx] || null;
      const rawScores = aiTurn?.criterionScores || {};
      const weighted = computeWeightedTurnScore(rubric, rawScores, { skipped: false });

      return {
        questionId: qId,
        index: Number(turn.index || idx + 1),
        topic: turn.topic || "General",
        category: turn.category || interviewDoc.interviewType,
        isFollowUp: Boolean(turn.isFollowUp),
        questionText: turn.questionText,
        candidateAnswer: turn.answerText || "",
        skipped: false,
        insufficientEvidence: Boolean(aiTurn?.insufficientEvidence),
        criterionScores: weighted.criterionScores,
        turnScore: weighted.turnScore,
        feedback: aiTurn?.feedback || "Evaluated based strictly on observable answer content.",
        strengths: aiTurn?.strengths || [],
        missingConcepts: aiTurn?.missingConcepts || [],
        suggestedImprovedAnswer: aiTurn?.suggestedImprovedAnswer || "",
      };
    });

    const metrics = aggregateReportMetrics({
      rubric,
      questionReviews,
      startedAt: interviewDoc.startedAt,
      completedAt: interviewDoc.completedAt || new Date(),
    });

    return {
      rubric,
      report: {
        ...metrics,
        questionReviews,
        technicalStrengths: parsedAI.technicalStrengths,
        areasForImprovement: parsedAI.areasForImprovement,
        missingConcepts: parsedAI.missingConcepts || [],
        learningRecommendations: parsedAI.learningRecommendations || [],
        completionStatus,
        executiveSummary: parsedAI.executiveSummary,
        educationalDisclaimer: EDUCATIONAL_PRACTICE_DISCLAIMER,
      },
    };
  };

  return {
    generateStructuredAssessment,
  };
};

let defaultInstance = null;
const getAssessmentEngineService = () => {
  if (!defaultInstance) {
    defaultInstance = createAssessmentEngineService();
  }
  return defaultInstance;
};

module.exports = {
  SYSTEM_PROMPT_ASSESSMENT,
  createAssessmentEngineService,
  getAssessmentEngineService,
};
