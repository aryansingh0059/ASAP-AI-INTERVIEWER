const { ErrorCategory, AIServiceError, classifyAIError } = require("./errorClassifier");

const DEFAULT_REQUEST_TIMEOUT_MS = 25000;
const DEFAULT_ATTEMPT_TIMEOUT_MS = 10000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_BASE_BACKOFF_MS = 300;
const DEFAULT_MAX_BACKOFF_MS = 4000;

const parsePositiveInt = (value, fallback, min = 0) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= min ? Math.floor(num) : fallback;
};

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const defaultLogger = (level, payload) => {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: "ai-router",
    ...payload,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

/**
 * Exponential backoff with equal jitter (50%–100% of capped delay).
 */
const computeBackoffMs = (
  retryIndex,
  { baseDelayMs = DEFAULT_BASE_BACKOFF_MS, maxBackoffMs = DEFAULT_MAX_BACKOFF_MS, randomFn = Math.random } = {}
) => {
  const exponential = Math.min(maxBackoffMs, baseDelayMs * 2 ** retryIndex);
  const jitterFactor = 0.5 + 0.5 * randomFn();
  return Math.max(1, Math.round(exponential * jitterFactor));
};

/**
 * Resolve ordered provider names from env/options without duplicates.
 */
const resolveProviderOrder = ({
  primaryProvider = process.env.AI_PRIMARY_PROVIDER || "gemini",
  fallbackProvider = process.env.AI_FALLBACK_PROVIDER || "groq",
  providerOrder = process.env.AI_PROVIDER_ORDER || "",
  availableProviders = [],
} = {}) => {
  const rawList = providerOrder.trim()
    ? providerOrder.split(",")
    : [primaryProvider, fallbackProvider];

  const normalized = rawList
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p && p !== "none" && availableProviders.includes(p));

  return [...new Set(normalized)];
};

/**
 * Run a single async call with a strict AbortController + Promise.race timeout.
 */
const runWithTimeout = async (fn, timeoutMs, { provider, model }) => {
  if (timeoutMs <= 0) {
    throw new AIServiceError({
      message: "AI request deadline exceeded.",
      category: ErrorCategory.TIMEOUT,
      statusCode: 504,
      provider,
      model,
      retryable: false,
    });
  }

  const controller = new AbortController();
  let timerId;

  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const timeoutErr = new AIServiceError({
        message: `AI attempt timed out after ${timeoutMs}ms.`,
        category: ErrorCategory.TIMEOUT,
        statusCode: 504,
        provider,
        model,
        retryable: true,
      });
      controller.abort(timeoutErr);
      reject(timeoutErr);
    }, timeoutMs);
  });

  try {
    return await Promise.race([fn(controller.signal), timeoutPromise]);
  } finally {
    clearTimeout(timerId);
  }
};

/**
 * Create a bounded multi-provider router with deadline enforcement,
 * exponential backoff + jitter, permanent-error fast-fail, and fallback.
 */
const createProviderRouter = ({
  providers = {},
  primaryProvider = process.env.AI_PRIMARY_PROVIDER || "gemini",
  fallbackProvider = process.env.AI_FALLBACK_PROVIDER || "groq",
  providerOrder = process.env.AI_PROVIDER_ORDER || "",
  requestTimeoutMs = parsePositiveInt(process.env.AI_REQUEST_TIMEOUT_MS, DEFAULT_REQUEST_TIMEOUT_MS, 50),
  attemptTimeoutMs = parsePositiveInt(process.env.AI_ATTEMPT_TIMEOUT_MS, DEFAULT_ATTEMPT_TIMEOUT_MS, 20),
  maxRetriesPerProvider = parsePositiveInt(process.env.AI_MAX_RETRIES, DEFAULT_MAX_RETRIES, 0),
  baseBackoffMs = DEFAULT_BASE_BACKOFF_MS,
  maxBackoffMs = DEFAULT_MAX_BACKOFF_MS,
  sleepFn = defaultSleep,
  randomFn = Math.random,
  nowFn = Date.now,
  logger = defaultLogger,
} = {}) => {
  const execute = async ({
    operation = "ai_generate",
    systemPrompt = "",
    userPrompt,
    validateFn = null,
    overrideOrder = null,
  }) => {
    const orderedNames =
      Array.isArray(overrideOrder) && overrideOrder.length > 0
        ? overrideOrder
        : resolveProviderOrder({
            primaryProvider,
            fallbackProvider,
            providerOrder,
            availableProviders: Object.keys(providers),
          });

    const configuredProviders = orderedNames
      .map((name) => providers[name])
      .filter((p) => p && typeof p.generate === "function" && (!p.isConfigured || p.isConfigured()));

    if (configuredProviders.length === 0) {
      logger("error", {
        event: "ai_no_configured_providers",
        operation,
        outcome: "failed",
      });
      throw new AIServiceError({
        message: "No configured AI providers available. Check GEMINI_API_KEY or GROQ_API_KEY.",
        category: ErrorCategory.AUTH_CONFIG,
        statusCode: 500,
        retryable: false,
      });
    }

    const requestStart = nowFn();
    const deadlineAt = requestStart + requestTimeoutMs;
    const maxAttemptsPerProvider = 1 + maxRetriesPerProvider;

    let lastError = null;
    let previousProviderName = null;

    for (const provider of configuredProviders) {
      if (previousProviderName) {
        logger("warn", {
          event: "ai_provider_fallback",
          operation,
          fallbackFrom: previousProviderName,
          provider: provider.name,
        });
      }

      for (let attempt = 1; attempt <= maxAttemptsPerProvider; attempt++) {
        const remainingMs = deadlineAt - nowFn();
        if (remainingMs <= 0) {
          const deadlineErr = new AIServiceError({
            message: "AI request deadline exceeded.",
            category: ErrorCategory.TIMEOUT,
            statusCode: 504,
            provider: provider.name,
            retryable: false,
          });
          logger("error", {
            event: "ai_deadline_exceeded",
            operation,
            provider: provider.name,
            latencyMs: nowFn() - requestStart,
            errorCategory: deadlineErr.category,
            outcome: "failed",
          });
          throw deadlineErr;
        }

        const attemptStart = nowFn();
        const attemptLimitMs = Math.min(attemptTimeoutMs, remainingMs);
        let activeModel = null;

        try {
          const result = await runWithTimeout(
            async (signal) => {
              const response = await provider.generate({ systemPrompt, userPrompt, signal });
              activeModel = response.model || activeModel;
              const data = typeof validateFn === "function"
                ? validateFn(response.text, { provider: response.provider, model: response.model })
                : response.text;
              return { ...response, data };
            },
            attemptLimitMs,
            { provider: provider.name, model: activeModel }
          );

          logger("info", {
            event: "ai_request_succeeded",
            operation,
            provider: result.provider,
            model: result.model,
            attempt,
            latencyMs: nowFn() - attemptStart,
            totalLatencyMs: nowFn() - requestStart,
            fallbackFrom: previousProviderName,
            outcome: "success",
          });

          return result;
        } catch (rawErr) {
          const classified = classifyAIError(rawErr, {
            provider: provider.name,
            model: rawErr?.model || activeModel,
          });
          lastError = classified;

          logger("warn", {
            event: "ai_attempt_failed",
            operation,
            provider: provider.name,
            model: classified.model || activeModel,
            attempt,
            latencyMs: nowFn() - attemptStart,
            errorCategory: classified.category,
            statusCode: classified.statusCode,
            retryable: classified.retryable,
            outcome: "retry_or_fallback",
          });

          // Never retry permanent auth/config or bad-request failures on the same provider
          if (!classified.retryable || classified.skipProvider) {
            break;
          }

          // No more retries left on this provider -> move to fallback provider
          if (attempt >= maxAttemptsPerProvider) {
            break;
          }

          // Check remaining deadline before sleeping for backoff
          const postAttemptRemaining = deadlineAt - nowFn();
          const backoffMs = computeBackoffMs(attempt - 1, {
            baseDelayMs: baseBackoffMs,
            maxBackoffMs,
            randomFn,
          });

          if (postAttemptRemaining <= backoffMs) {
            lastError = new AIServiceError({
              message: "AI request deadline exceeded during retry backoff.",
              category: ErrorCategory.TIMEOUT,
              statusCode: 504,
              provider: provider.name,
              model: classified.model,
              retryable: false,
              cause: classified,
            });
            logger("error", {
              event: "ai_deadline_exceeded",
              operation,
              provider: provider.name,
              latencyMs: nowFn() - requestStart,
              errorCategory: ErrorCategory.TIMEOUT,
              outcome: "failed",
            });
            throw lastError;
          }

          logger("info", {
            event: "ai_retry_scheduled",
            operation,
            provider: provider.name,
            attempt: attempt + 1,
            retryDelayMs: backoffMs,
          });

          await sleepFn(backoffMs);
        }
      }

      previousProviderName = provider.name;
    }

    logger("error", {
      event: "ai_all_providers_failed",
      operation,
      totalLatencyMs: nowFn() - requestStart,
      errorCategory: lastError?.category || ErrorCategory.TRANSIENT,
      statusCode: lastError?.statusCode || 500,
      outcome: "failed",
    });

    throw (
      lastError ||
      new AIServiceError({
        message: "All AI providers failed to complete the request.",
        category: ErrorCategory.TRANSIENT,
        statusCode: 502,
      })
    );
  };

  return { execute };
};

module.exports = {
  DEFAULT_REQUEST_TIMEOUT_MS,
  DEFAULT_ATTEMPT_TIMEOUT_MS,
  DEFAULT_MAX_RETRIES,
  computeBackoffMs,
  resolveProviderOrder,
  createProviderRouter,
};
