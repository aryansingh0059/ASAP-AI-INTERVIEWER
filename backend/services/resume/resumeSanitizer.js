/**
 * resumeSanitizer.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Treats extracted resume text as untrusted content:
 *  1. Removes ASCII control characters.
 *  2. Neutralizes prompt-injection tags & directive overrides.
 *  3. Redacts personal identifiable information (emails, phone numbers,
 *     explicit address/DOB/ID lines) before sending text to external LLMs.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const DEFAULT_MAX_RESUME_TEXT_CHARS = 24000;

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{3,4}/g;
const LABELED_PII_LINE_REGEX =
  /^\s*(?:address|home address|residential address|date of birth|dob|ssn|passport|national id)\s*[:\-].*$/gim;

const INJECTION_PATTERNS = [
  /<\/?\s*untrusted_resume\s*>/gi,
  /<\/?\s*interview_transcript\s*>/gi,
  /\bignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?\b/gi,
  /\bdisregard\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?\b/gi,
  /\byou\s+are\s+now\b/gi,
  /^\s*(?:system|developer|assistant)\s*:\s*/gim,
];

const getMaxResumeTextChars = (env = process.env) => {
  const parsed = Number(env.RESUME_MAX_TEXT_CHARS);
  return Number.isFinite(parsed) && parsed >= 500
    ? Math.floor(parsed)
    : DEFAULT_MAX_RESUME_TEXT_CHARS;
};

const stripControlChars = (text) =>
  String(text || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");

const redactPhoneNumbers = (text) =>
  text.replace(PHONE_REGEX, (match) => {
    const digits = match.replace(/\D/g, "");
    // Avoid redacting years/version numbers like 2021-2025 or 4-digit numbers
    if (digits.length < 10 || digits.length > 15) {
      return match;
    }
    return "[REDACTED_PHONE]";
  });

const sanitizeResumeText = (rawText, { maxChars = getMaxResumeTextChars() } = {}) => {
  let text = stripControlChars(rawText);

  let injectionSignals = 0;
  for (const pattern of INJECTION_PATTERNS) {
    text = text.replace(pattern, () => {
      injectionSignals += 1;
      return "[FILTERED_DIRECTIVE]";
    });
  }

  let redactedCount = 0;
  text = text.replace(EMAIL_REGEX, () => {
    redactedCount += 1;
    return "[REDACTED_EMAIL]";
  });
  text = redactPhoneNumbers(text);
  text = text.replace(LABELED_PII_LINE_REGEX, () => {
    redactedCount += 1;
    return "[REDACTED_PII]";
  });

  const normalized = text.trim();
  const truncated = normalized.length > maxChars;
  const sanitizedText = truncated ? normalized.slice(0, maxChars) : normalized;

  return {
    sanitizedText,
    truncated,
    piiRedacted: redactedCount > 0 || sanitizedText.includes("[REDACTED_PHONE]"),
    injectionSignals,
  };
};

module.exports = {
  DEFAULT_MAX_RESUME_TEXT_CHARS,
  getMaxResumeTextChars,
  sanitizeResumeText,
};
