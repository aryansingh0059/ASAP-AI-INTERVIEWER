const express = require("express");
const { protect } = require("../middlewares/authMiddleware");
const { voiceInterviewRateLimiter } = require("../middlewares/rateLimiter");
const { createMockInterviewController } = require("../controllers/mockInterviewController");

const router = express.Router();
const controller = createMockInterviewController();

router.post("/", protect, voiceInterviewRateLimiter, controller.startInterview);
router.get("/", protect, controller.listInterviews);
router.get("/:id", protect, controller.getInterviewById);
router.post("/:id/answer", protect, voiceInterviewRateLimiter, controller.submitAnswer);
router.post("/:id/skip", protect, voiceInterviewRateLimiter, controller.skipQuestion);
router.post("/:id/end", protect, controller.endInterview);

module.exports = router;
