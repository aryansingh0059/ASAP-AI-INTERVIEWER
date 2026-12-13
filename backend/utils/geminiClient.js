/**
 * geminiClient.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Backward-compatible adapter delegating legacy `callGemini(prompt)` calls
 * to the centralized LangChain-based AI service (`services/ai/aiService.js`).
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { getAIService } = require("../services/ai/aiService");

const callGemini = async (prompt) =>
  getAIService().generateText({
    operation: "legacy_call_gemini",
    userPrompt: prompt,
    overrideOrder: ["gemini"],
  });

module.exports = { callGemini };
