const crypto = require("crypto");
const path = require("path");
const { ResumeProcessingError } = require("./resumeErrors");

const DEFAULT_MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "application/x-pdf"]);
const PDF_MAGIC_PREFIX = Buffer.from("%PDF-", "ascii");

const getMaxResumeBytes = (env = process.env) => {
  const parsed = Number(env.RESUME_MAX_FILE_SIZE_BYTES);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_MAX_RESUME_BYTES;
};

const sanitizeFilename = (originalName) => {
  const base = path.basename(String(originalName || "resume.pdf"));
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return cleaned || "resume.pdf";
};

/**
 * Inspect initial bytes for the `%PDF-` signature (allowing optional UTF-8 BOM
 * or leading whitespace within the first 32 bytes).
 */
const hasPdfMagicSignature = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < PDF_MAGIC_PREFIX.length) {
    return false;
  }
  const head = buffer.subarray(0, Math.min(32, buffer.length));
  return head.indexOf(PDF_MAGIC_PREFIX) !== -1;
};

const validatePdfUpload = (file, { maxBytes = getMaxResumeBytes() } = {}) => {
  if (!file || !file.buffer) {
    throw new ResumeProcessingError({
      message: "No PDF resume file was uploaded.",
      code: "MISSING_FILE",
      statusCode: 400,
    });
  }

  const sizeBytes = Buffer.isBuffer(file.buffer) ? file.buffer.length : Number(file.size || 0);
  if (sizeBytes === 0) {
    throw new ResumeProcessingError({
      message: "Uploaded PDF file is empty.",
      code: "EMPTY_FILE",
      statusCode: 400,
    });
  }

  if (sizeBytes > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "");
    throw new ResumeProcessingError({
      message: `Resume file exceeds the maximum allowed size of ${maxMb} MB.`,
      code: "FILE_TOO_LARGE",
      statusCode: 413,
    });
  }

  const mime = String(file.mimetype || "").toLowerCase().trim();
  const ext = path.extname(String(file.originalname || "")).toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mime) || ext !== ".pdf") {
    throw new ResumeProcessingError({
      message: "Unsupported file type. Only PDF resumes (.pdf) are accepted.",
      code: "UNSUPPORTED_MEDIA_TYPE",
      statusCode: 415,
    });
  }

  if (!hasPdfMagicSignature(file.buffer)) {
    throw new ResumeProcessingError({
      message: "Invalid PDF signature. The uploaded file does not appear to be a valid PDF.",
      code: "INVALID_PDF_SIGNATURE",
      statusCode: 415,
    });
  }

  const sha256 = crypto.createHash("sha256").update(file.buffer).digest("hex");

  return {
    originalName: sanitizeFilename(file.originalname),
    mimeType: "application/pdf",
    sizeBytes,
    sha256,
  };
};

module.exports = {
  DEFAULT_MAX_RESUME_BYTES,
  ALLOWED_MIME_TYPES,
  getMaxResumeBytes,
  sanitizeFilename,
  hasPdfMagicSignature,
  validatePdfUpload,
};
