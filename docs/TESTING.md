# ASAP AI Interviewer — Testing & Quality Assurance Guide

## 1. Overview

ASAP AI Interviewer implements a comprehensive testing strategy covering application functionality, API reliability, AI workflows, asynchronous job processing, accessibility, security, performance, and container infrastructure.

The testing architecture is designed to:

- Detect defects before application releases.
- Prevent regressions in existing functionality.
- Validate all three interview preparation modes.
- Verify AI provider fallback and structured responses.
- Ensure reliable Redis caching and BullMQ job processing.
- Maintain consistent frontend behavior.
- Prevent unauthorized access and insecure input handling.
- Support automated quality gates through Jenkins.
- Minimize unnecessary external API usage during testing.

---

## 2. Testing Technology Stack

| Technology | Responsibility |
|---|---|
| Node.js Test Runner | Backend unit, integration, and regression testing |
| Supertest | Express REST API testing |
| MongoMemoryServer | Isolated MongoDB test instances |
| Vitest | Frontend unit and component testing |
| React Testing Library | User interaction and component behavior |
| JSDOM | Simulated browser environment |
| Playwright | Browser-based end-to-end testing |
| Axe | Automated accessibility testing |
| Vitest V8 Coverage | Frontend code coverage |
| Node.js Native Coverage | Backend code coverage |
| k6 | Performance and load testing |
| Node.js HTTP Benchmark | Local concurrency benchmarking |
| Redis | Cache and queue integration testing |
| BullMQ | Background job processing and recovery testing |
| Trivy | Filesystem and container security scanning |
| npm audit | Dependency vulnerability analysis |
| Jenkins | Automated CI testing and quality gates |
| Docker Compose | Isolated testing infrastructure |

---

## 3. Testing Architecture

```mermaid
flowchart TD
    A[Application Source Code] --> B[Automated Test Suites]

    B --> C[Backend Tests]
    B --> D[Frontend Tests]
    B --> E[Browser Tests]
    B --> F[Security Tests]
    B --> G[Infrastructure Tests]

    C --> C1[Unit Testing]
    C --> C2[HTTP Integration]
    C --> C3[Regression]
    C --> C4[Redis and BullMQ]

    D --> D1[Component Testing]
    D --> D2[State and Hooks]
    D --> D3[Voice Interview UI]

    E --> E1[Playwright E2E]
    E --> E2[Accessibility]
    E --> E3[Visual Snapshots]

    F --> F1[npm audit]
    F --> F2[Trivy]
    F --> F3[Secret Detection]

    G --> G1[Docker Health Checks]
    G --> G2[Worker Heartbeats]

    C1 --> H[Test Results and Reports]
    C2 --> H
    C3 --> H
    C4 --> H
    D1 --> H
    D2 --> H
    D3 --> H
    E1 --> H
    E2 --> H
    E3 --> H
    F1 --> H
    F2 --> H
    F3 --> H
    G1 --> H
    G2 --> H

    H --> I[Jenkins Quality Gates]
    I --> J{Mandatory Checks Passed?}

    J -->|Yes| K[Verified Build]
    J -->|No| L[Release Blocked]
```

---

## 4. Test Directory Structure

```text
ASAP-AI-INTERVIEWER/
├── backend/
│   └── tests/
│       ├── unit/
│       ├── integration/
│       │   ├── apiIntegration.test.js
│       │   └── redisAndWorkerRecovery.test.js
│       ├── regression/
│       │   └── regressionSuite.test.js
│       ├── live/
│       │   ├── liveAiSmoke.test.js
│       │   └── liveCloudinarySmoke.test.js
│       ├── helpers/
│       │   └── testFixtures.js
│       └── *.test.js
├── frontend/
│   └── interview-prep-ai/
│       └── src/
│           ├── components/__tests__/
│           ├── hooks/__tests__/
│           └── pages/
│               ├── __tests__/
│               └── MockInterview/__tests__/
├── e2e/
│   ├── helpers/
│   │   └── mockAppServer.mjs
│   ├── journeys.spec.mjs
│   ├── accessibility.spec.mjs
│   ├── visual.spec.mjs
│   ├── realStackSmoke.spec.mjs
│   └── visual.spec.mjs-snapshots/
├── perf/
│   ├── k6-smoke.js
│   └── run-local-bench.mjs
├── scripts/
│   ├── run-ci.mjs
│   ├── run-coverage.mjs
│   ├── run-playwright.mjs
│   ├── run-playwright-real.mjs
│   ├── security-audit.mjs
│   ├── trivy-policy-check.mjs
│   └── verify-docker-stack.mjs
├── docker-compose.test.yml
├── playwright.config.js
├── Jenkinsfile
└── package.json
```

---

## 5. Testing Prerequisites

Run all commands from the project root unless otherwise specified.

### Install Dependencies

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend/interview-prep-ai ci
```

### Install Playwright Chromium

```bash
npx playwright install chromium
```

For Linux environments that require additional browser dependencies:

```bash
npx playwright install --with-deps chromium
```

The dedicated Jenkins agent already includes Chromium and the required Linux dependencies.

### Infrastructure Requirements

- Node.js 24.
- npm.
- Docker Desktop for Redis and container tests.
- Chromium for browser tests.
- Internet connectivity for initial dependency and binary downloads.
- Valid API credentials only for explicitly enabled live-service tests.

MongoMemoryServer may download a MongoDB binary during its first execution.

---

## 6. Testing Safety and Isolation

### Database Isolation

Standard backend integration and regression suites use MongoMemoryServer.

Tests create temporary databases rather than modifying production MongoDB Atlas data.

Production database credentials must not be supplied to ordinary automated test infrastructure.

### Deterministic AI Testing

Standard AI tests use mocked Gemini and Groq responses.

Mocking allows tests to verify:

- Structured output validation.
- Provider routing.
- Retry behavior.
- Timeout handling.
- Model and provider fallback.
- Cache behavior.
- Error responses.
- Interview evaluation workflows.

These tests do not require live AI API calls.

Mocked responses do not establish the real-world accuracy or quality of every AI-generated answer.

### Redis Isolation

Redis integration tests use two dedicated test instances:

- Cache Redis.
- BullMQ queue Redis.

Test keys and queue names use isolated prefixes.

Automated tests must never execute `FLUSHALL` or `FLUSHDB` against application Redis instances.

### Cloudinary Isolation

Standard integration tests mock Cloudinary operations.

Live Cloudinary verification is explicitly opt-in and uploads a disposable test asset.

### Real-Stack Testing

The real-stack Playwright suite interacts with the running application and may create temporary records and perform real external service requests.

It must be executed against a development or otherwise approved test environment.

---

## 7. Available Test Commands

| Command | Purpose |
|---|---|
| `npm run test:unit` | Backend unit testing |
| `npm run test:integration` | Backend HTTP and Redis integration |
| `npm run test:regression` | Backend and frontend regression suites |
| `npm run test:frontend` | Complete frontend test suite |
| `npm run test:e2e` | Isolated Playwright end-to-end tests |
| `npm run test:e2e:real` | Real application stack smoke test |
| `npm run test:a11y` | Accessibility testing |
| `npm run test:visual` | Visual regression testing |
| `npm run test:coverage` | Backend and frontend coverage |
| `npm run test:security` | Dependency and secret verification |
| `npm run test:performance` | Local performance benchmarking |
| `npm run test:docker` | Docker infrastructure verification |
| `npm run test:live-ai` | Opt-in live AI and Cloudinary test entry point |
| `npm run test:ci` | Standard automated CI gate |
| `npm run test:ci:strict` | Strict CI gate with mandatory integration checks |

---

## 8. Backend Unit Testing

Execute:

```bash
npm run test:unit
```

Unit tests validate individual services and business logic independently.

### Coverage Areas

- Authentication and validation.
- JWT-related behavior.
- AI provider routing.
- AI retry and fallback.
- Zod schema validation.
- Resume processing logic.
- Question generation.
- Interview evaluation.
- Assessment scoring.
- Queue configuration.
- Redis cache services.
- LangChain and LangGraph workflows.
- Native MongoDB vector retrieval pipeline construction.
- Publishing security policy.
- Main branch publication guard.

Backend unit tests use the Node.js native test runner.

They are designed to detect defects without requiring production infrastructure.

### Run a Specific Test File

```bash
node --test backend/tests/unit/securityPolicyGate.test.js
```

This is useful when debugging a specific security gate or publication guard.

---

## 9. Backend Integration Testing

Execute:

```bash
npm run test:integration
```

Integration testing validates interactions between application components.

### HTTP Integration Coverage

- User registration.
- Authentication.
- Authorization.
- Protected endpoints.
- Resource ownership.
- Domain-based practice.
- Resume-based interview practice.
- Interactive mock interviews.
- Report generation.
- Analytics.
- Input validation.
- LangGraph checkpoint persistence and resumption.

The HTTP integration suite uses Express, Supertest, MongoMemoryServer, and deterministic service mocks.

### Redis Integration Coverage

- Cache misses.
- Cache hits.
- TTL expiration.
- Isolated key cleanup.
- BullMQ job creation.
- Worker recovery.
- Report completion.
- Duplicate job prevention.

### Start Isolated Redis Infrastructure

```powershell
docker compose -f docker-compose.test.yml up -d --wait
```

The test services expose:

| Service | Host Endpoint |
|---|---|
| Test Cache Redis | `127.0.0.1:6379` |
| Test Queue Redis | `127.0.0.1:6380` |

These ports must be available before starting the test containers.

### Verify Redis

```powershell
docker compose -f docker-compose.test.yml exec test-redis-cache redis-cli ping

docker compose -f docker-compose.test.yml exec test-redis-queue redis-cli ping
```

Expected output:

```text
PONG
```

Verify the queue eviction policy:

```powershell
docker compose -f docker-compose.test.yml exec test-redis-queue redis-cli CONFIG GET maxmemory-policy
```

Expected output:

```text
maxmemory-policy
noeviction
```

### Execute Strict Integration Tests

PowerShell:

```powershell
$env:REQUIRE_REDIS_INTEGRATION="true"

npm run test:integration

Remove-Item Env:REQUIRE_REDIS_INTEGRATION
```

Expected result:

```text
tests 3
pass 3
fail 0
skipped 0
```

The above count reflects the verified integration suite baseline and may increase as tests are added.

### Stop Temporary Test Infrastructure

```powershell
docker compose -f docker-compose.test.yml down
```

Do not stop or delete the main application stack accidentally.

---

## 10. Regression Testing

Execute:

```bash
npm run test:regression
```

Regression tests prevent previously resolved defects from reappearing.

### Important Regression Areas

| Defect | Regression Verification |
|---|---|
| NoSQL injection through authentication payloads | Reject malformed input |
| Empty request payload crashes | Return appropriate 4xx responses |
| MongoDB duplicate-key issues | Verify partial unique-index behavior |
| Genuine zero scores excluded from analytics | Preserve valid 0/100 assessments |
| Silent AI speech deadlocks | Recover from speech startup failures |
| Unsupported speech recognition | Provide text-mode fallback |
| Duplicate dashboard components | Maintain single navigation and analytics components |
| Report generation interruption | Verify report flow and separate worker-recovery integration |
| Invalid uploads | Reject malformed, oversized, or unsupported files |
| MongoDB driver migration | Preserve critical application workflows |
| Publishing guard failure | Reject invalid branch and revision metadata through unit tests |

Regression tests are maintained alongside the implementation to prevent recurrence of known defects.

---

## 11. Frontend Testing

Execute:

```bash
npm run test:frontend
```

Frontend tests use Vitest, React Testing Library, and JSDOM.

### Covered Areas

- Login and registration forms.
- Authentication state.
- Responsive navigation.
- Sidebar interactions.
- Domain-based preparation.
- Resume upload validation.
- Mock interview setup.
- Voice interview interface.
- Text-mode fallback.
- Assessment report rendering.
- Dashboard organization.
- Session filtering.
- Loading and error states.

### Frontend Regression Suite

```bash
npm --prefix frontend/interview-prep-ai run test:regression
```

### Frontend Linting

```bash
npm --prefix frontend/interview-prep-ai run lint
```

### Production Build Verification

```bash
npm --prefix frontend/interview-prep-ai run build
```

Frontend build success is required by the CI quality gate.

---

## 12. Playwright End-to-End Testing

Playwright automates realistic browser interactions using Chromium.

Execute:

```bash
npm run test:e2e
```

### Isolated Browser Test Environment

The test runner starts its own temporary backend and frontend servers.

| Component | Address |
|---|---|
| Test Backend | `http://127.0.0.1:8002` |
| Test Frontend | `http://127.0.0.1:4174` |

The normal application containers do not need to be running.

### User Journey Coverage

The browser test suites cover workflows involving:

1. Authentication and dashboard navigation.
2. Domain-based interview preparation.
3. Resume upload and resume-based practice.
4. Interactive mock interview setup and interaction.
5. Assessment reports and interview history.
6. Application navigation and error handling.

The suite uses deterministic backend behavior to reduce external dependency failures.

### Run Playwright in Headed Mode

```bash
node scripts/run-playwright.mjs e2e/journeys.spec.mjs --headed
```

Headed mode displays Chromium while the tests execute.

### Run Playwright Debugging

```bash
node scripts/run-playwright.mjs e2e/journeys.spec.mjs --debug
```

### View HTML Report

```bash
npx playwright show-report reports/playwright-html
```

The Playwright configuration retains screenshots, traces, and videos for relevant test failures.

---

## 13. Real-Stack End-to-End Testing

Unlike ordinary deterministic browser tests, real-stack testing verifies the running Docker application.

Start the application:

```powershell
docker compose up -d --wait
```

Confirm container status:

```powershell
docker compose ps
```

Execute:

```bash
npm run test:e2e:real
```

### Application Addresses

| Component | URL |
|---|---|
| Frontend | `http://localhost:3000` |
| Backend | `http://localhost:8000` |
| Backend Health | `http://localhost:8000/health` |

The test verifies selected workflows across the real application, including the backend, database, Redis infrastructure, and background workers.

The test uses a synthetic account and implements targeted cleanup.

Real-stack testing is separate from the standard Jenkins CI suite and may consume AI or other external service quotas.

---

## 14. Accessibility Testing

Execute:

```bash
npm run test:a11y
```

Accessibility testing uses Playwright and Axe.

### Verification Areas

- WCAG 2.1 AA rules.
- Text contrast.
- Accessible form labels.
- Semantic elements.
- Keyboard navigation.
- Focus visibility.
- Accessible names.
- Responsive layout behavior.
- Horizontal overflow.
- Navigation and interaction controls.

Automated testing helps identify accessibility violations.

A successful automated scan does not establish complete WCAG compliance. Manual keyboard testing and assistive technology evaluation remain important.

---

## 15. Visual Regression Testing

Execute:

```bash
npm run test:visual
```

Visual regression testing compares application screenshots against approved baseline images.

### Viewport Configurations

| Device | Resolution |
|---|---|
| Desktop | 1440 × 900 |
| Tablet | 768 × 1024 |
| Mobile | 390 × 844 |

Baseline images are stored in:

```text
e2e/visual.spec.mjs-snapshots/
```

The tests help detect:

- Unexpected layout changes.
- Broken responsive behavior.
- Component positioning issues.
- Unintended visual styling changes.
- Visible overflow.

### Update Visual Baselines

Run only when UI changes are intentional and reviewed:

```bash
node scripts/run-playwright.mjs e2e/visual.spec.mjs --update-snapshots
```

Then execute:

```bash
npm run test:visual
```

Inspect updated screenshots before committing.

Windows and Linux browser rendering may differ. Do not automatically overwrite approved Windows snapshots using Linux Jenkins builds.

---

## 16. Voice Interview Testing

The interactive AI interview supports voice interaction and a text-based alternative.

Automated tests validate:

- Interview state transitions.
- AI speaking state.
- Candidate listening state.
- Speech startup timeout handling.
- Unsupported browser behavior.
- Text-mode submission.
- Follow-up question flow.
- Interview completion.
- Assessment report handling.

### Manual Hardware Verification

Physical microphone and speaker functionality requires manual testing.

Recommended procedure:

1. Open the application in Google Chrome.
2. Sign in.
3. Upload or select a resume.
4. Create a mock interview.
5. Allow microphone permissions.
6. Confirm the AI question is audible.
7. Speak an answer.
8. Confirm speech transcription appears.
9. Verify the AI processes the response.
10. Verify a subsequent question or follow-up.
11. Complete the interview.
12. Confirm report generation.
13. Repeat using text mode.

Headless browser tests do not establish that audio is audible through physical speakers or that the user's microphone operates correctly.

---

## 17. Live AI Provider Testing

Standard automated tests do not use live Gemini or Groq requests.

Live smoke tests require valid provider credentials.

### PowerShell

Run from the project root:

```powershell
$env:RUN_LIVE_AI_TESTS="true"

node --test --env-file=backend/.env backend/tests/live/liveAiSmoke.test.js

Remove-Item Env:RUN_LIVE_AI_TESTS
```

The smoke tests verify Gemini and Groq independently.

### Live AI Verification

- API authentication.
- Configured model availability.
- Structured AI response generation.
- Zod schema validation.
- Expected question and answer fields.

A provider test may be skipped when its API key is unavailable.

Live tests can consume external API quotas and are excluded from normal Jenkins CI execution.

---

## 18. Live Cloudinary Testing

Execute only when verifying Cloudinary credentials or upload authorization.

```powershell
$env:RUN_LIVE_CLOUDINARY_TESTS="true"

node --test --env-file=backend/.env backend/tests/live/liveCloudinarySmoke.test.js

Remove-Item Env:RUN_LIVE_CLOUDINARY_TESTS
```

The test:

1. Creates a disposable 1×1 PNG.
2. Uploads the image to `asap_ai_smoke_tests`.
3. Verifies the secure image URL.
4. Deletes the disposable asset.

Existing profile images and user assets must remain untouched.

Successful Cloudinary authentication alone does not prove that an API key has permission to upload assets.

---

## 19. Code Coverage

Execute:

```bash
npm run test:coverage
```

### Backend Coverage

Uses the Node.js native test coverage functionality.

### Frontend Coverage

Uses the Vitest V8 coverage provider.

### Coverage Metrics

- Line coverage.
- Statement coverage.
- Branch coverage.
- Function coverage.

The combined summary is generated at:

```text
reports/coverage/coverage-summary.json
```

For complete Redis integration coverage, start the isolated test Redis services and require Redis integration before running coverage.

Coverage measures the proportion of code executed during tests. High coverage does not necessarily prove that all behavior is correct.

Coverage improvements should prioritize authentication, AI reliability, queue processing, data ownership, error recovery, and application-critical workflows.

---

## 20. Performance and Concurrency Testing

Execute:

```bash
npm run test:performance
```

The performance runner starts an isolated application environment.

It executes a Node.js HTTP concurrency benchmark and additionally runs the k6 smoke script when k6 is installed.

### Tested Endpoints

```text
GET /health
GET /api/sessions/stats
GET /api/reports/analytics
```

### Collected Metrics

- Total requests.
- Error count.
- Minimum response time.
- Average response time.
- Median response time.
- P95 latency.
- Maximum response time.
- Concurrency behavior.

### Performance Report

```text
reports/performance-report.json
```

The previously verified Node.js benchmark executed 180 requests using 10 concurrent requests per endpoint batch.

Local benchmark results do not establish production capacity, cloud latency, or live AI generation performance.

---

## 21. Security Testing

Execute:

```bash
npm run test:security
```

Build the frontend before performing production bundle scanning:

```bash
npm --prefix frontend/interview-prep-ai run build
```

### Security Verification Areas

- Tracked environment files.
- Production bundle secret detection.
- Dependency vulnerability analysis.
- Security exception configuration.
- Authentication input validation.
- Resource ownership.
- Upload validation.
- Publishing authorization.

### Dependency Vulnerability Audit

```bash
npm audit --omit=dev

npm --prefix backend audit --omit=dev

npm --prefix frontend/interview-prep-ai audit --omit=dev
```

### Enforced Security Policy

```bash
node scripts/security-audit.mjs --ci-policy
```

Jenkins additionally performs Trivy filesystem and container-image scans.

Security reports distinguish between fixable vulnerabilities, unfixed vulnerabilities, approved exceptions, and detected secrets.

Do not ignore unresolved security findings or automatically execute:

```bash
npm audit fix --force
```

Review breaking dependency upgrades separately.

---

## 22. Docker Infrastructure Testing

Execute:

```bash
npm run test:docker
```

This command performs Docker Compose configuration validation and available Docker stack inspections.

### Manual Container Verification

```powershell
docker compose ps
```

### Backend Health Verification

```powershell
curl.exe http://localhost:8000/health
```

### Frontend Health Verification

```powershell
curl.exe http://localhost:3000/healthz
```

### Redis Verification

```powershell
docker compose exec redis redis-cli ping

docker compose exec redis-queue redis-cli ping
```

### Worker Logs

```powershell
docker compose logs --tail 50 resume-worker

docker compose logs --tail 50 question-worker

docker compose logs --tail 50 report-worker
```

Jenkins additionally creates an isolated smoke-test stack and validates all three BullMQ worker heartbeat files.

Container health and heartbeat checks verify startup and basic liveness, while functional integration tests verify selected business operations.

A static Compose validation result alone does not establish that running containers are healthy.

---

## 23. Standard CI Testing

Execute:

```bash
npm run test:ci
```

The standard CI runner executes seven stages:

| Stage | Verification |
|---|---|
| 1 | Backend unit tests |
| 2 | Backend integration tests |
| 3 | Backend regression tests |
| 4 | Frontend tests |
| 5 | Frontend linting |
| 6 | Frontend production build |
| 7 | Security scanning |

Standard local CI permits optional Redis integration skips when isolated test Redis is unavailable.

Review the reported skip count rather than relying only on the final exit code.

---

## 24. Strict CI Testing

Strict CI is recommended before creating a release.

### PowerShell

```powershell
docker compose -f docker-compose.test.yml up -d --wait

$env:CI_ENFORCE_AUDIT_POLICY="true"

try {
    npm run test:ci:strict
} finally {
    Remove-Item Env:CI_ENFORCE_AUDIT_POLICY -ErrorAction SilentlyContinue
    docker compose -f docker-compose.test.yml down
}
```

Strict CI enforces:

- Successful mandatory test suites.
- Required Redis integration.
- Zero mandatory integration and regression skips.

With `CI_ENFORCE_AUDIT_POLICY=true`, it also applies the enforced dependency security policy used in Jenkins.

Expected summary:

```text
backend-unit           passed
backend-integration    passed
backend-regression     passed
frontend-tests         passed
frontend-lint          passed
frontend-build         passed
security-scan          passed
```

The complete Jenkins pipeline additionally executes browser testing, accessibility testing, coverage, Trivy scanning, container builds, and smoke tests.

---

## 25. Recommended Testing Workflows

### Quick Development Check

```bash
npm run test:unit
npm run test:frontend
```

### After Fixing a Bug

```bash
npm run test:regression
```

### After UI Changes

```bash
npm run test:frontend
npm run test:e2e
npm run test:a11y
npm run test:visual
```

### After Backend or Database Changes

```bash
npm run test:unit
npm run test:integration
npm run test:regression
```

Start isolated Redis before integration testing and require Redis integration when validating queue-related changes.

### Before a Release

1. Start isolated test Redis.
2. Execute strict CI with security policy enforcement.
3. Execute Playwright end-to-end tests.
4. Execute accessibility and visual regression tests.
5. Review coverage.
6. Execute appropriate live-service smoke tests.
7. Verify Docker application infrastructure.
8. Review the Jenkins security reports.
9. Complete manual critical workflow checks.
10. Obtain release authorization.

---

## 26. Test Reports and Artifacts

| Report | Location |
|---|---|
| CI Summary | `reports/ci-summary.json` |
| CI JUnit Results | `reports/ci-junit.xml` |
| Playwright JUnit Results | `reports/playwright-junit.xml` |
| Playwright HTML Report | `reports/playwright-html/` |
| Coverage Summary | `reports/coverage/coverage-summary.json` |
| Security Report | `reports/security-report.json` |
| Performance Report | `reports/performance-report.json` |
| Combined Jenkins Security Summary | `reports/security-combined-summary.json` |
| Browser Failure Artifacts | `test-results/` |

Repeated local test runs may overwrite report files.

Important release evidence should be retained through Jenkins build archives.

Generated reports, coverage output, temporary test data, and browser artifacts are excluded from Git.

Test source code and approved visual baselines are retained in version control.

---

## 27. Known Testing Limitations

The following limitations must remain visible in release documentation:

- Physical microphone and speaker behavior requires manual verification.
- Automated accessibility tests do not prove complete accessibility compliance.
- Mocked AI responses do not establish real-world answer quality.
- MongoMemoryServer does not provide live Atlas Vector Search behavior.
- Native `$vectorSearch` unit tests validate pipeline construction rather than live Atlas compatibility.
- Local benchmarks do not establish production workload capacity.
- Live AI and Cloudinary tests depend on external credentials and provider availability.
- Security scanning cannot guarantee the absence of every vulnerability.

The optional vector retrieval feature should remain disabled until its live Atlas integration has been verified.

---

## 28. Testing Best Practices

- Add tests whenever new functionality is implemented.
- Add regression tests for resolved defects.
- Keep automated tests deterministic.
- Prefer isolated infrastructure over shared production services.
- Never modify production data during standard testing.
- Avoid exposing test credentials or personal resume information.
- Review test failures instead of disabling assertions.
- Do not treat skipped mandatory tests as passed.
- Review security reports before publication.
- Preserve meaningful automated test files in Git.
- Maintain test documentation as the application evolves.

---

## 29. Related Documentation

- [Project README](../README.md)
- [Setup Guide](../SETUP.md)
- [CI/CD Documentation](CICD.md)
- [Test Plan](TEST_PLAN.md)
- [Test Cases](TEST_CASES.md)
- [Test Report](TEST_REPORT.md)
- [Docker Deployment Guide](DOCKER_DEPLOYMENT.md)
- [Jenkins Infrastructure](../jenkins/README.md)

---

Maintained by [Aryan Kumar](https://github.com/aryansingh0059).