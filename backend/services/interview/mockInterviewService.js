/**
 * mockInterviewService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Orchestrates stateful LangGraph interactive mock interviews with:
 *  - Authoritative MongoDB persistence (`MockInterview` + `MongoDBSaver`)
 *  - Server-side `startedAt` and `deadlineAt` timer enforcement
 *  - Redis distributed locking + atomic MongoDB in-flight concurrency guard
 *  - Request idempotency deduplication (prevents duplicate evaluations/transitions)
 *  - Strict user ownership & spoiler-free active assessment DTOs
 * ─────────────────────────────────────────────────────────────────────────────
 */

const crypto = require("crypto");
const mongoose = require("mongoose");
const { Command } = require("@langchain/langgraph");
const MockInterview = require("../../models/MockInterview");
const Resume = require("../../models/Resume");
const { createCacheService } = require("../cache/cacheService");
const { getMongoCheckpointer } = require("./interviewCheckpointer");
const {
  createInterviewGraph,
  computeRubricAverages,
  buildDeterministicOverallScore,
} = require("./interviewGraph");
const { ResumeProcessingError } = require("../resume/resumeErrors");
const { getReportProcessingService } = require("../assessment/reportProcessingService");

const DEFAULT_LOCK_TTL_MS = 35000;
const STALE_IN_FLIGHT_MS = 60000;
const DEFAULT_ACTIVE_CACHE_TTL_SEC = 3600;

const deriveMaxQuestions = (durationMinutes) => {
  const mins = Number(durationMinutes || 20);
  if (mins <= 10) return 4;
  if (mins <= 15) return 5;
  if (mins <= 20) return 6;
  if (mins <= 30) return 8;
  if (mins <= 45) return 10;
  return 12;
};

const toSafeInterviewDTO = (doc, { nowFn = Date.now } = {}) => {
  const plain = typeof doc?.toObject === "function" ? doc.toObject() : { ...doc };
  delete plain.processedIdempotencyKeys;
  delete plain.inFlightRequestId;
  delete plain.inFlightSince;
  delete plain.createIdempotencyKey;

  const isActive = plain.status === "in_progress";
  const turns = Array.isArray(plain.turns)
    ? plain.turns.map((turn) => {
        const cleanTurn = { ...turn };
        delete cleanTurn.sanitizedAnswerText;
        delete cleanTurn.idempotencyKey;
        if (isActive) {
          // Do not expose evaluation feedback/scores mid-assessment
          cleanTurn.evaluation = null;
        }
        return cleanTurn;
      })
    : [];

  return {
    ...plain,
    turns,
    finalSummary: isActive ? null : plain.finalSummary || null,
    serverTime: new Date(nowFn()).toISOString(),
  };
};

const syncGraphStateToDoc = (doc, graphState, { idempotencyKey = null, nowFn = Date.now } = {}) => {
  const answers = Array.isArray(graphState?.candidateAnswers) ? graphState.candidateAnswers : [];
  const evals = Array.isArray(graphState?.evaluations) ? graphState.evaluations : [];
  const evalByQuestionId = new Map(evals.map((e) => [e.questionId, e]));

  doc.turns = answers.map((ans) => ({
    questionId: ans.questionId,
    index: ans.index,
    questionText: ans.questionText,
    topic: ans.topic || "General",
    category: ans.category || "Technical",
    difficulty: ans.difficulty || doc.difficulty,
    isFollowUp: Boolean(ans.isFollowUp),
    followUpDepth: Number(ans.followUpDepth || 0),
    resumeSection: ans.resumeSection || "",
    evidence: ans.evidence || "",
    isResumeGrounded: Boolean(ans.isResumeGrounded),
    answerText: ans.answerText || "",
    skipped: Boolean(ans.skipped),
    askedAt: ans.askedAt ? new Date(ans.askedAt) : null,
    submittedAt: ans.submittedAt ? new Date(ans.submittedAt) : null,
    idempotencyKey: ans.idempotencyKey || "",
    evaluation: evalByQuestionId.get(ans.questionId) || null,
  }));

  doc.currentQuestion = graphState?.currentQuestion || null;
  doc.coveredTopics = Array.isArray(graphState?.coveredTopics) ? graphState.coveredTopics : [];
  doc.followUpCount = Number(graphState?.followUpCount || 0);
  doc.status = graphState?.interviewStatus || doc.status;

  if (graphState?.finalSummary) {
    doc.finalSummary = graphState.finalSummary;
  }
  if (doc.status !== "in_progress" && !doc.completedAt) {
    doc.completedAt = new Date(nowFn());
  }
  if (idempotencyKey && !doc.processedIdempotencyKeys.includes(idempotencyKey)) {
    doc.processedIdempotencyKeys.push(idempotencyKey);
  }
};

const createMockInterviewService = ({
  MockInterviewModel = MockInterview,
  ResumeModel = Resume,
  cacheService = createCacheService(),
  getCheckpointerFn = () => getMongoCheckpointer(),
  aiService = null,
  graphFactory = null,
  reportService = null,
  nowFn = Date.now,
  env = process.env,
} = {}) => {
  const triggerAssessmentReportNonFatal = async (doc) => {
    if (!doc || doc.status === "in_progress") return null;

    const activeReportService =
      reportService ||
      (mongoose.connection?.readyState === 1 ? getReportProcessingService() : null);

    if (!activeReportService) return null;

    try {
      const result = await activeReportService.createAndEnqueueReport({
        interviewId: doc._id,
        userId: doc.user,
      });
      return {
        reportId: result.reportId,
        status: result.status,
        processingStage: result.processingStage,
        processingProgress: result.processingProgress,
      };
    } catch (err) {
      console.warn(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "warn",
          component: "mock-interview-service",
          event: "report_enqueue_failed",
          interviewId: String(doc._id),
          message: err?.message || "Failed to trigger post-interview assessment report.",
        })
      );
      return null;
    }
  };
  const getGraph = async () => {
    const checkpointer = await getCheckpointerFn();
    if (typeof graphFactory === "function") {
      return graphFactory({ checkpointer, aiService, ResumeModel, nowFn });
    }
    return createInterviewGraph({ checkpointer, aiService, ResumeModel, nowFn });
  };

  const activeCacheKey = (userId, interviewId) =>
    `interview:state:${String(userId)}:${String(interviewId)}`;

  const invalidateActiveCache = async (userId, interviewId) => {
    await cacheService.del(activeCacheKey(userId, interviewId));
  };

  const writeActiveCache = async (userId, doc) => {
    if (!doc || doc.status !== "in_progress") {
      await invalidateActiveCache(userId, doc?._id);
      return;
    }
    const ttl = Number(env.MOCK_INTERVIEW_CACHE_TTL_SEC) || DEFAULT_ACTIVE_CACHE_TTL_SEC;
    await cacheService.setJson(
      activeCacheKey(userId, doc._id),
      toSafeInterviewDTO(doc, { nowFn }),
      { ttlSeconds: ttl }
    );
  };

  /**
   * Acquires Redis distributed lock + atomic MongoDB in-flight guard so two
   * concurrent requests cannot transition the same interview thread simultaneously.
   */
  const withInterviewLock = async (interviewId, requestId, fn) => {
    const lockKey = `interview:lock:${String(interviewId)}`;
    const redisLock = await cacheService.acquireLock(lockKey, DEFAULT_LOCK_TTL_MS);

    if (!redisLock.skipped && !redisLock.acquired) {
      throw new ResumeProcessingError({
        message: "Another submission is already in progress for this interview.",
        code: "TURN_IN_PROGRESS",
        statusCode: 409,
      });
    }

    const staleBefore = new Date(nowFn() - STALE_IN_FLIGHT_MS);
    const lockedDoc = await MockInterviewModel.findOneAndUpdate(
      {
        _id: interviewId,
        $or: [
          { inFlightRequestId: null },
          { inFlightRequestId: { $exists: false } },
          { inFlightSince: { $lt: staleBefore } },
        ],
      },
      {
        $set: {
          inFlightRequestId: requestId,
          inFlightSince: new Date(nowFn()),
        },
      },
      { returnDocument: "after" }
    );

    if (!lockedDoc) {
      if (redisLock.acquired) {
        await cacheService.releaseLock(lockKey, redisLock.token);
      }
      throw new ResumeProcessingError({
        message: "Another submission is already in progress for this interview.",
        code: "TURN_IN_PROGRESS",
        statusCode: 409,
      });
    }

    try {
      return await fn(lockedDoc);
    } finally {
      await MockInterviewModel.updateOne(
        { _id: interviewId, inFlightRequestId: requestId },
        { $set: { inFlightRequestId: null, inFlightSince: null } }
      );
      if (redisLock.acquired) {
        await cacheService.releaseLock(lockKey, redisLock.token);
      }
    }
  };

  const verifyOwnership = async (interviewId, userId) => {
    const doc = await MockInterviewModel.findById(interviewId);
    if (!doc) {
      throw new ResumeProcessingError({
        message: "Mock interview session not found.",
        code: "INTERVIEW_NOT_FOUND",
        statusCode: 404,
      });
    }
    if (String(doc.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to access this mock interview.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }
    return doc;
  };

  const finalizeIdempotentlyInsideLock = async (
    doc,
    { targetStatus = "ended_early", idempotencyKey = null } = {}
  ) => {
    if (doc.status !== "in_progress") {
      if (idempotencyKey && !doc.processedIdempotencyKeys.includes(idempotencyKey)) {
        doc.processedIdempotencyKeys.push(idempotencyKey);
        await doc.save();
      }
      return doc;
    }

    try {
      const graph = await getGraph();
      const action = targetStatus === "expired" ? "answer" : "end";
      const graphState = await graph.invoke(
        new Command({
          resume: {
            action,
            answerText: "",
            submittedAt: new Date(nowFn()).toISOString(),
            idempotencyKey: idempotencyKey || "",
          },
        }),
        { configurable: { thread_id: doc.threadId } }
      );
      syncGraphStateToDoc(doc, graphState, { idempotencyKey, nowFn });
      doc.status = targetStatus;
    } catch {
      // Deterministic DB fallback finalization if checkpoint invocation cannot resume
      const evals = (doc.turns || []).map((t) => t.evaluation).filter(Boolean);
      const answeredCount = (doc.turns || []).filter((t) => !t.skipped).length;
      const skippedCount = (doc.turns || []).filter((t) => t.skipped).length;
      const rubricAverages = computeRubricAverages(evals);
      const overallScore = buildDeterministicOverallScore(rubricAverages);
      doc.status = targetStatus;
      doc.completedAt = new Date(nowFn());
      doc.currentQuestion = null;
      doc.finalSummary = {
        overallScore,
        rubricAverages,
        strengths: evals.flatMap((e) => e.strengths || []).slice(0, 4).length > 0
          ? evals.flatMap((e) => e.strengths || []).slice(0, 4)
          : ["Interview finalized cleanly"],
        improvements: evals.flatMap((e) => e.gaps || []).slice(0, 4).length > 0
          ? evals.flatMap((e) => e.gaps || []).slice(0, 4)
          : ["Practice explaining architecture and trade-offs concisely"],
        summary:
          answeredCount === 0
            ? "No candidate answers were submitted before finalization."
            : `Completed ${answeredCount} answered turn(s) and ${skippedCount} skipped turn(s) with an overall rubric average of ${overallScore}/100.`,
        answeredCount,
        skippedCount,
        totalQuestions: (doc.turns || []).length,
      };
      if (idempotencyKey && !doc.processedIdempotencyKeys.includes(idempotencyKey)) {
        doc.processedIdempotencyKeys.push(idempotencyKey);
      }
    }

    await doc.save();
    await invalidateActiveCache(doc.user, doc._id);
    return doc;
  };

  /**
   * Start a new stateful LangGraph mock interview.
   */
  const startInterview = async ({ userId, config }) => {
    if (config.idempotencyKey) {
      const existing = await MockInterviewModel.findOne({
        user: userId,
        createIdempotencyKey: config.idempotencyKey,
      });
      if (existing) {
        return {
          deduplicated: true,
          interview: toSafeInterviewDTO(existing, { nowFn }),
        };
      }
    }

    let resumeSnapshot = { fileName: "", experienceLevel: "", resumeDeleted: false };
    let candidateProfile = null;

    if (config.resumeId) {
      const resume = await ResumeModel.findById(config.resumeId).select(
        "-extractedText -pendingPdfBuffer -fileMetadata.privateAssetId"
      );
      if (!resume) {
        throw new ResumeProcessingError({
          message: "Selected resume was not found.",
          code: "RESUME_NOT_FOUND",
          statusCode: 404,
        });
      }
      if (String(resume.user) !== String(userId)) {
        throw new ResumeProcessingError({
          message: "Not authorized to use this resume.",
          code: "FORBIDDEN",
          statusCode: 403,
        });
      }
      if (resume.processingStatus !== "completed") {
        throw new ResumeProcessingError({
          message: "Resume analysis must complete before starting an interview.",
          code: "RESUME_NOT_READY",
          statusCode: 409,
        });
      }
      const a = resume.structuredAnalysis || {};
      resumeSnapshot = {
        fileName: resume.fileMetadata?.originalName || "Resume.pdf",
        experienceLevel: a.experienceLevel || "",
        resumeDeleted: false,
      };
      candidateProfile = {
        candidateSummary: a.candidateSummary || "",
        experienceLevel: a.experienceLevel || "Not Specified",
        technicalSkills: a.technicalSkills || [],
        programmingLanguages: a.programmingLanguages || [],
        frameworksAndLibraries: a.frameworksAndLibraries || [],
        databases: a.databases || [],
        projects: (a.projects || []).slice(0, 6),
        workExperience: (a.workExperience || []).slice(0, 5),
        internships: (a.internships || []).slice(0, 4),
        suggestedFocusTopics: a.suggestedFocusTopics || [],
      };
    }

    const focusAreas =
      Array.isArray(config.focusAreas) && config.focusAreas.length > 0
        ? config.focusAreas
        : candidateProfile?.suggestedFocusTopics?.slice(0, 5) || [config.interviewType];

    const interviewId = new MockInterviewModel()._id;
    const threadId = `interview-${String(interviewId)}`;
    const startMs = nowFn();
    const startedAt = new Date(startMs);
    const deadlineAt = new Date(startMs + Number(config.durationMinutes) * 60_000);
    const maxQuestions = config.maxQuestions || deriveMaxQuestions(config.durationMinutes);
    const maxFollowUpsPerTopic =
      Number.isFinite(Number(env.MOCK_INTERVIEW_MAX_FOLLOWUPS))
        ? Math.max(0, Math.min(5, Math.floor(Number(env.MOCK_INTERVIEW_MAX_FOLLOWUPS))))
        : 2;

    const graph = await getGraph();
    const graphState = await graph.invoke(
      {
        interviewId: String(interviewId),
        userId: String(userId),
        resumeId: config.resumeId ? String(config.resumeId) : null,
        candidateProfile,
        targetRole: config.targetRole,
        difficulty: config.difficulty,
        interviewType: config.interviewType,
        focusAreas,
        language: config.language || "English",
        durationMinutes: config.durationMinutes,
        maxQuestions,
        maxFollowUpsPerTopic,
        startedAt: startedAt.toISOString(),
        deadlineAt: deadlineAt.toISOString(),
      },
      { configurable: { thread_id: threadId } }
    );

    const created = new MockInterviewModel({
      _id: interviewId,
      user: userId,
      resume: config.resumeId || null,
      resumeSnapshot,
      threadId,
      targetRole: config.targetRole,
      difficulty: config.difficulty,
      interviewType: config.interviewType,
      focusAreas,
      language: config.language || "English",
      interactionMode: config.interactionMode === "voice" ? "voice" : "text",
      durationMinutes: config.durationMinutes,
      maxQuestions,
      maxFollowUpsPerTopic,
      status: "in_progress",
      startedAt,
      deadlineAt,
      currentQuestion: graphState.currentQuestion,
      coveredTopics: graphState.coveredTopics || [],
      followUpCount: 0,
      turns: [],
      processedIdempotencyKeys: [],
      createIdempotencyKey: config.idempotencyKey || undefined,
    });

    await created.save();
    await writeActiveCache(userId, created);

    return {
      deduplicated: false,
      interview: toSafeInterviewDTO(created, { nowFn }),
    };
  };

  /**
   * List mock interviews owned by the user.
   */
  const listUserInterviews = async ({ userId }) => {
    const docs = await MockInterviewModel.find({ user: userId })
      .sort({ createdAt: -1 })
      .select("-processedIdempotencyKeys -inFlightRequestId -inFlightSince");
    return docs.map((d) => toSafeInterviewDTO(d, { nowFn }));
  };

  /**
   * Retrieve interview state with server deadline check & auto-expiry.
   */
  const getInterviewState = async ({ interviewId, userId }) => {
    const doc = await verifyOwnership(interviewId, userId);

    if (doc.status === "in_progress" && nowFn() > new Date(doc.deadlineAt).getTime()) {
      const finalized = await withInterviewLock(interviewId, crypto.randomUUID(), async (locked) =>
        finalizeIdempotentlyInsideLock(locked, { targetStatus: "expired" })
      );
      return toSafeInterviewDTO(finalized, { nowFn });
    }

    if (doc.status === "in_progress") {
      const cached = await cacheService.getJson(activeCacheKey(userId, interviewId));
      if (cached.hit && cached.value?.status === "in_progress") {
        return { ...cached.value, serverTime: new Date(nowFn()).toISOString() };
      }
      await writeActiveCache(userId, doc);
    }

    return toSafeInterviewDTO(doc, { nowFn });
  };

  /**
   * Shared turn processor for submitting an answer or skipping a question.
   */
  const submitTurn = async ({
    interviewId,
    userId,
    action = "answer", // "answer" | "skip"
    answerText = "",
    idempotencyKey = "",
  }) => {
    const preCheck = await verifyOwnership(interviewId, userId);

    if (idempotencyKey && preCheck.processedIdempotencyKeys?.includes(idempotencyKey)) {
      return {
        deduplicated: true,
        interview: toSafeInterviewDTO(preCheck, { nowFn }),
      };
    }

    if (preCheck.status !== "in_progress") {
      throw new ResumeProcessingError({
        message:
          preCheck.status === "expired"
            ? "This mock interview time has expired and can no longer accept submissions."
            : "This mock interview has already ended.",
        code: preCheck.status === "expired" ? "INTERVIEW_EXPIRED" : "INTERVIEW_ALREADY_ENDED",
        statusCode: 409,
      });
    }

    const requestId = crypto.randomUUID();
    return withInterviewLock(interviewId, requestId, async (lockedDoc) => {
      if (idempotencyKey && lockedDoc.processedIdempotencyKeys?.includes(idempotencyKey)) {
        return {
          deduplicated: true,
          interview: toSafeInterviewDTO(lockedDoc, { nowFn }),
        };
      }

      if (lockedDoc.status !== "in_progress") {
        throw new ResumeProcessingError({
          message:
            lockedDoc.status === "expired"
              ? "This mock interview time has expired and can no longer accept submissions."
              : "This mock interview has already ended.",
          code: lockedDoc.status === "expired" ? "INTERVIEW_EXPIRED" : "INTERVIEW_ALREADY_ENDED",
          statusCode: 409,
        });
      }

      if (nowFn() > new Date(lockedDoc.deadlineAt).getTime()) {
        const expiredDoc = await finalizeIdempotentlyInsideLock(lockedDoc, {
          targetStatus: "expired",
        });
        await triggerAssessmentReportNonFatal(expiredDoc);
        const err = new ResumeProcessingError({
          message: "Interview time has expired. Final summary has been generated.",
          code: "INTERVIEW_EXPIRED",
          statusCode: 409,
        });
        err.interview = toSafeInterviewDTO(expiredDoc, { nowFn });
        throw err;
      }

      const graph = await getGraph();
      const graphState = await graph.invoke(
        new Command({
          resume: {
            action,
            answerText,
            submittedAt: new Date(nowFn()).toISOString(),
            idempotencyKey: idempotencyKey || "",
          },
        }),
        { configurable: { thread_id: lockedDoc.threadId } }
      );

      syncGraphStateToDoc(lockedDoc, graphState, { idempotencyKey, nowFn });
      await lockedDoc.save();
      await writeActiveCache(userId, lockedDoc);

      const reportStatus =
        lockedDoc.status !== "in_progress"
          ? await triggerAssessmentReportNonFatal(lockedDoc)
          : null;

      return {
        deduplicated: false,
        interview: toSafeInterviewDTO(lockedDoc, { nowFn }),
        ...(reportStatus ? { reportStatus } : {}),
      };
    });
  };

  /**
   * Idempotently end and finalize an interview early (or return already finalized state).
   */
  const endInterview = async ({ interviewId, userId, idempotencyKey = "" }) => {
    const preCheck = await verifyOwnership(interviewId, userId);

    if (preCheck.status !== "in_progress") {
      return {
        alreadyEnded: true,
        interview: toSafeInterviewDTO(preCheck, { nowFn }),
      };
    }

    const requestId = crypto.randomUUID();
    const endedDoc = await withInterviewLock(interviewId, requestId, async (lockedDoc) => {
      if (lockedDoc.status !== "in_progress") {
        return lockedDoc;
      }
      const expired = nowFn() > new Date(lockedDoc.deadlineAt).getTime();
      return finalizeIdempotentlyInsideLock(lockedDoc, {
        targetStatus: expired ? "expired" : "ended_early",
        idempotencyKey,
      });
    });

    const reportStatus = await triggerAssessmentReportNonFatal(endedDoc);

    return {
      alreadyEnded: false,
      interview: toSafeInterviewDTO(endedDoc, { nowFn }),
      ...(reportStatus ? { reportStatus } : {}),
    };
  };

  return {
    startInterview,
    listUserInterviews,
    getInterviewState,
    submitAnswer: (args) => submitTurn({ ...args, action: "answer" }),
    skipQuestion: (args) => submitTurn({ ...args, action: "skip", answerText: "" }),
    endInterview,
  };
};

let defaultInstance = null;
const getMockInterviewService = () => {
  if (!defaultInstance) {
    defaultInstance = createMockInterviewService();
  }
  return defaultInstance;
};

module.exports = {
  deriveMaxQuestions,
  toSafeInterviewDTO,
  createMockInterviewService,
  getMockInterviewService,
};
