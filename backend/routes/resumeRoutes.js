const express = require("express");
const { protect } = require("../middlewares/authMiddleware");
const { resumeRateLimiter } = require("../middlewares/rateLimiter");
const { handleResumeUpload } = require("../middlewares/resumeUploadMiddleware");
const {
  uploadResume,
  getMyResumes,
  getResumeById,
  updateResumeAnalysis,
  deleteResume,
} = require("../controllers/resumeController");

const router = express.Router();

router.post("/upload", protect, resumeRateLimiter, handleResumeUpload("resume"), uploadResume);
router.get("/", protect, getMyResumes);
router.get("/:id", protect, getResumeById);
router.patch("/:id", protect, updateResumeAnalysis);
router.delete("/:id", protect, deleteResume);

module.exports = router;
