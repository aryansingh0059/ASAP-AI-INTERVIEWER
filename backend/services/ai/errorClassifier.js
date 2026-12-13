/**
 * errorClassifier.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Normalized AI error types and classification so the provider router never
 * retries permanent auth/configuration errors and always bounds transient/rate-
 * limit retries safely.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const ErrorCategory = Object.freeze({
  AUTH_CONFIG: "AUTH_CONFIG",
  RATE_LIMIT: "RATE_LIMIT",
  TIMEOUT: "TIMEOUT",
  INVALID_OUTPUT: "INVALID_OUTPUT",
  MODEL_NOT_FOUND: "MODEL_NOT_FOUND",
  BAD_REQUEST: "BAD_REQUEST",
  TRANSIENT: "TRANSIENT",
});

class AIServiceError extends Error {
  constructor({
    message,
    category = ErrorCategory.TRANSIENT,
    statusCode = 500,
    provider = null,
    model = null,
    retryable = false,
    skipProvider = false,
    cause = null,
  }) {
    super(message);
    this.name = "AIServiceError";
    this.category = category;
    this.statusCode = statusCode;
    this.provider = provider;
    this.model = model;
    this.retryable = retryable;
    this.skipProvider = skipProvider;
    if (cause) {
      this.cause = cause;
    }
  }
}

/** Redact token-like strings from error messages before logging */
const sanitizeErrorMessage = (rawMessage) =>
  String(rawMessage || "Unknown AI provider error")
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, "[REDACTED_KEY]")
    .replace(/gsk_[0-9A-Za-z\-_]{10,}/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[0-9A-Za-z\-_.]+/gi, "Bearer [REDACTED]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]");

const extractStatusCode = (err) => {
  if (!err || typeof err !== "object") return null;
  const candidate =
    err.status ??
    err.statusCode ??
    err.httpStatus ??
    err.response?.status ??
    (typeof err.code === "number" ? err.code : null);
  return Number.isFinite(Number(candidate)) ? Number(candidate) : null;
};

/**
 * Classify raw SDK / network / validation errors into normalized categories.
 */
const classifyAIError = (err, { provider = null, model = null } = {}) => {
  if (err instanceof AIServiceError) {
    return err;
  }

  const status = extractStatusCode(err);
  const safeMsg = sanitizeErrorMessage(err?.message || String(err || ""));
  const lower = safeMsg.toLowerCase();

  // 1. Timeout / Abort
  if (
    err?.name === "AbortError" ||
    err?.name === "TimeoutError" ||
    err?.code === "ETIMEDOUT" ||
    err?.code === "ABORT_ERR" ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("deadline exceeded") ||
    lower.includes("aborted")
  ) {
    return new AIServiceError({
      message: "AI request timed out before completing.",
      category: ErrorCategory.TIMEOUT,
      statusCode: 504,
      provider,
      model,
      retryable: true,
      skipProvider: false,
      cause: err,
    });
  }

  // 2. Permanent Authentication / Configuration Failures (DO NOT retry on same provider)
  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("incorrect api key") ||
    lower.includes("authentication") ||
    lower.includes("unauthorized") ||
    lower.includes("permission denied") ||
    lower.includes("missing api key") ||
    lower.includes("not configured")
  ) {
    return new AIServiceError({
      message: `AI provider "${provider || "unknown"}" authentication or configuration failed.`,
      category: ErrorCategory.AUTH_CONFIG,
      statusCode: 500,
      provider,
      model,
      retryable: false,
      skipProvider: true,
      cause: err,
    });
  }

  // 3. Rate Limit / Quota Exhaustion
  if (
    status === 429 ||
    lower.includes("429") ||
    lower.includes("rate limit") ||
    lower.includes("rate_limit") ||
    lower.includes("quota") ||
    lower.includes("resource_exhausted") ||
    lower.includes("too many requests")
  ) {
    return new AIServiceError({
      message: "AI provider rate limit or quota exceeded.",
      category: ErrorCategory.RATE_LIMIT,
      statusCode: 429,
      provider,
      model,
      retryable: true,
      skipProvider: false,
      cause: err,
    });
  }

  // 4. Model not found / deprecated (allow rotating to another model or fallback provider)
  if (
    status === 404 ||
    lower.includes("model_not_found") ||
    (lower.includes("model") && lower.includes("not found")) ||
    lower.includes("is not supported for generatecontent")
  ) {
    return new AIServiceError({
      message: `AI model "${model || "unknown"}" unavailable on provider "${provider || "unknown"}".`,
      category: ErrorCategory.MODEL_NOT_FOUND,
      statusCode: 502,
      provider,
      model,
      retryable: true,
      skipProvider: false,
      cause: err,
    });
  }

  // 5. Invalid client request (non-retryable)
  if (status === 400 || status === 422) {
    return new AIServiceError({
      message: `AI provider rejected the request (${status}).`,
      category: ErrorCategory.BAD_REQUEST,
      statusCode: 400,
      provider,
      model,
      retryable: false,
      skipProvider: true,
      cause: err,
    });
  }

  // 6. Transient server/network failures
  return new AIServiceError({
    message: safeMsg || "Temporary AI provider failure.",
    category: ErrorCategory.TRANSIENT,
    statusCode: status && status >= 500 ? status : 502,
    provider,
    model,
    retryable: true,
    skipProvider: false,
    cause: err,
  });
};

module.exports = {
  ErrorCategory,
  AIServiceError,
  classifyAIError,
  sanitizeErrorMessage,
};
