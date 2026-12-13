/**
 * prompts.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Backward-compatible re-export of Mode 1 prompt templates from
 * `backend/prompts/interviewPrompts.js`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const {
  questionAnswerPrompt,
  conceptExplainPrompt,
} = require("../prompts/interviewPrompts");

module.exports = {
  questionAnswerPrompt,
  conceptExplainPrompt,
};
