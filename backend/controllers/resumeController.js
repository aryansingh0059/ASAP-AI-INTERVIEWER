const mongoose = require("mongoose");
const { getResumeProcessingService } = require("../services/resume/resumeProcessingService");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");
const { ErrorCategory } = require("../services/ai/errorClassifier");
const { updateResumeAnalysisInputSchema } = require("../validators/aiSchemas");

const handleResumeError = (res, err, fallbackMessage) => {
  if (err instanceof ResumeProcessingError) {
    return res.status(err.statusCode).json({
      message: err.message,
      code: err.code,
    });
  }

  if (err?.category === ErrorCategory.RATE_LIMIT) {
    return res.status(429).json({
      message: "AI service is currently busy. Please wait a moment and try again.",
      code: "AI_RATE_LIMIT",
    });
  }

  if (err?.category === ErrorCategory.TIMEOUT) {
    return res.status(504).json({
      message: "Resume analysis timed out. Please try again.",
      code: "AI_TIMEOUT",
    });
  }

  if (err?.category === ErrorCategory.INVALID_OUTPUT) {
    return res.status(502).json({
      message: "AI returned an invalid resume profile structure. Please try again.",
      code: "INVALID_AI_RESPONSE",
    });
  }

  console.error(
    JSON.stringify({
      component: "resume-controller",
      errorCode: err?.code || err?.category || "SERVER_ERROR",
      statusCode: err?.statusCode || 500,
    })
  );

  return res.status(500).json({
    message: fallbackMessage,
    code: "SERVER_ERROR",
  });
};

const createResumeController = ({ resumeService = null } = {}) => {
  const service = () => resumeService || getResumeProcessingService();

  const uploadResume = async (req, res) => {
    try {
      const targetRole = String(req.body?.targetRole || "").trim();
      const experienceLevel = String(req.body?.experienceLevel || "").trim();

      const enqueued = await service().enqueueResumeProcessing({
        userId: req.user._id,
        file: req.file,
        targetRole,
        experienceLevel,
      });

      return res.status(202).json({
        success: true,
        ...enqueued,
      });
    } catch (err) {
      return handleResumeError(res, err, "Failed to queue resume for processing.");
    }
  };

  const getMyResumes = async (req, res) => {
    try {
      const resumes = await service().listUserResumes({ userId: req.user._id });
      return res.status(200).json({
        success: true,
        resumes,
      });
    } catch (err) {
      return handleResumeError(res, err, "Failed to retrieve resumes.");
    }
  };

  const getResumeById = async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: "Invalid resume ID.", code: "INVALID_ID" });
      }

      const resume = await service().getUserResumeById({
        userId: req.user._id,
        resumeId: req.params.id,
      });

      return res.status(200).json({
        success: true,
        resume,
      });
    } catch (err) {
      return handleResumeError(res, err, "Failed to retrieve resume.");
    }
  };

  const getResumeStatus = async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: "Invalid resume ID.", code: "INVALID_ID" });
      }

      const statusPayload = await service().getResumeJobStatus({
        userId: req.user._id,
        resumeId: req.params.id,
      });

      return res.status(200).json({
        success: true,
        ...statusPayload,
      });
    } catch (err) {
      return handleResumeError(res, err, "Failed to retrieve resume processing status.");
    }
  };

  const retryResume = async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: "Invalid resume ID.", code: "INVALID_ID" });
      }

      const retried = await service().retryResumeProcessing({
        userId: req.user._id,
        resumeId: req.params.id,
      });

      return res.status(202).json({
        success: true,
        ...retried,
      });
    } catch (err) {
      return handleResumeError(res, err, "Failed to retry resume processing.");
    }
  };

  const updateResumeAnalysis = async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: "Invalid resume ID.", code: "INVALID_ID" });
      }

      const parsed = updateResumeAnalysisInputSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid resume analysis update payload.",
          code: "VALIDATION_ERROR",
        });
      }

      const resume = await service().updateUserResumeAnalysis({
        userId: req.user._id,
        resumeId: req.params.id,
        updates: parsed.data,
      });

      return res.status(200).json({
        success: true,
        resume,
      });
    } catch (err) {
      return handleResumeError(res, err, "Failed to update resume details.");
    }
  };

  const deleteResume = async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: "Invalid resume ID.", code: "INVALID_ID" });
      }

      await service().deleteUserResume({
        userId: req.user._id,
        resumeId: req.params.id,
      });

      return res.status(200).json({
        success: true,
        message: "Resume deleted successfully.",
      });
    } catch (err) {
      return handleResumeError(res, err, "Failed to delete resume.");
    }
  };

  return {
    uploadResume,
    getMyResumes,
    getResumeById,
    getResumeStatus,
    retryResume,
    updateResumeAnalysis,
    deleteResume,
  };
};

const defaultController = createResumeController();

module.exports = {
  createResumeController,
  uploadResume: defaultController.uploadResume,
  getMyResumes: defaultController.getMyResumes,
  getResumeById: defaultController.getResumeById,
  getResumeStatus: defaultController.getResumeStatus,
  retryResume: defaultController.retryResume,
  updateResumeAnalysis: defaultController.updateResumeAnalysis,
  deleteResume: defaultController.deleteResume,
};
