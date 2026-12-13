const multer = require("multer");
const path = require("path");
const { ALLOWED_MIME_TYPES, getMaxResumeBytes } = require("../services/resume/pdfValidator");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");

const createResumeUploader = ({ maxBytes = getMaxResumeBytes() } = {}) =>
  multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      const mime = String(file.mimetype || "").toLowerCase().trim();
      const ext = path.extname(String(file.originalname || "")).toLowerCase();

      if (!ALLOWED_MIME_TYPES.has(mime) || ext !== ".pdf") {
        return cb(
          new ResumeProcessingError({
            message: "Unsupported file type. Only PDF resumes (.pdf) are accepted.",
            code: "UNSUPPORTED_MEDIA_TYPE",
            statusCode: 415,
          })
        );
      }

      return cb(null, true);
    },
  });

const handleResumeUpload = (fieldName = "resume") => {
  const uploader = createResumeUploader().single(fieldName);

  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (!err) return next();

      if (err instanceof ResumeProcessingError) {
        return res.status(err.statusCode).json({
          message: err.message,
          code: err.code,
        });
      }

      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          const maxMb = (getMaxResumeBytes() / (1024 * 1024)).toFixed(1).replace(/\.0$/, "");
          return res.status(413).json({
            message: `Resume file exceeds the maximum allowed size of ${maxMb} MB.`,
            code: "FILE_TOO_LARGE",
          });
        }
        return res.status(400).json({
          message: err.message || "Invalid file upload request.",
          code: err.code || "UPLOAD_ERROR",
        });
      }

      return res.status(400).json({
        message: "Failed to process uploaded resume file.",
        code: "UPLOAD_ERROR",
      });
    });
  };
};

module.exports = {
  createResumeUploader,
  handleResumeUpload,
};
