/**
 * resumeProcessingService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Controller-independent resume ingestion, extraction, analysis, and CRUD logic.
 * Designed so Phase 4 BullMQ background workers can execute the exact same
 * pipeline without Express `req`/`res` coupling.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const Resume = require("../../models/Resume");
const { ResumeProcessingError } = require("./resumeErrors");
const { validatePdfUpload } = require("./pdfValidator");
const { extractTextFromPdfBuffer } = require("./pdfExtractor");
const { sanitizeResumeText } = require("./resumeSanitizer");
const { analyzeResumeText } = require("./resumeAnalyzer");
const { storePrivateResumeAsset, deletePrivateResumeAsset } = require("./resumeStorage");

const DEFAULT_RETENTION_DAYS = 90;
const CURRENT_ANALYSIS_VERSION = "v1";

const computeRetentionDate = (env = process.env, nowFn = Date.now) => {
  const days = Number(env.RESUME_RETENTION_DAYS);
  const validDays = Number.isFinite(days) && days > 0 ? days : DEFAULT_RETENTION_DAYS;
  return new Date(nowFn() + validDays * 24 * 60 * 60 * 1000);
};

const toSafeResumeDTO = (doc) => {
  if (!doc) return null;
  const plain = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  delete plain.extractedText;
  if (plain.fileMetadata) {
    delete plain.fileMetadata.privateAssetId;
  }
  return plain;
};

/**
 * Full synchronous resume processing pipeline (reusable by Phase 4 workers).
 */
const createResumeProcessingService = ({
  ResumeModel = Resume,
  validateUploadFn = validatePdfUpload,
  extractPdfFn = extractTextFromPdfBuffer,
  sanitizeTextFn = sanitizeResumeText,
  analyzeTextFn = analyzeResumeText,
  storeAssetFn = storePrivateResumeAsset,
  deleteAssetFn = deletePrivateResumeAsset,
  aiService = null,
} = {}) => {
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
        processingError: { code: null, message: null },
        analysisVersion: CURRENT_ANALYSIS_VERSION,
        retentionExpiresAt: computeRetentionDate(),
      });

      return toSafeResumeDTO(created);
    } catch (err) {
      if (storedAsset.privateAssetId) {
        await deleteAssetFn(storedAsset);
      }
      throw err;
    } finally {
      // Clear in-memory buffer reference promptly after processing
      if (file && file.buffer) {
        file.buffer = null;
      }
    }
  };

  const listUserResumes = async ({ userId }) => {
    const docs = await ResumeModel.find({ user: userId })
      .sort({ createdAt: -1 })
      .select("-extractedText -fileMetadata.privateAssetId");
    return docs.map(toSafeResumeDTO);
  };

  const getUserResumeById = async ({ userId, resumeId }) => {
    const doc = await ResumeModel.findById(resumeId).select(
      "-extractedText -fileMetadata.privateAssetId"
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
    return toSafeResumeDTO(doc);
  };

  const updateUserResumeAnalysis = async ({ userId, resumeId, updates }) => {
    const doc = await ResumeModel.findById(resumeId);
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

    await doc.deleteOne();
    return { deleted: true, id: String(doc._id) };
  };

  return {
    processUploadedResume,
    listUserResumes,
    getUserResumeById,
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
  computeRetentionDate,
  toSafeResumeDTO,
  createResumeProcessingService,
  getResumeProcessingService,
};
