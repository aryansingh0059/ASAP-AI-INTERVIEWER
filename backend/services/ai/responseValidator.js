const { ErrorCategory, AIServiceError } = require("./errorClassifier");

/**
 * Strip markdown code fences (```json ... ```) and extract valid JSON.
 */
const extractJsonString = (rawText) => {
  if (typeof rawText !== "string" || !rawText.trim()) {
    throw new AIServiceError({
      message: "AI returned an empty response.",
      category: ErrorCategory.INVALID_OUTPUT,
      statusCode: 502,
      retryable: true,
    });
  }

  const trimmed = rawText.trim();
  const stripped = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  // Fast path: direct JSON
  try {
    return JSON.parse(stripped);
  } catch {
    // Fallback: locate outermost JSON array or object if wrapped in brief text
    const firstBracket = stripped.indexOf("[");
    const lastBracket = stripped.lastIndexOf("]");
    const firstBrace = stripped.indexOf("{");
    const lastBrace = stripped.lastIndexOf("}");

    const candidates = [];
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      candidates.push({ start: firstBracket, text: stripped.slice(firstBracket, lastBracket + 1) });
    }
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidates.push({ start: firstBrace, text: stripped.slice(firstBrace, lastBrace + 1) });
    }
    candidates.sort((a, b) => a.start - b.start);

    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate.text);
      } catch {
        // try next candidate
      }
    }

    throw new AIServiceError({
      message: "AI returned malformed JSON that could not be parsed.",
      category: ErrorCategory.INVALID_OUTPUT,
      statusCode: 502,
      retryable: true,
    });
  }
};

/**
 * Parse raw AI text as JSON and validate strictly against a Zod schema.
 */
const validateStructuredResponse = (rawText, schema, { provider = null, model = null } = {}) => {
  let parsed;
  try {
    parsed = extractJsonString(rawText);
  } catch (err) {
    if (err instanceof AIServiceError) {
      err.provider = provider;
      err.model = model;
    }
    throw err;
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issueSummary = result.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");

    throw new AIServiceError({
      message: `AI output failed schema validation (${issueSummary}).`,
      category: ErrorCategory.INVALID_OUTPUT,
      statusCode: 502,
      provider,
      model,
      retryable: true,
      cause: result.error,
    });
  }

  return result.data;
};

module.exports = {
  extractJsonString,
  validateStructuredResponse,
};
