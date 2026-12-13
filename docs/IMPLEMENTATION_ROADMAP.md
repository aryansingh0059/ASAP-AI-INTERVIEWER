# Implementation Roadmap & Integration Strategy

This roadmap sequences the evolution of **ASAP AI Interviewer** from its Mode 1 baseline into a three-mode GenAI interview preparation system while adhering to the zero-budget deployment rules and mandatory phase workflow in [AGENTS.md](../AGENTS.md).

---

## 1. Proposed Integration Points (Preserving Mode 1)

### Backend Integration Points (`backend/`)
- **Validation & Security Layer (`backend/validators/`, `backend/middlewares/`):** Add `Zod` request/response schemas and ownership helper middleware (`verifySessionOwnership`, `verifyQuestionOwnership`) without altering existing Mode 1 response payloads.
- **LLM Gateway (`backend/services/llm/`):** Refactor/wrap `utils/geminiClient.js` into a provider-agnostic gateway supporting **Google Gemini** and **Groq** with explicit `AbortController` timeouts, bounded retries, and `Zod` structured output parsing—while preserving `callGemini()` for Mode 1 compatibility.
- **Redis & BullMQ Infrastructure (`backend/config/redis.js`, `backend/queues/`, `backend/workers/`):** Introduce `ioredis` client with graceful degradation and `BullMQ` workers strictly for background tasks (heavy PDF indexing/embedding, post-interview evaluation reports).
- **Mode 2 Module (`routes/resumeRoutes.js`, `controllers/resumeController.js`, `services/resume/`):** Untrusted PDF parsing, prompt-injection sanitization, `LangChain.js` structured candidate profile extraction, and personalized question generation feeding into `Session` / `Question` (or `mode: "resume"` extension).
- **Mode 3 Module (`routes/voiceInterviewRoutes.js`, `controllers/voiceInterviewController.js`, `services/voice/`):** `LangGraph.js` stateful interview graph (questioning, adaptive follow-up, difficulty/topic branching, per-question & session timers), STT/TTS adapters, Redis ephemeral turn state, and MongoDB `VoiceInterview` transcript + evaluation persistence.

### Frontend Integration Points (`frontend/interview-prep-ai/src/`)
- **Route Protection (`src/components/auth/ProtectedRoute.jsx`):** Wrap `/dashboard`, `/interview-prep/:sessionId`, and new Mode 2 / Mode 3 routes so unauthenticated users redirect cleanly to `/`.
- **Dashboard Mode Entry (`src/pages/Home/Dashboard.jsx`):** Preserve the existing stats bar and Mode 1 `CreateSessionForm` modal; add a clean **Mode Selector** (Domain Prep · Resume Prep · Voice Interview) matching the monochrome `Urbanist` + rounded-2xl card design system.
- **Mode 1 Bug Fixes & Completion:** Fix `InterviewPrep.jsx` `setError` → `setErrorMsg`, refresh `fetchStats()` after `deleteSession`, expose Question Notes UI on `QuestionCard.jsx`, and resolve baseline ESLint errors.
- **Mode 2 UI (`src/pages/ResumePrep/`):** PDF drag-and-drop upload, parsed profile preview/confirmation, job status indicator, and personalized session launch into `/interview-prep/:sessionId`.
- **Mode 3 UI (`src/pages/VoiceInterview/`):** Microphone/STT capture, TTS playback, live countdown timers, adaptive turn transcript view, and post-interview evaluation scorecard.

---

## 2. Minimal Regression Testing Strategy (Phase 1 Target)

Because the repository currently has **zero automated tests**, Phase 1 will establish a lightweight, zero-dependency-bloat test suite before new AI orchestration packages are added:
1. **Backend Unit & API Integration Tests (Node built-in `node:test` + `supertest`):**
   - Auth middleware (`protect` with missing token, invalid token, deleted user).
   - Resource ownership (IDOR prevention on `GET /api/sessions/:id`, `POST /api/questions/add`, `pin`, `note`, `DELETE /api/sessions/:id`).
   - Validation boundaries (`register`, `login`, `createSession`, `generate-questions`, `upload-image` size/MIME rejection).
   - Mocked LLM responses for `aiController` JSON parsing & error handling.
2. **Frontend Smoke & Regression Checks (`vitest` + `@testing-library/react`, or Vite build + ESLint CI gate):**
   - `ProtectedRoute` redirect when unauthenticated.
   - `CreateSessionForm` validation & `InterviewPrep` error handling.
3. **CI Gate:** Every future phase must pass `node --test`, `npm run lint`, and `npm run build` before completion.

---

## 3. Recommended Phase Execution Order

| Phase | Scope & Deliverables | Key Technologies | Dependencies |
| :--- | :--- | :--- | :--- |
| **Phase 0 (Current)** | Codebase audit, baseline build/lint, security & reliability review, `ARCHITECTURE.md`, `docs/*` | Existing baseline only | Completed |
| **Phase 1: Hardening & Baseline Tests** | Fix IDOR ownership gaps, `protect` null-user guard, upload size/MIME limits, `Zod` API validation, rate limiting, `InterviewPrep` `setError` bug, Dashboard stats refresh, `<ProtectedRoute>`, Notes UI, ESLint cleanup, and Mode 1 regression tests | `zod`, `express-rate-limit`, `supertest` (`node:test`) | Phase 0 approved |
| **Phase 2: LLM Gateway, Redis & BullMQ Foundation** | Multi-provider LLM wrapper (Gemini + Groq) with timeouts/retries/Zod, `ioredis` connection + cache/rate-limit helpers, `BullMQ` queue/worker scaffolding + local Docker Redis compose | `ioredis`, `bullmq`, `@langchain/google-genai` / Groq SDK, Docker Compose | Phase 1 |
| **Phase 3: Mode 2 — Resume-Based Prep** | Untrusted PDF parsing & sanitization, `Resume` Mongoose model, `LangChain.js` structured extraction + personalized Q&A generation, optional background indexing via `BullMQ` (MongoDB Atlas Vector Search only if retrieval justifies it), Resume Prep UI | `langchain`, `pdf-parse` (verified CJS/ESM compat), `zod` | Phase 2 |
| **Phase 4: Mode 3 — Interactive AI Voice Interviews** | `LangGraph.js` stateful conversational state machine, adaptive follow-ups, per-question & session timers, STT/TTS pipeline, Redis ephemeral turn state, MongoDB transcript + async `BullMQ` evaluation scorecard, Voice Interview UI | `@langchain/langgraph`, STT/TTS provider, `ioredis`, `bullmq` | Phase 2 |
| **Phase 5: Containerization, Jenkins CI/CD & Deployment** | Multi-stage Dockerfiles (`backend`, `worker`, `frontend`), `docker-compose.yml`, `Jenkinsfile` (lint, test, build, Docker Hub push), Render/Vercel/Atlas production checklists within $0 budget | Docker, Docker Compose, Jenkins, Docker Hub, Render, Vercel | Phases 3 & 4 |

---

## 4. Phase Gate Checklist (Per `AGENTS.md`)

Before starting **any** phase above:
1. Re-verify package documentation and Node/Express 5/React 19 compatibility before installation.
2. Produce an **Implementation Plan artifact** listing exact files to create/modify and architectural trade-offs.
3. Obtain explicit user approval before writing implementation code.
4. Run automated tests, lint, build, and live browser verification (when Chrome DevTools is active) before creating the **Walkthrough artifact**.
