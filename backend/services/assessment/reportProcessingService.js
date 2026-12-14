/**
 * reportProcessingService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Phase 7 Assessment Report Orchestrator & Analytics Aggregation Service:
 *  - Idempotent report record creation & BullMQ job submission (`interview-report`)
 *  - Worker execution with bounded retries, progress updates, & permanent/transient classification
 *  - Stale job reconciliation & ownership enforcement
 *  - Graceful synchronous fallback when queue Redis is offline or disabled
 *  - Segmented Dashboard Analytics (Domain vs Resume vs Interactive Interviews vs
 *    Rubric-Version-Safe Score Trends & Topic Performance)
 * ─────────────────────────────────────────────────────────────────────────────
 */

const mongoose = require("mongoose");
const { UnrecoverableError } = require("bullmq");
const AssessmentReport = require("../../models/AssessmentReport");
const MockInterview = require("../../models/MockInterview");
const Session = require("../../models/Session");
const Resume = require("../../models/Resume");
const { createAssessmentEngineService } = require("./assessmentEngineService");
const { getRubricForInterviewType } = require("./rubricRegistry");
const { createAIService } = require("../ai/aiService");
const { createProviderRouter } = require("../ai/providerRouter");
const { createGeminiProvider } = require("../ai/providers/geminiProvider");
const { createGroqProvider } = require("../ai/providers/groqProvider");
const { createAICacheService } = require("../cache/aiCacheService");
const { ErrorCategory } = require("../ai/errorClassifier");
const { ResumeProcessingError } = require("../resume/resumeErrors");
const {
  isReportQueueReady,
  enqueueReportJob,
  getReportQueueJob,
} = require("../../queues/reportQueue");
const { getReportQueueName, parsePositiveInt } = require("../../queues/queueConfig");

const DEFAULT_STALE_REPORT_GRACE_MS = 120000;

const createBoundedReportAIService = (env = process.env) => {
  const router = createProviderRouter({
    providers: {
      gemini: createGeminiProvider(),
      groq: createGroqProvider(),
    },
    maxRetriesPerProvider: parsePositiveInt(env.QUEUE_AI_MAX_RETRIES, 1, 0),
    requestTimeoutMs: parsePositiveInt(env.QUEUE_AI_REQUEST_TIMEOUT_MS, 25000, 3000),
  });
  return createAIService({
    router,
    aiCacheService: createAICacheService({ enabled: false }),
  });
};

const toSafeReportDTO = (doc) => {
  if (!doc) return null;
  return typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
};

const toReportStatusDTO = (doc) => {
  const safe = toSafeReportDTO(doc);
  if (!safe) return null;
  return {
    reportId: String(safe._id),
    interviewId: String(safe.interview),
    rubricId: safe.rubricId,
    rubricVersion: safe.rubricVersion,
    status: safe.status,
    processingStage: safe.processingStage || safe.status,
    processingProgress: Number.isFinite(safe.processingProgress) ? safe.processingProgress : 0,
    jobId: safe.jobId || null,
    attemptsMade: safe.attemptsMade || 0,
    processingError: safe.processingError || { code: null, message: null },
    queuedAt: safe.queuedAt || null,
    startedAt: safe.startedAt || null,
    completedAt: safe.completedAt || null,
    failedAt: safe.failedAt || null,
    report: safe.status === "completed" ? safe.report || null : null,
  };
};

const createReportProcessingService = ({
  AssessmentReportModel = AssessmentReport,
  MockInterviewModel = MockInterview,
  SessionModel = Session,
  ResumeModel = Resume,
  aiService = null,
  boundedWorkerAIServiceFactory = createBoundedReportAIService,
  isQueueReadyFn = isReportQueueReady,
  enqueueJobFn = enqueueReportJob,
  getQueueJobFn = getReportQueueJob,
  nowFn = Date.now,
  env = process.env,
} = {}) => {
  const getSyncEngine = () =>
    createAssessmentEngineService({ aiService: aiService || undefined });

  const getWorkerEngine = () =>
    createAssessmentEngineService({
      aiService: aiService || boundedWorkerAIServiceFactory(env),
    });

  const reconcileReportDoc = async (doc) => {
    if (!doc) return doc;
    if (doc.status !== "queued" && doc.status !== "processing") {
      return doc;
    }

    const graceMs = parsePositiveInt(
      env.RESUME_STALE_JOB_GRACE_MS,
      DEFAULT_STALE_REPORT_GRACE_MS,
      5000
    );
    const lastTouch = new Date(
      doc.lastHeartbeatAt || doc.startedAt || doc.queuedAt || doc.updatedAt || nowFn()
    ).getTime();
    const ageMs = nowFn() - lastTouch;

    const jobInfo = doc.jobId ? await getQueueJobFn(doc.jobId) : null;
    if (jobInfo && jobInfo.exists && jobInfo.state === "failed") {
      doc.status = "failed";
      doc.processingStage = "failed";
      doc.failedAt = doc.failedAt || new Date(nowFn());
      doc.processingError = {
        code: doc.processingError?.code || "JOB_FAILED",
        message:
          doc.processingError?.message ||
          jobInfo.failedReason ||
          "Assessment report generation failed. Please retry.",
      };
      await doc.save();
      return doc;
    }

    if (jobInfo && !jobInfo.exists && ageMs > graceMs) {
      doc.status = "failed";
      doc.processingStage = "failed";
      doc.failedAt = new Date(nowFn());
      doc.processingError = {
        code: "JOB_MISSING_OR_STALLED",
        message: "Background report job was interrupted. Click Retry to regenerate.",
      };
      await doc.save();
    }

    return doc;
  };

  /**
   * Executes assessment report generation for an existing report record.
   * Safe for both BullMQ worker execution (`useWorkerBudget=true`) and in-process fallback.
   */
  const executeReportJob = async ({
    reportId,
    interviewId,
    userId,
    attemptsMade = 0,
    useWorkerBudget = true,
    reportProgress = null,
  }) => {
    const reportDoc = await AssessmentReportModel.findById(reportId);
    if (!reportDoc) {
      throw new UnrecoverableError("Assessment report record no longer exists.");
    }
    if (String(reportDoc.user) !== String(userId)) {
      throw new UnrecoverableError("Report ownership mismatch.");
    }
    if (reportDoc.status === "completed") {
      return { skipped: true, status: "completed", report: reportDoc };
    }

    const emit = async (stage, progress) => {
      reportDoc.status = "processing";
      reportDoc.processingStage = stage;
      reportDoc.processingProgress = progress;
      reportDoc.lastHeartbeatAt = new Date(nowFn());
      if (!reportDoc.startedAt) reportDoc.startedAt = reportDoc.lastHeartbeatAt;
      if (attemptsMade > reportDoc.attemptsMade) {
        reportDoc.attemptsMade = attemptsMade;
      }
      await reportDoc.save();
      if (typeof reportProgress === "function") {
        try {
          await reportProgress({ stage, progress });
        } catch {
          // ignore non-fatal progress failures
        }
      }
    };

    try {
      await emit("loading_interview", 20);

      const interviewDoc = await MockInterviewModel.findById(interviewId);
      if (!interviewDoc) {
        throw new ResumeProcessingError({
          message: "Associated mock interview was not found.",
          code: "INTERVIEW_NOT_FOUND",
          statusCode: 404,
        });
      }
      if (String(interviewDoc.user) !== String(userId)) {
        throw new ResumeProcessingError({
          message: "Unauthorized interview access for report generation.",
          code: "FORBIDDEN",
          statusCode: 403,
        });
      }

      await emit("scoring_turns", 50);

      const engine = useWorkerBudget ? getWorkerEngine() : getSyncEngine();
      const { rubric, report } = await engine.generateStructuredAssessment({ interviewDoc });

      await emit("saving_report", 85);

      reportDoc.rubricId = rubric.rubricId;
      reportDoc.rubricVersion = rubric.rubricVersion;
      reportDoc.rubricCriteria = rubric.criteria;
      reportDoc.report = report;
      reportDoc.status = "completed";
      reportDoc.processingStage = "completed";
      reportDoc.processingProgress = 100;
      reportDoc.completedAt = new Date(nowFn());
      reportDoc.lastHeartbeatAt = reportDoc.completedAt;
      reportDoc.processingError = { code: null, message: null };
      await reportDoc.save();

      if (typeof reportProgress === "function") {
        try {
          await reportProgress({ stage: "completed", progress: 100 });
        } catch {
          // ignore
        }
      }

      return { skipped: false, status: "completed", report: reportDoc };
    } catch (err) {
      if (err instanceof UnrecoverableError) {
        throw err;
      }

      const isPermanent =
        err?.category === ErrorCategory.AUTH_CONFIG ||
        err?.category === ErrorCategory.BAD_REQUEST ||
        (err instanceof ResumeProcessingError &&
          ["INTERVIEW_NOT_FOUND", "FORBIDDEN"].includes(err.code));

      const safeCode = err?.code || err?.category || "REPORT_GENERATION_FAILED";
      const safeMessage = err?.message || "Failed to generate interview assessment report.";

      if (isPermanent || !useWorkerBudget) {
        reportDoc.status = "failed";
        reportDoc.processingStage = "failed";
        reportDoc.failedAt = new Date(nowFn());
        reportDoc.lastHeartbeatAt = reportDoc.failedAt;
        reportDoc.processingError = { code: safeCode, message: safeMessage };
        await reportDoc.save();
        if (useWorkerBudget) {
          throw new UnrecoverableError(safeMessage);
        }
        return { skipped: false, status: "failed", report: reportDoc };
      }

      reportDoc.lastHeartbeatAt = new Date(nowFn());
      reportDoc.processingError = { code: safeCode, message: safeMessage };
      await reportDoc.save();
      throw err;
    }
  };

  const markReportJobExhausted = async ({
    reportId,
    code = "MAX_RETRIES_EXCEEDED",
    message,
  }) => {
    const doc = await AssessmentReportModel.findById(reportId);
    if (!doc || doc.status === "completed") return null;

    doc.status = "failed";
    doc.processingStage = "failed";
    doc.failedAt = new Date(nowFn());
    doc.lastHeartbeatAt = doc.failedAt;
    doc.processingError = {
      code: doc.processingError?.code || code,
      message:
        message ||
        doc.processingError?.message ||
        "Assessment report generation failed after maximum retries.",
    };
    await doc.save();
    return toReportStatusDTO(doc);
  };

  /**
   * Idempotently creates (or reuses) an AssessmentReport record for a finished
   * MockInterview and dispatches it via BullMQ (`interview-report`), falling
   * back cleanly to synchronous scoring when queue Redis is disabled/offline.
   */
  const createAndEnqueueReport = async ({ interviewId, userId, forceRetry = false }) => {
    const interviewDoc = await MockInterviewModel.findById(interviewId);
    if (!interviewDoc) {
      throw new ResumeProcessingError({
        message: "Mock interview session not found.",
        code: "INTERVIEW_NOT_FOUND",
        statusCode: 404,
      });
    }
    if (String(interviewDoc.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to access this assessment report.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }
    if (interviewDoc.status === "in_progress") {
      throw new ResumeProcessingError({
        message: "Interview must finish before generating an assessment report.",
        code: "INTERVIEW_STILL_ACTIVE",
        statusCode: 409,
      });
    }

    let doc = await AssessmentReportModel.findOne({ interview: interviewDoc._id });

    if (doc) {
      await reconcileReportDoc(doc);
      if (doc.status === "completed") {
        return { deduplicated: true, ...toReportStatusDTO(doc) };
      }
      if (!forceRetry && (doc.status === "queued" || doc.status === "processing")) {
        return { deduplicated: true, ...toReportStatusDTO(doc) };
      }
    }

    const rubric = getRubricForInterviewType(interviewDoc.interviewType);
    const now = new Date(nowFn());
    const deterministicJobId = forceRetry
      ? `report-${String(interviewDoc._id)}-retry-${nowFn()}`
      : `report-${String(interviewDoc._id)}`;

    if (!doc) {
      doc = new AssessmentReportModel({
        user: userId,
        interview: interviewDoc._id,
        targetRole: interviewDoc.targetRole,
        difficulty: interviewDoc.difficulty,
        interviewType: interviewDoc.interviewType,
        rubricId: rubric.rubricId,
        rubricVersion: rubric.rubricVersion,
        rubricCriteria: rubric.criteria,
        status: "queued",
        processingStage: "queued",
        processingProgress: 0,
        jobId: deterministicJobId,
        queueName: getReportQueueName(env),
        queuedAt: now,
        lastHeartbeatAt: now,
        processingError: { code: null, message: null },
      });
    } else {
      doc.status = "queued";
      doc.processingStage = "queued";
      doc.processingProgress = 0;
      doc.jobId = deterministicJobId;
      doc.queueName = getReportQueueName(env);
      doc.queuedAt = now;
      doc.failedAt = null;
      doc.lastHeartbeatAt = now;
      doc.processingError = { code: null, message: null };
    }

    await doc.save();

    const queueReady = await isQueueReadyFn();
    if (queueReady) {
      try {
        await enqueueJobFn({
          reportId: String(doc._id),
          interviewId: String(interviewDoc._id),
          userId: String(userId),
          jobId: deterministicJobId,
        });
        return { deduplicated: false, ...toReportStatusDTO(doc) };
      } catch (err) {
        doc.status = "failed";
        doc.processingStage = "failed";
        doc.failedAt = new Date(nowFn());
        doc.processingError = {
          code: err?.code || "QUEUE_UNAVAILABLE",
          message: err?.message || "Report queue submission failed.",
        };
        await doc.save();
        throw err;
      }
    }

    // Synchronous graceful fallback when queue is disabled or queue Redis is offline
    const syncRes = await executeReportJob({
      reportId: doc._id,
      interviewId: interviewDoc._id,
      userId,
      useWorkerBudget: false,
    });
    return { deduplicated: false, ...toReportStatusDTO(syncRes.report) };
  };

  const getReportByInterviewId = async ({ interviewId, userId }) => {
    const interviewDoc = await MockInterviewModel.findById(interviewId);
    if (!interviewDoc) {
      throw new ResumeProcessingError({
        message: "Mock interview session not found.",
        code: "INTERVIEW_NOT_FOUND",
        statusCode: 404,
      });
    }
    if (String(interviewDoc.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to access this assessment report.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }

    let doc = await AssessmentReportModel.findOne({ interview: interviewDoc._id });

    // If interview finished before Phase 7 or missed enqueueing, generate cleanly on demand
    if (!doc && interviewDoc.status !== "in_progress") {
      return createAndEnqueueReport({ interviewId, userId });
    }

    if (!doc) {
      throw new ResumeProcessingError({
        message: "Assessment report will be available after the interview ends.",
        code: "REPORT_NOT_READY",
        statusCode: 409,
      });
    }

    await reconcileReportDoc(doc);
    return toReportStatusDTO(doc);
  };

  /**
   * Segmented analytics across Domain Prep, Resume Prep, Interactive Mock Interviews,
   * and Rubric-Version-Safe Assessment Score Trends.
   */
  const getDashboardAnalytics = async ({ userId }) => {
    const userObjectId = mongoose.Types.ObjectId.isValid(String(userId))
      ? new mongoose.Types.ObjectId(String(userId))
      : userId;

    const [sessions, resumesCount, interviews, reports] = await Promise.all([
      SessionModel.find({ user: userObjectId })
        .select("mode role topicsToFocus questions createdAt")
        .populate({ path: "questions", select: "isPinned" })
        .lean(),
      ResumeModel.countDocuments({ user: userObjectId, processingStatus: "completed" }),
      MockInterviewModel.find({ user: userObjectId })
        .sort({ createdAt: -1 })
        .select(
          "targetRole difficulty interviewType durationMinutes status startedAt completedAt createdAt finalSummary"
        )
        .lean(),
      AssessmentReportModel.find({ user: userObjectId })
        .sort({ completedAt: 1, createdAt: 1 })
        .lean(),
    ]);

    const domainSessions = sessions.filter((s) => (s.mode || "domain") === "domain");
    const resumeSessions = sessions.filter((s) => s.mode === "resume");

    const summarizeSessions = (list) => ({
      totalSessions: list.length,
      totalQuestions: list.reduce((acc, s) => acc + (s.questions?.length || 0), 0),
      pinnedQuestions: list.reduce(
        (acc, s) =>
          acc + (s.questions || []).filter((q) => Boolean(q?.isPinned)).length,
        0
      ),
    });

    const completedInterviews = interviews.filter((i) => i.status === "completed").length;
    const expiredInterviews = interviews.filter((i) => i.status === "expired").length;
    const endedEarlyInterviews = interviews.filter((i) => i.status === "ended_early").length;
    const inProgressInterviews = interviews.filter((i) => i.status === "in_progress").length;

    const finishedWithDuration = interviews.filter(
      (i) => i.startedAt && i.completedAt
    );
    const averageDurationSeconds =
      finishedWithDuration.length > 0
        ? Math.round(
            finishedWithDuration.reduce((acc, i) => {
              const diff =
                (new Date(i.completedAt).getTime() - new Date(i.startedAt).getTime()) /
                1000;
              return acc + Math.max(0, diff);
            }, 0) / finishedWithDuration.length
          )
        : 0;

    const completedReports = reports.filter((r) => r.status === "completed" && r.report);
    const processingReports = reports.filter(
      (r) => r.status === "queued" || r.status === "processing"
    ).length;
    const failedReports = reports.filter((r) => r.status === "failed").length;

    const reportByInterviewId = new Map(
      reports.map((r) => [String(r.interview), r])
    );

    // Group strictly by rubricVersion so incompatible rubric scores are never conflated
    const rubricGroupMap = new Map();
    const scoreTrend = [];
    const topicAggMap = new Map();

    for (const r of completedReports) {
      const score = Number(r.report?.overallScore ?? 0);
      const vKey = r.rubricVersion || "unknown";

      if (!rubricGroupMap.has(vKey)) {
        rubricGroupMap.set(vKey, {
          rubricId: r.rubricId,
          rubricVersion: vKey,
          interviewType: r.interviewType,
          scores: [],
        });
      }
      rubricGroupMap.get(vKey).scores.push(score);

      scoreTrend.push({
        reportId: String(r._id),
        interviewId: String(r.interview),
        completedAt: r.completedAt || r.updatedAt || r.createdAt,
        targetRole: r.targetRole,
        interviewType: r.interviewType,
        rubricId: r.rubricId,
        rubricVersion: vKey,
        overallScore: score,
        answeredAverageScore: Number(r.report?.answeredAverageScore ?? score),
        answeredCount: Number(r.report?.answeredCount ?? 0),
        skippedCount: Number(r.report?.skippedCount ?? 0),
      });

      for (const tc of r.report?.topicCoverage || []) {
        const topicName = String(tc.topic || "General").trim() || "General";
        if (!topicAggMap.has(topicName)) {
          topicAggMap.set(topicName, {
            topic: topicName,
            sessionsCount: 0,
            questionsAsked: 0,
            answeredCount: 0,
            skippedCount: 0,
            weightedSum: 0,
          });
        }
        const tBucket = topicAggMap.get(topicName);
        tBucket.sessionsCount += 1;
        tBucket.questionsAsked += Number(tc.questionsAsked || 0);
        tBucket.answeredCount += Number(tc.answeredCount || 0);
        tBucket.skippedCount += Number(tc.skippedCount || 0);
        tBucket.weightedSum += Number(tc.averageScore || 0) * Number(tc.answeredCount || 0);
      }
    }

    const rubricGroups = Array.from(rubricGroupMap.values()).map((grp) => {
      const count = grp.scores.length;
      const firstScore = grp.scores[0];
      const latestScore = grp.scores[count - 1];
      const averageScore = Math.round(grp.scores.reduce((a, b) => a + b, 0) / count);
      const deltaFromFirst = count >= 2 ? latestScore - firstScore : 0;
      return {
        rubricId: grp.rubricId,
        rubricVersion: grp.rubricVersion,
        interviewType: grp.interviewType,
        count,
        averageScore,
        firstScore,
        latestScore,
        deltaFromFirst,
      };
    });

    const topicPerformance = Array.from(topicAggMap.values())
      .map((t) => ({
        topic: t.topic,
        sessionsCount: t.sessionsCount,
        questionsAsked: t.questionsAsked,
        answeredCount: t.answeredCount,
        skippedCount: t.skippedCount,
        averageScore:
          t.answeredCount > 0 ? Math.round(t.weightedSum / t.answeredCount) : 0,
      }))
      .sort((a, b) => b.answeredCount - a.answeredCount || b.averageScore - a.averageScore);

    const interviewHistory = interviews.slice(0, 20).map((item) => {
      const linkedReport = reportByInterviewId.get(String(item._id));
      return {
        interviewId: String(item._id),
        targetRole: item.targetRole,
        interviewType: item.interviewType,
        difficulty: item.difficulty,
        durationMinutes: item.durationMinutes,
        status: item.status,
        createdAt: item.createdAt,
        completedAt: item.completedAt || null,
        reportStatus: linkedReport?.status || (item.status === "in_progress" ? "pending" : "none"),
        overallScore:
          linkedReport?.status === "completed"
            ? linkedReport.report?.overallScore ?? null
            : item.finalSummary?.overallScore ?? null,
        rubricVersion: linkedReport?.rubricVersion || null,
      };
    });

    return {
      domainPrep: summarizeSessions(domainSessions),
      resumePrep: {
        ...summarizeSessions(resumeSessions),
        analyzedResumes: resumesCount,
      },
      interactiveInterviews: {
        total: interviews.length,
        completed: completedInterviews,
        expired: expiredInterviews,
        endedEarly: endedEarlyInterviews,
        inProgress: inProgressInterviews,
        averageDurationSeconds,
      },
      assessments: {
        completedReports: completedReports.length,
        processingReports,
        failedReports,
        rubricGroups,
        scoreTrend,
        topicPerformance,
      },
      interviewHistory,
    };
  };

  return {
    createAndEnqueueReport,
    executeReportJob,
    markReportJobExhausted,
    getReportByInterviewId,
    getDashboardAnalytics,
  };
};

let defaultInstance = null;
const getReportProcessingService = () => {
  if (!defaultInstance) {
    defaultInstance = createReportProcessingService();
  }
  return defaultInstance;
};

module.exports = {
  toSafeReportDTO,
  toReportStatusDTO,
  createReportProcessingService,
  getReportProcessingService,
};
