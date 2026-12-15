# ASAP AI Interviewer — Testing Guide

This guide documents all automated and manual verification commands introduced in Phase 8B so contributors and CI runners (Jenkins, local machines) can validate the application deterministically without touching production MongoDB Atlas or Redis instances.

---

## 1. Safety & Isolation Rules

- **Database isolation:** Integration, regression, and browser E2E suites use `mongodb-memory-server` bound to `127.0.0.1` (`MONGO_URI` injected per test process). Production MongoDB Atlas is never contacted.
- **Deterministic offline AI:** Automated tests patch `@langchain/google-genai` (`ChatGoogleGenerativeAI.prototype.invoke`) and `@langchain/groq` (`ChatGroq.prototype.invoke`) via `backend/tests/helpers/testFixtures.js` (`installDeterministicAiMocks`), avoiding external AI spend and nondeterminism.
- **Redis & BullMQ isolation:** Unit tests inject mocked Redis/BullMQ dependencies. Live Redis integration tests (`backend/tests/integration/redisAndWorkerRecovery.test.js`) connect to dedicated test Redis containers (`127.0.0.1:6379` / `127.0.0.1:6380` started via `docker compose -f docker-compose.test.yml up -d --wait`), operate strictly under `test:phase8b:*` / `test-interview-report-*` prefixes, and never touch the internal Docker Redis services or production queues. Plain `npm run test:integration` skips cleanly when test Redis is down; strict CI mode (`npm run test:ci:strict`, setting `REQUIRE_REDIS_INTEGRATION=true`) **fails** if any mandatory integration test skips.
- **Opt-in live AI & real-stack smoke tests:** `backend/tests/live/liveAiSmoke.test.js` runs only when `RUN_LIVE_AI_TESTS=true`. `backend/tests/live/liveCloudinarySmoke.test.js` runs only when `RUN_LIVE_CLOUDINARY_TESTS=true`. `e2e/realStackSmoke.spec.mjs` (`npm run test:e2e:real`) tests the live 7-container Docker stack (`http://localhost:3000` -> `http://localhost:8000`) using an isolated synthetic account and cleans up only its own synthetic records. Excluded from `npm run test:ci` / `npm run test:ci:strict`.

---

## 2. Root Commands (`package.json`)

Run from `d:\Ai-Interviewer`:

| Command | Purpose | Infrastructure Required |
|---|---|---|
| `npm run test:unit` | Backend unit, LangChain/LangGraph, Rubric, Validation, Worker/Queue unit suites (`72` tests) | None |
| `npm run test:integration` | Full Express + Supertest + `MongoMemoryServer` HTTP integration + live Redis/Worker checks (when Redis up) | None (`Redis` optional) |
| `npm run test:regression` | Backend + Frontend regression suites (`Assessment` 0/100 handling, NoSQLi/validation/sparse-index fixes, voice silent-speech recovery, UI duplication) | None |
| `npm run test:frontend` | Vitest + React Testing Library + JSDOM `axe-core` suites (`6` files, `28` tests) | None |
| `npm run test:e2e` | Playwright Chromium E2E Journeys A–F against isolated `127.0.0.1:8002` API + `127.0.0.1:4174` Vite dev server | Chromium installed |
| `npm run test:e2e:real` | Opt-in real-stack Playwright smoke (Journeys 1–6) against live Docker `http://localhost:3000` -> `http://localhost:8000` stack | Running 7-container stack |
| `npm run test:a11y` | Playwright `@axe-core/playwright` WCAG 2.1 AA audits + keyboard focus + horizontal overflow checks across `9` routes | Chromium installed |
| `npm run test:visual` | Playwright visual snapshot comparisons (`1440x900`, `768x1024`, `390x844`) | Chromium installed |
| `npm run test:coverage` | Combined backend `node --experimental-test-coverage` + frontend Vitest V8 coverage summary (`reports/coverage/coverage-summary.json`) | None |
| `npm run test:security` | Production bundle secret scan (`dist/`), `.env` tracking check, ignore rule checks, HTTPS `npm audit` | Built `dist/` |
| `npm run test:performance` | Executes `perf/k6-smoke.js` if `k6` CLI is installed, else deterministic 10-concurrency Node HTTP benchmark | None |
| `npm run test:docker` | Static `docker compose config -q` + daemon/container inspection | Docker CLI (daemon optional) |
| `npm run test:live-ai` | Opt-in live Gemini/Groq structured-output smoke tests (`RUN_LIVE_AI_TESTS=true`) | Valid API key(s) |
| `npm run test:ci` | Deterministic 7-stage CI gate (`reports/ci-junit.xml`, `reports/ci-summary.json`); permits optional local Redis skips | None |
| `npm run test:ci:strict` | Strict Jenkins-ready CI gate (`REQUIRE_REDIS_INTEGRATION=true`); fails non-zero if any required integration/regression test skips | Test Redis via `docker-compose.test.yml` |

### Isolated Test Redis Commands (Local & Jenkins Phase 9)

```bash
docker compose -f docker-compose.test.yml up -d --wait
npm run test:ci:strict
docker compose -f docker-compose.test.yml down
```

### Atlas Partial-Index Inspection & Approval-Gated Migration

```bash
node scripts/inspect-mongo-indexes.mjs
node scripts/migrate-atlas-partial-indexes.mjs          # dry-run only
node scripts/migrate-atlas-partial-indexes.mjs --apply  # ONLY with explicit user approval
```

---

## 3. Refreshing Visual Baselines Intentionally

When intentional UI changes are approved:

```bash
node scripts/run-playwright.mjs e2e/visual.spec.mjs --update-snapshots
npm run test:visual
```

Always inspect generated screenshots inside `e2e/visual.spec.mjs-snapshots/` before committing updated baselines.

---

## 4. Environment Troubleshooting

- **Windows Node `npm.cmd` `EINVAL`:** Orchestrator scripts pass `{ shell: process.platform === "win32" }` explicitly for `npm.cmd` compatibility on Node 24+.
- **`MongoMemoryServer` offline binary resolution:** `backend/tests/helpers/testFixtures.js` (`startIsolatedMongo`) and `e2e/helpers/mockAppServer.mjs` reuse the cached `backend/node_modules/.cache/mongodb-memory-server/mongod*.exe` binary cleanly even when `CI=true` or offline.
- **Registry audit on Windows:** Run `npm audit --omit=dev --registry=https://registry.npmjs.org` (HTTPS registry required; HTTP fails with 426).
