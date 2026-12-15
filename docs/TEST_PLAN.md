# ASAP AI Interviewer — Master Test Plan (Phase 8B)

## 1. Scope & Objectives

Verify end-to-end correctness, reliability, security, accessibility, visual consistency, performance baselines, and CI readiness across **ASAP AI Interviewer** prior to Jenkins CI/CD automation (Phase 9), while preserving 100% of Mode 1, Mode 2, Mode 3, Assessment Reports, Analytics, and Warm Monochromatic Soft UI functionality.

---

## 2. Test Architecture & Pyramid

1. **Unit Layer (`backend/tests/unit/`, `backend/tests/*.test.js`, `frontend/src/**/__tests__/`)**
   - Deterministic, zero external network dependencies.
   - Covers JWT auth middleware, Zod request/AI schemas, provider fallback router, retry backoff/timeout handling, PDF validation/sanitization, deduplication, Redis key construction, LangGraph state/routing, weighted scoring math, BullMQ queue config/workers, React forms, hooks, state machines, charts, and accessibility primitives.
2. **Integration Layer (`backend/tests/integration/`)**
   - Supertest against Express `server.js` backed by isolated `MongoMemoryServer` and deterministic LangChain mocks.
   - Live Redis & BullMQ `reportWorker` recovery checks run against `127.0.0.1:6379` / `127.0.0.1:6380` when local Docker Redis is active (cleanly skipped with explicit reason when offline).
3. **Regression Layer (`backend/tests/regression/`, `frontend` `test:regression`)**
   - Permanent guards against resolved defects: NoSQL auth bypass (`$gt`), unvalidated missing-field `500` crashes, MongoDB sparse compound `idempotencyKey: null` `E11000` errors, genuine `0/100` score omission in analytics, duplicated dashboard analytics sections, and silent `SpeechSynthesis` stuck-state deadlocks.
4. **Browser E2E, Accessibility & Visual Layer (`e2e/`)**
   - Playwright Chromium running against isolated `e2e/helpers/mockAppServer.mjs` (`127.0.0.1:8002`) + Vite dev server (`127.0.0.1:4174`).
   - Full Journeys A–F, `@axe-core/playwright` WCAG 2.1 AA audits across desktop/mobile viewports, keyboard navigation, and screenshot baseline comparisons across `1440x900`, `768x1024`, and `390x844`.
5. **Security, Performance, Coverage & CI Gate (`scripts/`, `perf/`)**
   - Production bundle secret scanning, `.env` tracking audit, latency/concurrency smoke benchmarking (`perf/k6-smoke.js` + `perf/run-local-bench.mjs`), Docker Compose config validation, and JUnit XML CI aggregation (`scripts/run-ci.mjs`).

---

## 3. Exit Criteria

- `npm run test:ci` exits `0` cleanly (all 7 deterministic stages pass).
- Backend critical modules achieve `>= 80%` line coverage without relaxed assertions or skipped failures inside unit/HTTP/frontend/E2E gates.
- Zero serious/critical WCAG 2.1 AA violations on public and authenticated workspace routes.
- Zero leaked secrets in production `dist/` bundles or Git index.
- All discovered high/critical defects fixed and covered by fail-first regression tests; unexecuted external dependencies (stopped Docker daemon, absent `k6` CLI, offline npm audit registry, offline local Redis) documented transparently.
