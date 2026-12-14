/**
 * reportController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Authenticated HTTP controllers for Phase 7 Assessment Reports & Dashboard
 * Analytics:
 *  - GET  /api/reports/analytics
 *  - GET  /api/reports/:interviewId
 *  - GET  /api/reports/:interviewId/status
 *  - POST /api/reports/:interviewId/retry
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { getReportProcessingService } = require("../services/assessment/reportProcessingService");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");
const { ErrorCategory } = require("../services/ai/errorClassifier");

const mapReportError = (err, fallbackMessage) => {
  if (err instanceof ResumeProcessingError) {
    return {
      status: err.statusCode || 400,
      body: {
        message: err.message,
        code: err.code,
      },
    };
  }

  if (err?.name === "CastError") {
    return {
      status: 400,
      body: {
        message: "Invalid interview or report identifier.",
        code: "INVALID_ID",
      },
    };
  }

  if (err?.category === ErrorCategory.RATE_LIMIT || err?.status === 429) {
    return {
      status: 429,
      body: {
        message: "AI scoring providers are busy right now. Please retry shortly.",
        code: "RATE_LIMIT",
      },
    };
  }

  if (err?.category === ErrorCategory.TIMEOUT) {
    return {
      status: 504,
      body: {
        message: "Assessment report generation timed out. Please retry.",
        code: "TIMEOUT",
      },
    };
  }

  return {
    status: 500,
    body: {
      message: fallbackMessage || "Failed to process assessment report request.",
      code: "REPORT_SERVER_ERROR",
    },
  };
};

const createReportController = ({
  reportService = getReportProcessingService(),
} = {}) => {
  const getAnalyticsOverview = async (req, res) => {
    try {
      const analytics = await reportService.getDashboardAnalytics({
        userId: req.user._id,
      });
      return res.json(analytics);
    } catch (err) {
      const mapped = mapReportError(err, "Failed to load performance analytics.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  const getReportByInterview = async (req, res) => {
    try {
      const result = await reportService.getReportByInterviewId({
        interviewId: req.params.interviewId,
        userId: req.user._id,
      });
      return res.json(result);
    } catch (err) {
      const mapped = mapReportError(err, "Failed to fetch interview assessment report.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  const getReportStatusByInterview = async (req, res) => {
    try {
      const result = await reportService.getReportByInterviewId({
        interviewId: req.params.interviewId,
        userId: req.user._id,
      });
      const { report: _omitReportBody, ...statusSummary } = result;
      return res.json(statusSummary);
    } catch (err) {
      const mapped = mapReportError(err, "Failed to fetch assessment report status.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  const retryReportByInterview = async (req, res) => {
    try {
      const result = await reportService.createAndEnqueueReport({
        interviewId: req.params.interviewId,
        userId: req.user._id,
        forceRetry: true,
      });
      const statusCode =
        result.status === "queued" || result.status === "processing" ? 202 : 200;
      return res.status(statusCode).json(result);
    } catch (err) {
      const mapped = mapReportError(err, "Failed to retry assessment report generation.");
      return res.status(mapped.status).json(mapped.body);
    }
  };

  return {
    getAnalyticsOverview,
    getReportByInterview,
    getReportStatusByInterview,
    retryReportByInterview,
  };
};

module.exports = {
  mapReportError,
  createReportController,
};
