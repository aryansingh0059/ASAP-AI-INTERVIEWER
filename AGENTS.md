# AGENTS.md — ASAP AI Interviewer Project Instructions

This file defines the permanent architectural, security, engineering, and workflow rules for **ASAP AI Interviewer** (`aryansingh0059/ASAP-AI-INTERVIEWER`). Every contributor and AI agent working in this repository must follow these instructions across all phases.

---

## 1. Existing Technology Stack & Repository Baseline

- **Frontend:** React 19 + Vite 6 + Tailwind CSS 4 + React Router 7 + Axios (`frontend/interview-prep-ai/`)
  - Routes: `/`, `/dashboard`, `/interview-prep/:sessionId`, `/contact`
  - Client utilities: `src/utils/apiPaths.js`, `src/utils/axiosInstance.js`, `src/utils/uploadImage.js`, `src/context/userContext.jsx`
- **Backend:** Node.js + Express 5 (CommonJS) (`backend/server.js`)
  - Routes: `/api/auth/*`, `/api/sessions/*`, `/api/questions/*`, `/api/ai/generate-questions`, `/api/ai/generate-explanation`
  - Models: `User`, `Session`, `Question` (`backend/models/`)
  - AI utility: `@google/generative-ai` round-robin rotation client (`backend/utils/geminiClient.js`)
- **Database:** MongoDB Atlas via Mongoose 8 (`backend/config/db.js`)
- **Authentication:** Email/password with `bcryptjs` and stateless JWT (`jsonwebtoken`, 7-day expiry) via `protect` middleware (`backend/middlewares/authMiddleware.js`)
- **Media Storage:** Cloudinary + Multer memory storage (`backend/config/cloudinary.js`, `backend/middlewares/uploadMiddleware.js`)
- **Contact Form:** EmailJS (`@emailjs/browser` in `frontend/interview-prep-ai/src/pages/ContactUs.jsx`)

---

## 2. Project Objective (Three Independent Modes)

Extend **ASAP AI Interviewer** into a complete personalized GenAI interview preparation platform supporting three independent, cohesive modes:

1. **Mode 1 — Domain & Technology-Stack Preparation (Existing):**
   - Generate role, experience, and topic-focused interview Q&A sessions, concept explanations, notes, pinned questions, and session analytics.
2. **Mode 2 — Resume-Based Personalized Preparation (LangChain.js):**
   - Parse and validate uploaded resumes (PDF), extract structured candidate context with Zod, and generate personalized interview questions/sessions grounded in the user's actual experience, projects, and target role.
3. **Mode 3 — Interactive AI Voice Interviews (LangGraph.js):**
   - Stateful, adaptive conversational interview flows with speech-to-text (STT) and text-to-speech (TTS), adaptive follow-up questions, per-question/session timers, and structured performance evaluation.

---

## 3. Planned Technology Integrations

- **AI Orchestration & Structured Outputs:** `LangChain.js`, `LangGraph.js`, `Zod`
- **LLM Providers:** Google Gemini, Groq
- **Caching & Async Jobs:** `Redis`, `ioredis`, `BullMQ`
- **Document Processing & Retrieval:** PDF parsing, MongoDB Atlas Vector Search (only when justified by retrieval requirements)
- **Voice Pipeline:** Speech-to-text (STT) and Text-to-speech (TTS)
- **Containers & CI/CD:** Docker, Docker Compose, Jenkins CI/CD, Docker Hub

---

## 4. Deployment Decisions & Hard Infrastructure Constraints

- **Target Infrastructure Budget:** **Zero (\$0).**
- **Target Topology:**
  - **Frontend:** Vercel
  - **Backend:** Render
  - **Database:** MongoDB Atlas
  - **Redis:** Local Docker during development; compatible free hosted Redis when required
  - **Jenkins:** Local Docker
  - **Docker Images:** Docker Hub
  - **BullMQ Workers:** Local Docker initially; production hosting must be evaluated separately against zero-budget constraints
- **Explicit Prohibitions:**
  - **DO NOT** introduce AWS services.
  - **DO NOT** introduce RabbitMQ or Kafka.
  - **DO NOT** introduce Kubernetes.
  - **DO NOT** introduce paid infrastructure or paid-only SaaS dependencies.
  - **DO NOT** introduce a separate Python backend (keep the backend unified in Node.js/Express).

---

## 5. Permanent Engineering Rules

1. **Preserve existing functionality:** Keep all existing Mode 1 features, UI flows, and data models working without regressions.
2. **Analyze before building:** Thoroughly inspect existing files, helpers, controllers, routes, and schemas before introducing new services.
3. **Avoid duplication:** Do not create duplicate controllers, services, schemas, or utilities; extend or refactor existing modules cleanly where appropriate.
4. **Maintain API backward compatibility:** Do not break existing REST endpoint paths, payloads, or response shapes consumed by the frontend.
5. **Follow the existing design system:** Match the established monochrome/clean card aesthetic, Tailwind v4 tokens, typography, and responsive UI patterns.
6. **Keep credentials server-side:** Never expose LLM keys, database URIs, Redis credentials, Cloudinary secrets, or signing secrets in frontend code or client bundles.
7. **Never leak secrets:** Never print or expose actual `.env` values in reports, terminal output, logs, artifacts, or documentation.
8. **Maintain license & attribution:** Preserve the original MIT license (`LICENSE`) and required copyright/upstream attribution notices (`Soham Ghosh` and `Aryan Singh`).
9. **Modular, maintainable, testable architecture:** Separate routes, controllers, services/orchestrators, validation schemas, queues, and data models with clear boundaries.
10. **Treat uploaded documents as untrusted content:** Validate MIME types, file sizes, and PDF structure; sanitize extracted text; guard prompts against prompt-injection from resume content.
11. **Enforce authentication, authorization, and ownership:** Protect private routes with `protect` and verify `session.user` / resource ownership on every read, write, update, and delete operation.
12. **Bounded retries, timeouts, and structured validation:** Apply strict timeouts, bounded retry policies, and Zod schema validation at API, parser, and LLM output boundaries.
13. **MongoDB as permanent source of truth:** Persist durable user, resume, session, question, transcript, and evaluation records in MongoDB.
14. **Redis for temporary data and caching:** Use Redis strictly for ephemeral state, rate limiting/locks, short-lived caching, and BullMQ backing — never as the sole durable store.
15. **BullMQ only for long-running background jobs:** Use BullMQ for asynchronous/heavy operations (e.g., background PDF indexing, post-interview evaluation reports), never in the critical path of latency-sensitive conversational interview turns.
16. **Verify before claiming completion:** Never state a feature, fix, test, or build is working unless directly observed after the final edit.
17. **No unauthorized external actions:** Do not commit, push, deploy, or purchase/modify external services without explicit user approval.
18. **Protect unrelated work:** Do not delete or overwrite unrelated existing files or uncommitted user work.
19. **Verify official docs & compatibility first:** Check official documentation, Node/ESM/CJS compatibility, and peer dependencies before installing any new packages.
20. **Stop after completing the requested phase:** Complete only the active phase and wait for explicit approval before starting the next phase.

---

## 6. Mandatory Phase Execution Workflow

For **every** implementation phase, follow this exact sequence:

1. **Analyze the relevant codebase:** Inspect existing routes, controllers, models, middleware, and UI components touched by the phase.
2. **Generate an Implementation Plan artifact:** Document scope, architecture, data flow, and verification strategy in an artifact for review.
3. **Identify files to create and modify:** List exact file paths and responsibilities.
4. **Explain architectural decisions:** Justify technology choices, schema updates, sync vs. async boundaries, and trade-offs.
5. **Wait for plan approval:** Pause and obtain explicit user approval before writing production/implementation code.
6. **Implement approved changes:** Apply modular, well-documented changes adhering to all 20 engineering rules.
7. **Run automated tests and build checks:** Execute unit/integration tests (as added), backend syntax/startup checks, ESLint, and Vite production builds.
8. **Verify frontend functionality through the browser when applicable:** Test UI flows, network requests, error states, and responsive behavior in a live browser.
9. **Generate a Walkthrough artifact:** Summarize what was implemented, exact test/build/browser verification results, and changed files.
10. **Report limitations, failures, and remaining manual configuration:** Clearly document any unverified external services, environment variables to provision, or known edge cases.
11. **Suggest accurate conventional commit messages:** Propose atomic Conventional Commits (`feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `build`, `ci`, `security`) and wait for approval before committing or pushing.
