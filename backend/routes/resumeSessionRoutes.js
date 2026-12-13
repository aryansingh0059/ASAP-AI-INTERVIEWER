const express = require("express");
const { protect } = require("../middlewares/authMiddleware");
const { resumeRateLimiter } = require("../middlewares/rateLimiter");
const { createResumeSessionController } = require("../controllers/resumeSessionController");

const router = express.Router();
const controller = createResumeSessionController();

router.post("/", protect, resumeRateLimiter, controller.createResumeSession);
router.get("/:id/status", protect, controller.getResumeSessionStatus);
router.post("/:id/retry", protect, resumeRateLimiter, controller.retryResumeSession);
router.post("/:id/regenerate", protect, resumeRateLimiter, controller.regenerateResumeSessionQuestions);

module.exports = router;
