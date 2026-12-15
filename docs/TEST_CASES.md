# ASAP AI Interviewer — Test Case Matrix

## 1. Backend Unit & AI Reliability (`backend/tests/`, `72` cases)

| Suite File | Cases Covered | Key Validations |
|---|---|---|
| `tests/aiService.test.js` | `12` | Gemini/Groq round-robin & fallback, rate-limit backoff, 401 non-retry fast fallback, deadline timeouts, malformed/Zod-invalid output rejection, Mode 1 HTTP 400/429/504 mapping |
| `tests/authUploadProfile.test.js` | `2` | Local disk fallback on Cloudinary 403 upload failure, invalid file cleanup, `PATCH /api/auth/profile` JWT + URL validation |
| `tests/unit/authAndValidation.test.js` | `3` | `protect` middleware (missing/expired/tampered JWT, deleted user), Zod schemas, weighted scoring & rubric edge cases |
| `tests/unit/workersAndQueues.test.js` | `5` | Queue retry/concurrency config, `QuestionGenerationWorker` & `ReportWorker` final-attempt error handling, private `resumeStorage`, `interviewCheckpointer` DB guard |
| `tests/unit/aiReliabilityExtended.test.js` | `2` | Empty/type-mismatched/missing/oversized AI payloads, prompt-injection sanitization & fabricated resume claim stripping |
| `tests/unit/resumePipeline.test.js` | `5` | Synthetic PDF extraction, size/MIME/magic-byte rejection, scanned/encrypted PDF handling, PII redaction, Zod rejection before Mongo persistence |
| `tests/unit/resumeQuestions.test.js` | `3` | Config schema bounds, duplicate detection, resume + JD grounding, cross-user cache prohibition |
| `tests/unit/resumeQueueWorkers.test.js` | `6` | Producer/worker separation, `noeviction` check, async `202` lifecycle, idempotency, `UnrecoverableError`, missing-job reconciliation, Redis downtime |
| `tests/unit/resumeOwnershipRoutes.test.js` | `5` | Cross-user 403 isolation (`GET`/`PATCH`/`DELETE`), unauthenticated 401 checks, Multer 415 MIME block, `resumeSessionController` 201/202/retry, Mode 1 ownership |
| `tests/unit/resumeVectorRetrieval.test.js` | `3` | Default disabled vector indexing, chunk/embed/user preFilter + cleanup, direct-context fallback |
| `tests/unit/mockInterviewGraph.test.js` | `5` | LangGraph pause for real input, `maxFollowUpsPerTopic` enforcement, Mongo checkpoint persistence, server deadline expiry, concurrency `409` & spoiler hiding |
| `tests/unit/assessmentScoring.test.js` | `6` | Rubric weights `= 1.0`, deterministic Technical weights, skipped-question penalty arithmetic, score `[0,100]` validation, 0-answer deterministic report |
| `tests/unit/reportQueueAnalytics.test.js` | `4` | Report ownership/dedup, BullMQ minimal payload, rubric-grouped `getDashboardAnalytics`, `endInterview` trigger |
| `tests/unit/redisCache.test.js` | `7` | Cache hit/miss/TTL/invalidation, deterministic key normalization, invalid JSON purge, fail-open AI continuity, stampede coalescing |
| `tests/unit/rateLimiter.test.js` | `4` | IP & user-keyed HTTP 429 + `Retry-After`, fail-closed/fail-open/memory fallback when Redis offline |

## 2. Backend HTTP Integration & Regression (`5` automated cases)

- `tests/integration/apiIntegration.test.js` (`1` comprehensive end-to-end workflow test): `/health`, Register, Login, NoSQLi `$gt` 400 block, Mode 1 CRUD + Q&A + pin + note + cross-user 403, Mode 2 PDF upload + validation 415/400 + session creation, Mode 3 stateful create + answer + skip + end + completed Assessment Report + segmented Analytics + History + delete ownership cleanup.
- `tests/integration/redisAndWorkerRecovery.test.js` (`2` live infra tests): Redis live cache hit/miss/TTL + offline `reportWorker` recovery scenario (skipped safely when local Docker Redis `6379`/`6380` is not running).
- `tests/regression/regressionSuite.test.js` (`2` tests): Genuine `0/100` analytics preservation + failed report exclusion; empty/malformed payload `400` validation + multiple session & mock interview creation without `idempotencyKey`.

## 3. Frontend Unit, Voice, Component & A11y (`6` files, `28` cases)

- `src/hooks/__tests__/voiceAndSpeechRegression.test.jsx` (`3` tests): Silent `SpeechSynthesis` watchdog recovery from `AI_SPEAKING`, TTS rate `[0.75, 1.5]` clamping / `canceled` / `replay`, microphone `PERMISSION_DENIED` & unmount track cleanup.
- `src/components/__tests__/navigationAndPrimitives.test.jsx` (`5` tests): `AppShell` collapse/mobile drawer, `ConfirmDialog` `Escape` & lock, `ScoreTrendChart`/`TopicBarChart`, `AccountPage` MIME/upload, `axe-core` dialog validation.
- `src/pages/__tests__/authAndForms.test.jsx` (`7` tests): `Login`, `SignUp`, `LandingPage` sound-only `<video>` toggle, `DomainPractice`, `MockInterviewSetup`, `ResumeManagement` PDF client validation/202 queue, `axe-core` form check.
- `src/pages/__tests__/phase7bUi.test.jsx` (`4` tests): Overview zero-duplication & single API fetch audit, `PracticeSessions` filtering/retry, `InterviewHistory` Preliminary vs Final score & `0/100`, `QuestionCard` accessible controls.
- `src/pages/MockInterview/__tests__/voiceInterview.test.jsx` (`5` tests): Unsupported browser text fallback, interim vs finalized transcript separation, rapid double-click lock, echo-guard against mic/TTS conflict, terminal unmount cleanup.
- `src/pages/MockInterview/__tests__/assessmentReport.test.jsx` (`4` tests): Queued/processing polling recovery, retry button, completed report review/transcript tab, `PerformanceAnalytics` rubric-version switcher.

## 4. Playwright Browser E2E, Accessibility & Visual (`e2e/`)

- `e2e/journeys.spec.mjs` (`3` specs covering Journeys A–F): Landing video sound toggle -> Signup -> Account avatar upload -> Logout/Login -> Mode 1 Domain Practice -> `/interviews` & `/analytics` -> Mode 2 Resume PDF upload & config -> Mode 3 Text/Voice room, reload persistence, answer, skip, early end, assessment report -> Mobile `390x844` layout & drawer.
- `e2e/accessibility.spec.mjs` (`2` specs): `@axe-core/playwright` WCAG 2.1 AA serious/critical checks + horizontal overflow (`0` allowed) across `/`, `/contact`, `/dashboard`, `/domain-practice`, `/resumes`, `/mock-interview/new`, `/analytics`, `/interviews`, `/account` + keyboard `Tab` focus verification.
- `e2e/visual.spec.mjs` (`2` specs, `5` baselines): Landing Desktop (`1440x900`), Landing Mobile (`390x844`), Dashboard Desktop (`1440x900`), Dashboard Tablet (`768x1024`), Mock Interview Setup Desktop (`1440x900`).
