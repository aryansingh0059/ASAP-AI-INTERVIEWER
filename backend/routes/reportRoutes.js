const express = require("express");
const { protect } = require("../middlewares/authMiddleware");
const { resumeRateLimiter } = require("../middlewares/rateLimiter");
const { createReportController } = require("../controllers/reportController");

const router = express.Router();
const controller = createReportController();

// Static analytics route must precede :interviewId parameter route
router.get("/analytics", protect, controller.getAnalyticsOverview);
router.get("/:interviewId/status", protect, controller.getReportStatusByInterview);
router.get("/:interviewId", protect, controller.getReportByInterview);
router.post("/:interviewId/retry", protect, resumeRateLimiter, controller.retryReportByInterview);

module.exports = router;
