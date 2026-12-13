/**
 * resumeProcessingService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Controller-independent resume ingestion, background queueing, worker
 * execution, reconciliation, and CRUD logic.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const mongoose = require("mongoose");
const { UnrecoverableError } = require("bullmq");
const Resume = require("../../models/Resume");
const Session = require("../../models/Session");
const MockInterview = require("../../models/MockInterview");
const { getResumeVectorService } = require("./resumeVectorService");
const { ResumeProcessingError } = require("./resumeErrors");
const { validatePdfUpload } = require("./pdfValidator");
const { extractTextFromPdfBuffer } = require("./pdfExtractor");
const { sanitizeResumeText } = require("./resumeSanitizer");
const { analyzeResumeText } = require("./resumeAnalyzer");
const {
  storePrivateResumeAsset,
  fetchPrivateResumeAsset,
  deletePrivateResumeAsset,
} = require("./resumeStorage");
const { createAIService } = require("../ai/aiService");
const { createProviderRouter } = require("../ai/providerRouter");
const { createGeminiProvider } = require("../ai/providers/geminiProvider");
const { createGroqProvider } = require("../ai/providers/groqProvider");
const { createAICacheService } = require("../cache/aiCacheService");
const { ErrorCategory } = require("../ai/errorClassifier");
const {
  enqueueResumeJob,
  getResumeQueueJob,
} = require("../../queues/resumeQueue");
const {
  getResumeQueueName,
  getResumeExecutionBudget,
} = require("../../queues/queueConfig");

const DEFAULT_RETENTION_DAYS = 90;
const CURRENT_ANALYSIS_VERSION = "v1";

const PERMANENT_PDF_ERROR_CODES = new Set([
  "MISSING_FILE",
  "EMPTY_FILE",
  "FILE_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "INVALID_PDF_SIGNATURE",
  "ENCRYPTED_PDF",
  "SCANNED_OR_EMPTY_PDF",
  "MALFORMED_PDF",
  "MISSING_PDF_SOURCE",
]);

const computeRetentionDate = (env = process.env, nowFn = Date.now) => {
  const days = Number(env.RESUME_RETENTION_DAYS);
  const validDays = Number.isFinite(days) && days > 0 ? days : DEFAULT_RETENTION_DAYS;
  return new Date(nowFn() + validDays * 24 * 60 * 60 * 1000);
};

const toSafeResumeDTO = (doc) => {
  if (!doc) return null;
  const plain = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  delete plain.extractedText;
  delete plain.pendingPdfBuffer;
  if (plain.fileMetadata) {
    delete plain.fileMetadata.privateAssetId;
  }
  return plain;
};

const toStatusPayload = (doc, { includeResume = false } = {}) => {
  const safe = toSafeResumeDTO(doc);
  const payload = {
    resumeId: String(safe._id),
    jobId: safe.jobId || null,
    queueName: safe.queueName || getResumeQueueName(),
    processingStatus: safe.processingStatus,
    processingStage: safe.processingStage || safe.processingStatus,
    processingProgress: Number.isFinite(safe.processingProgress) ? safe.processingProgress : 0,
    attemptsMade: safe.attemptsMade || 0,
    retryCount: safe.retryCount || 0,
    processingError: safe.processingError || { code: null, message: null },
    queuedAt: safe.queuedAt || null,
    startedAt: safe.startedAt || null,
    completedAt: safe.completedAt || null,
    failedAt: safe.failedAt || null,
  };
  if (includeResume || safe.processingStatus === "completed") {
    payload.resume = safe;
  }
  return payload;
};

const createBoundedWorkerAIService = ({ maxRetriesPerProvider, requestTimeoutMs }) => {
  const router = createProviderRouter({
    providers: {
      gemini: createGeminiProvider(),
      groq: createGroqProvider(),
    },
    maxRetriesPerProvider,
    requestTimeoutMs,
  });
  return createAIService({
    router,
    aiCacheService: createAICacheService({ enabled: false }),
  });
};

const createResumeProcessingService = ({
  ResumeModel = Resume,
  SessionModel = Session,
  MockInterviewModel = MockInterview,
  vectorService = getResumeVectorService(),
  validateUploadFn = validatePdfUpload,
  extractPdfFn = extractTextFromPdfBuffer,
  sanitizeTextFn = sanitizeResumeText,
  analyzeTextFn = analyzeResumeText,
  storeAssetFn = storePrivateResumeAsset,
  fetchAssetFn = fetchPrivateResumeAsset,
  deleteAssetFn = deletePrivateResumeAsset,
  enqueueJobFn = enqueueResumeJob,
  getQueueJobFn = getResumeQueueJob,
  aiService = null,
  nowFn = Date.now,
  env = process.env,
} = {}) => {
  /**
   * Reconcile MongoDB queued/processing state against BullMQ job state
   * so missing/stalled/crashed jobs never leave the UI polling indefinitely.
   */
  const reconcileResumeDoc = async (doc) => {
    if (!doc) return doc;
    if (doc.processingStatus !== "queued" && doc.processingStatus !== "processing") {
      return doc;
    }

    const budget = getResumeExecutionBudget(env);
    const lastTouch = new Date(
      doc.lastHeartbeatAt || doc.startedAt || doc.queuedAt || doc.updatedAt || nowFn()
    ).getTime();
    const ageMs = nowFn() - lastTouch;

    const jobInfo = doc.jobId ? await getQueueJobFn(doc.jobId) : null;

    if (jobInfo && jobInfo.exists && jobInfo.state === "failed") {
      doc.processingStatus = "failed";
      doc.processingStage = "failed";
      doc.failedAt = doc.failedAt || new Date(nowFn());
      doc.processingError = {
        code: doc.processingError?.code || "JOB_FAILED",
        message:
          doc.processingError?.message ||
          jobInfo.failedReason ||
          "Resume processing failed. You can retry analysis.",
      };
      await doc.save();
      return doc;
    }

    if (jobInfo && !jobInfo.exists && ageMs > budget.staleJobGraceMs) {
      doc.processingStatus = "failed";
      doc.processingStage = "failed";
      doc.failedAt = new Date(nowFn());
      doc.processingError = {
        code: "JOB_MISSING_OR_STALLED",
        message: "Background processing job was interrupted or missing. You can retry analysis.",
      };
      await doc.save();
      return doc;
    }

    if (!jobInfo && doc.processingStatus === "queued" && ageMs > budget.staleJobGraceMs * 2) {
      doc.processingStatus = "failed";
      doc.processingStage = "failed";
      doc.failedAt = new Date(nowFn());
      doc.processingError = {
        code: "QUEUE_UNAVAILABLE",
        message: "Queue status could not be verified for an extended period. Please retry.",
      };
      await doc.save();
    }

    return doc;
  };

  /**
   * Phase 4 HTTP Producer:
   * 1. Validate PDF upload
   * 2. Deduplicate active identical (userId, sha256) submissions
   * 3. Persist Resume + private PDF source cleanly
   * 4. Enqueue minimal identifier job
   * 5. Mark failed cleanly if queue submission fails (HTTP 503)
   */
  const enqueueResumeProcessing = async ({
    userId,
    file,
    targetRole = "",
    experienceLevel = "",
  }) => {
    const validatedMeta = validateUploadFn(file);

    // Prevent concurrent duplicate jobs for the same user + identical PDF bytes
    const existingActive = await ResumeModel.findOne({
      user: userId,
      "fileMetadata.sha256": validatedMeta.sha256,
      processingStatus: { $in: ["queued", "processing"] },
    });

    if (existingActive) {
      const reconciled = await reconcileResumeDoc(existingActive);
      if (reconciled.processingStatus === "queued" || reconciled.processingStatus === "processing") {
        if (file && file.buffer) file.buffer = null;
        return {
          deduplicated: true,
          resume: toSafeResumeDTO(reconciled),
          ...toStatusPayload(reconciled),
        };
      }
    }

    let storedAsset = { storageProvider: "none", privateAssetId: null };
    let createdDoc = null;

    try {
      storedAsset = await storeAssetFn({
        buffer: file.buffer,
        sha256: validatedMeta.sha256,
        userId,
      });

      const stagedBuffer =
        storedAsset.storageProvider === "none" ? Buffer.from(file.buffer) : null;

      const queuedAt = new Date(nowFn());
      createdDoc = new ResumeModel({
        user: userId,
        fileMetadata: {
          ...validatedMeta,
          pageCount: 0,
          storageProvider: storedAsset.storageProvider,
          privateAssetId: storedAsset.privateAssetId,
        },
        pendingPdfBuffer: stagedBuffer,
        targetRoleHint: targetRole,
        experienceHint: experienceLevel,
        processingStatus: "queued",
        processingStage: "queued",
        processingProgress: 0,
        queueName: getResumeQueueName(env),
        queuedAt,
        lastHeartbeatAt: queuedAt,
        processingError: { code: null, message: null },
        analysisVersion: CURRENT_ANALYSIS_VERSION,
        retentionExpiresAt: computeRetentionDate(env, nowFn),
      });

      const deterministicJobId = `resume-${String(createdDoc._id)}`;
      createdDoc.jobId = deterministicJobId;
      await createdDoc.save();

      try {
        await enqueueJobFn({
          resumeId: String(createdDoc._id),
          userId: String(userId),
          targetRole,
          experienceLevel,
          jobId: deterministicJobId,
        });
      } catch (queueErr) {
        createdDoc.processingStatus = "failed";
        createdDoc.processingStage = "failed";
        createdDoc.failedAt = new Date(nowFn());
        createdDoc.processingError = {
          code: queueErr?.code || "QUEUE_UNAVAILABLE",
          message:
            queueErr?.message ||
            "Background processing queue is temporarily unavailable. Please retry.",
        };
        await createdDoc.save();
        throw queueErr;
      }

      return {
        deduplicated: false,
        resume: toSafeResumeDTO(createdDoc),
        ...toStatusPayload(createdDoc),
      };
    } catch (err) {
      // If saving the MongoDB record itself failed after uploading a private Cloudinary asset, clean up
      if (!createdDoc && storedAsset.privateAssetId) {
        await deleteAssetFn(storedAsset);
      }
      throw err;
    } finally {
      if (file && file.buffer) {
        file.buffer = null;
      }
    }
  };

  /**
   * Worker Job Executor:
   * Idempotent, progress-reporting, bounded by overall deadline, and throwing
   * BullMQ UnrecoverableError for permanent PDF/auth failures.
   */
  const executeResumeProcessingJob = async ({
    resumeId,
    userId,
    targetRole = "",
    experienceLevel = "",
    attemptsMade = 0,
    reportProgress = async () => {},
  }) => {
    const doc = await ResumeModel.findById(resumeId).select(
      "+pendingPdfBuffer +fileMetadata.privateAssetId +extractedText"
    );

    if (!doc) {
      throw new UnrecoverableError("Resume record no longer exists.");
    }

    if (String(doc.user) !== String(userId)) {
      throw new UnrecoverableError("Job user mismatch for resume record.");
    }

    // Idempotency guard: never re-analyze an already completed resume
    if (doc.processingStatus === "completed") {
      return {
        skipped: true,
        status: "completed",
        resumeId: String(doc._id),
      };
    }

    const budget = getResumeExecutionBudget(env);
    const originTime = new Date(doc.queuedAt || doc.createdAt || nowFn()).getTime();
    const remainingOverallMs = originTime + budget.overallDeadlineMs - nowFn();

    if (remainingOverallMs <= 0) {
      doc.processingStatus = "failed";
      doc.processingStage = "failed";
      doc.failedAt = new Date(nowFn());
      doc.processingError = {
        code: "JOB_DEADLINE_EXCEEDED",
        message: "Resume processing exceeded its overall execution deadline. Please retry.",
      };
      await doc.save();
      throw new UnrecoverableError(doc.processingError.message);
    }

    const updateProgress = async (stage, progress, extraFields = {}) => {
      doc.processingStatus = "processing";
      doc.processingStage = stage;
      doc.processingProgress = progress;
      doc.lastHeartbeatAt = new Date(nowFn());
      Object.assign(doc, extraFields);
      await doc.save();
      try {
        await reportProgress({ stage, progress });
      } catch {
        // progress event reporting must not abort valid processing
      }
    };

    try {
      await updateProgress("retrieving_resume", 15, {
        startedAt: doc.startedAt || new Date(nowFn()),
        attemptsMade: attemptsMade + 1,
        processingError: { code: null, message: null },
      });

      let pdfBuffer = doc.pendingPdfBuffer ? Buffer.from(doc.pendingPdfBuffer) : null;
      if (!pdfBuffer && doc.fileMetadata?.storageProvider === "cloudinary_private") {
        pdfBuffer = await fetchAssetFn({
          storageProvider: doc.fileMetadata.storageProvider,
          privateAssetId: doc.fileMetadata.privateAssetId,
        });
      }

      if (!pdfBuffer || pdfBuffer.length === 0) {
        throw new ResumeProcessingError({
          message: "Original PDF data is unavailable. Please upload the resume again.",
          code: "MISSING_PDF_SOURCE",
          statusCode: 422,
        });
      }

      const { text, pageCount } = await extractPdfFn(pdfBuffer);
      pdfBuffer = null;

      await updateProgress("extracting_text", 35, {
        fileMetadata: {
          ...(typeof doc.fileMetadata?.toObject === "function"
            ? doc.fileMetadata.toObject()
            : doc.fileMetadata),
          pageCount,
        },
      });

      const { sanitizedText, piiRedacted } = sanitizeTextFn(text);
      await updateProgress("sanitizing_content", 50, {
        extractedText: sanitizedText,
        piiRedacted,
      });

      const currentRemainingMs = Math.max(
        1000,
        originTime + budget.overallDeadlineMs - nowFn()
      );
      await updateProgress("analyzing_profile", 75);

      const boundedAIService =
        aiService ||
        createBoundedWorkerAIService({
          maxRetriesPerProvider: budget.aiMaxRetriesPerProvider,
          requestTimeoutMs: Math.min(budget.aiRequestTimeoutMs, currentRemainingMs),
        });

      const { analysis } = await analyzeTextFn({
        sanitizedText,
        targetRole: targetRole || doc.targetRoleHint || "",
        experienceLevel: experienceLevel || doc.experienceHint || "",
        aiService: boundedAIService,
      });

      doc.structuredAnalysis = analysis;
      doc.processingStatus = "completed";
      doc.processingStage = "completed";
      doc.processingProgress = 100;
      doc.completedAt = new Date(nowFn());
      doc.lastHeartbeatAt = doc.completedAt;
      doc.processingError = { code: null, message: null };
      doc.analysisVersion = CURRENT_ANALYSIS_VERSION;
      doc.pendingPdfBuffer = undefined; // Remove staged binary bytes once completed
      await doc.save();

      if (vectorService?.indexResumeChunks) {
        await vectorService.indexResumeChunks({
          userId: doc.user,
          resumeId: doc._id,
          sanitizedText: doc.extractedText,
        });
      }

      try {
        await reportProgress({ stage: "completed", progress: 100 });
      } catch {
        // ignore
      }

      return {
        skipped: false,
        status: "completed",
        resumeId: String(doc._id),
      };
    } catch (err) {
      if (err instanceof UnrecoverableError) {
        throw err;
      }

      const isPermanentPdf =
        err instanceof ResumeProcessingError && PERMANENT_PDF_ERROR_CODES.has(err.code);
      const isPermanentAI =
        err?.category === ErrorCategory.AUTH_CONFIG ||
        err?.category === ErrorCategory.BAD_REQUEST;

      const safeCode = err?.code || err?.category || "PROCESSING_FAILED";
      const safeMessage =
        err?.message || "Resume analysis failed due to an unexpected error.";

      if (isPermanentPdf || isPermanentAI) {
        doc.processingStatus = "failed";
        doc.processingStage = "failed";
        doc.failedAt = new Date(nowFn());
        doc.lastHeartbeatAt = doc.failedAt;
        doc.processingError = { code: safeCode, message: safeMessage };
        if (isPermanentPdf) {
          doc.pendingPdfBuffer = undefined; // Pointless to retry invalid/encrypted PDF
        }
        await doc.save();
        throw new UnrecoverableError(safeMessage);
      }

      // Transient error (rate limit, timeout, malformed AI output): record info and let BullMQ retry
      doc.lastHeartbeatAt = new Date(nowFn());
      doc.processingError = { code: safeCode, message: safeMessage };
      await doc.save();
      throw err;
    }
  };

  /**
   * Called when BullMQ exhausts all retry attempts on a failed job.
   */
  const markResumeJobExhausted = async ({ resumeId, code = "MAX_RETRIES_EXCEEDED", message }) => {
    const doc = await ResumeModel.findById(resumeId);
    if (!doc || doc.processingStatus === "completed") return null;

    doc.processingStatus = "failed";
    doc.processingStage = "failed";
    doc.failedAt = new Date(nowFn());
    doc.lastHeartbeatAt = doc.failedAt;
    doc.processingError = {
      code: doc.processingError?.code || code,
      message:
        message ||
        doc.processingError?.message ||
        "Resume processing failed after maximum retries.",
    };
    await doc.save();
    return toSafeResumeDTO(doc);
  };

  /**
   * Preserved Phase 3 synchronous processing method (usable directly in unit tests).
   */
  const processUploadedResume = async ({
    userId,
    file,
    targetRole = "",
    experienceLevel = "",
  }) => {
    const validatedMeta = validateUploadFn(file);
    const { text, pageCount } = await extractPdfFn(file.buffer);
    const { sanitizedText, piiRedacted } = sanitizeTextFn(text);

    const { analysis } = await analyzeTextFn({
      sanitizedText,
      targetRole,
      experienceLevel,
      aiService,
    });

    let storedAsset = { storageProvider: "none", privateAssetId: null };
    try {
      storedAsset = await storeAssetFn({
        buffer: file.buffer,
        sha256: validatedMeta.sha256,
        userId,
      });

      const created = await ResumeModel.create({
        user: userId,
        fileMetadata: {
          ...validatedMeta,
          pageCount,
          storageProvider: storedAsset.storageProvider,
          privateAssetId: storedAsset.privateAssetId,
        },
        extractedText: sanitizedText,
        piiRedacted,
        structuredAnalysis: analysis,
        processingStatus: "completed",
        processingStage: "completed",
        processingProgress: 100,
        completedAt: new Date(nowFn()),
        processingError: { code: null, message: null },
        analysisVersion: CURRENT_ANALYSIS_VERSION,
        retentionExpiresAt: computeRetentionDate(env, nowFn),
      });

      if (vectorService?.indexResumeChunks) {
        await vectorService.indexResumeChunks({
          userId,
          resumeId: created._id,
          sanitizedText,
        });
      }

      return toSafeResumeDTO(created);
    } catch (err) {
      if (storedAsset.privateAssetId) {
        await deleteAssetFn(storedAsset);
      }
      throw err;
    } finally {
      if (file && file.buffer) {
        file.buffer = null;
      }
    }
  };

  const listUserResumes = async ({ userId }) => {
    const docs = await ResumeModel.find({ user: userId })
      .sort({ createdAt: -1 })
      .select("-extractedText -pendingPdfBuffer -fileMetadata.privateAssetId");

    const reconciled = await Promise.all(docs.map((doc) => reconcileResumeDoc(doc)));
    return reconciled.map(toSafeResumeDTO);
  };

  const getUserResumeById = async ({ userId, resumeId }) => {
    const doc = await ResumeModel.findById(resumeId).select(
      "-extractedText -pendingPdfBuffer -fileMetadata.privateAssetId"
    );
    if (!doc) {
      throw new ResumeProcessingError({
        message: "Resume not found.",
        code: "RESUME_NOT_FOUND",
        statusCode: 404,
      });
    }
    if (String(doc.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to access this resume.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }
    await reconcileResumeDoc(doc);
    return toSafeResumeDTO(doc);
  };

  const getResumeJobStatus = async ({ userId, resumeId }) => {
    const doc = await ResumeModel.findById(resumeId).select(
      "-extractedText -pendingPdfBuffer -fileMetadata.privateAssetId"
    );
    if (!doc) {
      throw new ResumeProcessingError({
        message: "Resume not found.",
        code: "RESUME_NOT_FOUND",
        statusCode: 404,
      });
    }
    if (String(doc.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to access this resume status.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }

    await reconcileResumeDoc(doc);
    return toStatusPayload(doc);
  };

  const retryResumeProcessing = async ({ userId, resumeId }) => {
    const doc = await ResumeModel.findById(resumeId).select(
      "+pendingPdfBuffer +fileMetadata.privateAssetId -extractedText"
    );
    if (!doc) {
      throw new ResumeProcessingError({
        message: "Resume not found.",
        code: "RESUME_NOT_FOUND",
        statusCode: 404,
      });
    }
    if (String(doc.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to retry this resume.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }

    await reconcileResumeDoc(doc);

    if (doc.processingStatus === "completed") {
      return {
        deduplicated: true,
        resume: toSafeResumeDTO(doc),
        ...toStatusPayload(doc),
      };
    }

    if (doc.processingStatus === "queued" || doc.processingStatus === "processing") {
      return {
        deduplicated: true,
        resume: toSafeResumeDTO(doc),
        ...toStatusPayload(doc),
      };
    }

    const hasSource =
      Boolean(doc.pendingPdfBuffer && doc.pendingPdfBuffer.length > 0) ||
      Boolean(doc.fileMetadata?.privateAssetId);

    if (!hasSource) {
      throw new ResumeProcessingError({
        message: "Original PDF is no longer retained. Please upload the resume again.",
        code: "MISSING_PDF_SOURCE",
        statusCode: 422,
      });
    }

    const nextRetryCount = (doc.retryCount || 0) + 1;
    const nextJobId = `resume-${String(doc._id)}-r${nextRetryCount}`;
    const now = new Date(nowFn());

    doc.retryCount = nextRetryCount;
    doc.jobId = nextJobId;
    doc.processingStatus = "queued";
    doc.processingStage = "queued";
    doc.processingProgress = 0;
    doc.queuedAt = now;
    doc.failedAt = null;
    doc.lastHeartbeatAt = now;
    doc.processingError = { code: null, message: null };
    await doc.save();

    try {
      await enqueueJobFn({
        resumeId: String(doc._id),
        userId: String(userId),
        targetRole: doc.targetRoleHint || "",
        experienceLevel: doc.experienceHint || "",
        jobId: nextJobId,
      });
    } catch (queueErr) {
      doc.processingStatus = "failed";
      doc.processingStage = "failed";
      doc.failedAt = new Date(nowFn());
      doc.processingError = {
        code: queueErr?.code || "QUEUE_UNAVAILABLE",
        message:
          queueErr?.message ||
          "Background processing queue is temporarily unavailable. Please retry.",
      };
      await doc.save();
      throw queueErr;
    }

    return {
      deduplicated: false,
      resume: toSafeResumeDTO(doc),
      ...toStatusPayload(doc),
    };
  };

  const updateUserResumeAnalysis = async ({ userId, resumeId, updates }) => {
    const doc = await ResumeModel.findById(resumeId).select(
      "-extractedText -pendingPdfBuffer -fileMetadata.privateAssetId"
    );
    if (!doc) {
      throw new ResumeProcessingError({
        message: "Resume not found.",
        code: "RESUME_NOT_FOUND",
        statusCode: 404,
      });
    }
    if (String(doc.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to modify this resume.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }

    const currentAnalysis =
      typeof doc.structuredAnalysis?.toObject === "function"
        ? doc.structuredAnalysis.toObject()
        : { ...(doc.structuredAnalysis || {}) };

    doc.structuredAnalysis = {
      ...currentAnalysis,
      ...updates,
    };
    await doc.save();

    return toSafeResumeDTO(doc);
  };

  const deleteUserResume = async ({ userId, resumeId }) => {
    const doc = await ResumeModel.findById(resumeId).select("+fileMetadata.privateAssetId");
    if (!doc) {
      throw new ResumeProcessingError({
        message: "Resume not found.",
        code: "RESUME_NOT_FOUND",
        statusCode: 404,
      });
    }
    if (String(doc.user) !== String(userId)) {
      throw new ResumeProcessingError({
        message: "Not authorized to delete this resume.",
        code: "FORBIDDEN",
        statusCode: 403,
      });
    }

    if (doc.fileMetadata?.privateAssetId) {
      await deleteAssetFn({
        storageProvider: doc.fileMetadata.storageProvider,
        privateAssetId: doc.fileMetadata.privateAssetId,
      });
    }

    if (vectorService?.deleteResumeEmbeddings) {
      await vectorService.deleteResumeEmbeddings({
        userId,
        resumeId: doc._id,
      });
    }

    if (
      SessionModel?.updateMany &&
      (SessionModel !== Session || mongoose.connection.readyState === 1)
    ) {
      await SessionModel.updateMany(
        { user: userId, resume: doc._id },
        {
          $set: {
            resume: null,
            "resumeSnapshot.resumeDeleted": true,
          },
        }
      );
    }

    if (
      MockInterviewModel?.updateMany &&
      (MockInterviewModel !== MockInterview || mongoose.connection.readyState === 1)
    ) {
      await MockInterviewModel.updateMany(
        { user: userId, resume: doc._id },
        {
          $set: {
            resume: null,
            "resumeSnapshot.resumeDeleted": true,
          },
        }
      );
    }

    await doc.deleteOne();
    return { deleted: true, id: String(doc._id) };
  };

  return {
    enqueueResumeProcessing,
    executeResumeProcessingJob,
    markResumeJobExhausted,
    processUploadedResume,
    listUserResumes,
    getUserResumeById,
    getResumeJobStatus,
    retryResumeProcessing,
    updateUserResumeAnalysis,
    deleteUserResume,
  };
};

let defaultInstance = null;
const getResumeProcessingService = () => {
  if (!defaultInstance) {
    defaultInstance = createResumeProcessingService();
  }
  return defaultInstance;
};

module.exports = {
  DEFAULT_RETENTION_DAYS,
  CURRENT_ANALYSIS_VERSION,
  PERMANENT_PDF_ERROR_CODES,
  computeRetentionDate,
  toSafeResumeDTO,
  toStatusPayload,
  createResumeProcessingService,
  getResumeProcessingService,
};
