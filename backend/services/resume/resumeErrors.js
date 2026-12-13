class ResumeProcessingError extends Error {
  constructor({ message, code = "RESUME_PROCESSING_ERROR", statusCode = 400, cause = null }) {
    super(message);
    this.name = "ResumeProcessingError";
    this.code = code;
    this.statusCode = statusCode;
    if (cause) {
      this.cause = cause;
    }
  }
}

module.exports = { ResumeProcessingError };
