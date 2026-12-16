# ASAP AI Interviewer — Test Case Matrix

## 1. Document Information

| Field | Details |
|---|---|
| Project | ASAP AI Interviewer |
| Document | Software Test Case Matrix |
| Document Version | 2.0 |
| Testing Approach | Manual and Automated |
| Testing Frameworks | Node.js Test Runner, Vitest, Supertest, Playwright |
| CI/CD Platform | Jenkins |
| Maintainer | Aryan Kumar |

---

## 2. Purpose

This document defines functional, integration, regression, security, accessibility, performance, and infrastructure test scenarios for ASAP AI Interviewer.

The test cases verify expected application behavior, negative responses, service recovery, data isolation, and controlled software releases.

Each test case contains:

- Unique test case identifier.
- Test scenario.
- Expected result.
- Execution method.
- Priority.

A matrix row represents a verification scenario rather than necessarily one executable test function. An automated test may cover several scenarios.

Actual execution outcomes are maintained separately in [TEST_REPORT.md](TEST_REPORT.md).

---

## 3. Test Case Classification

### Execution Methods

| Method | Description |
|---|---|
| Unit | Isolated function or service test |
| Integration | Verification across interacting application components |
| Regression | Verification of a previously resolved defect |
| Component | Frontend component or hook test |
| E2E | Browser-based end-to-end test |
| Manual | Human verification |
| Smoke | Basic application or infrastructure functionality |
| Live | Verification against an authorized external service |
| Security | Security-focused test or vulnerability scan |
| Performance | Response-time and concurrency evaluation |

### Priority Levels

| Priority | Description |
|---|---|
| P0 | Critical security or system integrity |
| P1 | Essential application functionality |
| P2 | Important usability or secondary functionality |
| P3 | Optional or future verification |

---

## 4. Authentication and Authorization

### Preconditions

- Isolated test database available.
- Valid synthetic user account for authenticated scenarios.
- Application authentication services initialized.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| AUTH-001 | Register with valid user details | Account is created; HTTP 201 and JWT returned | Integration | P1 |
| AUTH-002 | Register with empty payload | HTTP 400 validation response | Regression | P1 |
| AUTH-003 | Register with an existing email | Duplicate registration rejected with HTTP 400 | Integration | P1 |
| AUTH-004 | Login with valid credentials | HTTP 200 and valid JWT returned | Integration | P1 |
| AUTH-005 | Submit incorrect credentials | Authentication rejected without creating a session | Manual/Component | P1 |
| AUTH-006 | Access protected resource without token | HTTP 401 | Unit/Integration | P0 |
| AUTH-007 | Submit expired JWT | Access denied | Unit | P0 |
| AUTH-008 | Submit tampered JWT | Access denied | Unit | P0 |
| AUTH-009 | Submit token associated with deleted user | Access denied | Unit | P0 |
| AUTH-010 | Submit NoSQL operator object in login payload | Request rejected; no authentication bypass | Integration | P0 |
| AUTH-011 | Access another user's session | HTTP 403 for tested ownership route | Integration | P0 |
| AUTH-012 | Update profile with valid authenticated request | Profile information updated | Integration | P1 |
| AUTH-013 | Update profile with invalid image URL | HTTP 400 validation response | Integration | P1 |
| AUTH-014 | Logout through navigation | Authentication state cleared and protected workspace exited | Component | P1 |

---

## 5. Profile Image Upload

### Preconditions

- Upload middleware initialized.
- Cloudinary mocked for deterministic testing.
- Valid Cloudinary credentials available only for live verification.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| IMG-001 | Upload valid profile image | Secure image URL returned | Integration | P1 |
| IMG-002 | Upload unsupported image MIME type | HTTP 400 | Regression | P1 |
| IMG-003 | Upload oversized profile image | HTTP 400 | Regression | P1 |
| IMG-004 | Upload malformed multipart request | HTTP 400 instead of server crash | Regression | P1 |
| IMG-005 | Upload file with spoofed image contents | Invalid file rejected | Regression | P0 |
| IMG-006 | Simulate Cloudinary upload failure | Configured local fallback or appropriate error behavior | Unit | P1 |
| IMG-007 | Upload disposable image to live Cloudinary | Successful upload and secure URL returned; disposable asset deleted | Live | P1 |

---

## 6. Mode 1 — Domain-Based Interview Practice

### Preconditions

- User authenticated.
- AI provider mocked or explicitly configured for live testing.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| DOM-001 | Select target role, experience, and focus topics | Valid practice configuration accepted | Component/E2E | P1 |
| DOM-002 | Submit incomplete practice configuration | Validation message displayed | Component | P1 |
| DOM-003 | Generate interview questions | Structured question-and-answer collection returned | Unit/Integration | P1 |
| DOM-004 | Request detailed concept explanation | Explanation content returned and displayed | Integration | P1 |
| DOM-005 | Create practice session | Session created with associated questions | Integration | P1 |
| DOM-006 | Pin an interview question | Question pin status updated | Integration | P2 |
| DOM-007 | Add personal notes | Question notes saved | Integration | P2 |
| DOM-008 | Append additional generated questions | New questions added to the existing session | Manual | P2 |
| DOM-009 | Retrieve session statistics | Correct session and pinned-question counts returned | Integration | P1 |
| DOM-010 | Create multiple sessions without optional idempotency key | Session creation succeeds without unintended duplicate-key errors | Regression | P1 |
| DOM-011 | Attempt to access another user's practice session | HTTP 403 | Integration | P0 |

---

## 7. Mode 2 — Resume-Based Interview Practice

### Preconditions

- Authenticated user.
- Synthetic PDF resume.
- Resume processing service initialized.
- Queue infrastructure available for asynchronous processing scenarios.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| RES-001 | Upload valid PDF resume | Resume accepted for supported processing flow | Unit/Integration | P1 |
| RES-002 | Upload unsupported file type | HTTP 415 or appropriate client-side rejection | Unit/Integration | P1 |
| RES-003 | Upload oversized PDF | HTTP 413 with file-size error | Regression | P1 |
| RES-004 | Upload malformed multipart request | HTTP 400 | Regression | P1 |
| RES-005 | Upload file with spoofed PDF signature | HTTP 415 with invalid-signature response | Regression | P0 |
| RES-006 | Process readable resume PDF | Resume text extracted successfully | Unit | P1 |
| RES-007 | Process unreadable or scanned PDF | Controlled processing failure or supported handling | Unit | P1 |
| RES-008 | Process encrypted PDF | Controlled extraction or validation error | Unit | P1 |
| RES-009 | Sanitize extracted resume information | Configured sensitive-information redaction applied | Unit | P0 |
| RES-010 | Submit resume processing job | Asynchronous job accepted when queue processing is enabled | Unit/E2E | P1 |
| RES-011 | Configure resume-based interview difficulty | Supported configuration accepted | Unit/E2E | P1 |
| RES-012 | Generate resume-grounded questions | Questions generated using resume context | Unit/Integration | P1 |
| RES-013 | Provide resume and job description context | Generation receives appropriately grounded context | Unit | P1 |
| RES-014 | Generate duplicate questions | Duplicate-detection behavior applied | Unit | P2 |
| RES-015 | Access another user's resume | Unauthorized access rejected | Unit/Integration | P0 |
| RES-016 | Delete another user's resume | Unauthorized deletion rejected | Unit | P0 |
| RES-017 | Retry eligible failed generation job | Supported retry flow initiated | Unit/Component | P1 |
| RES-018 | Detect missing queue job | Reconciliation behavior handles missing-job state | Unit | P1 |
| RES-019 | Simulate Redis downtime | Controlled error or configured fallback | Unit | P1 |

---

## 8. Mode 3 — Interactive AI Mock Interview

### Preconditions

- Authenticated user.
- Required resume and interview configuration available.
- Mock interview and checkpoint services initialized.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| INT-001 | Configure valid mock interview | Interview configuration accepted | Component | P1 |
| INT-002 | Create mock interview session | HTTP 201 and interview session returned | Integration | P1 |
| INT-003 | Retrieve initial AI question | Interview displays a question | E2E | P1 |
| INT-004 | Submit candidate text answer | Answer processed and interview state updated | Integration/E2E | P1 |
| INT-005 | Submit the same answer operation twice | Duplicate submission deduplicated | Integration | P1 |
| INT-006 | Trigger rapid duplicate UI submission | Submission lock prevents duplicate requests | Component | P1 |
| INT-007 | Process answer before next interview turn | LangGraph waits for required candidate input | Unit | P1 |
| INT-008 | Generate contextual follow-up question | Follow-up behavior follows configured interview logic | Unit | P1 |
| INT-009 | Reach maximum allowed topic follow-ups | Additional follow-ups restricted by configured limits | Unit | P1 |
| INT-010 | Skip interview question | Interview progresses through supported skip flow | E2E | P2 |
| INT-011 | Reload active interview | Persisted interview information restored | Integration/E2E | P1 |
| INT-012 | Exceed server-side interview deadline | Interview expiry behavior applied | Unit | P1 |
| INT-013 | Submit conflicting concurrent actions | Conflict handling prevents unintended state mutation | Unit | P1 |
| INT-014 | End interview before completion | Interview enters the appropriate ended state | Integration | P1 |
| INT-015 | Access another user's interview | HTTP 403 | Integration | P0 |
| INT-016 | Create multiple interviews without optional idempotency key | No unintended duplicate-key failure | Regression | P1 |
| INT-017 | Verify checkpoint persistence and resumption | Interview state remains recoverable | Integration | P1 |
| INT-018 | Resume synthetic legacy checkpoint structure | Supported compatibility path verified | Integration | P1 |

---

## 9. Voice Interview Testing

### Preconditions

- Mock interview available.
- Browser speech APIs mocked for automated scenarios.
- Physical microphone and speakers available for manual scenarios.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| VOICE-001 | Browser does not support speech recognition | Text-mode fallback available | Component | P1 |
| VOICE-002 | Candidate denies microphone permission | Appropriate error or fallback displayed | Component | P1 |
| VOICE-003 | Speech synthesis fails to start | Startup watchdog prevents permanent AI speaking state | Regression | P1 |
| VOICE-004 | Replay or cancel AI speech | Speech state handled appropriately | Component | P2 |
| VOICE-005 | Submit interim speech transcript | Interim transcript distinguished from finalized input | Component | P1 |
| VOICE-006 | AI speaks while recognition is active | Echo-guard behavior prevents conflicting input | Component | P1 |
| VOICE-007 | Leave interview page | Speech and microphone resources cleaned up | Component | P1 |
| VOICE-008 | Play actual AI interview question | Question is audible through physical speakers | Manual | P1 |
| VOICE-009 | Speak through a physical microphone | Candidate speech is recognized and transcribed | Manual | P1 |
| VOICE-010 | Complete conversational interview using voice | Questions, answers, and follow-ups function together | Manual | P1 |
| VOICE-011 | Switch to text-based interview | Interview remains usable without microphone input | Component/E2E | P1 |

Physical audio and microphone verification cannot be established exclusively through mocked browser APIs.

---

## 10. Assessment Report and Analytics Testing

### Preconditions

- Interview session with appropriate lifecycle state.
- Assessment service and synthetic candidate responses available.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| REP-001 | Complete or end interview | Assessment generation initiated | Unit/Integration | P1 |
| REP-002 | View queued assessment | Queued status displayed | Component | P1 |
| REP-003 | View processing assessment | Loading state and polling behavior displayed | Component | P1 |
| REP-004 | Complete assessment generation | Completed report returned | Integration | P1 |
| REP-005 | Retry eligible failed report | Retry operation available | Component | P1 |
| REP-006 | Validate rubric weights | Rubric weights total 1.0 | Unit | P1 |
| REP-007 | Validate assessment score boundaries | Scores restricted to valid range | Unit | P1 |
| REP-008 | Assess skipped questions | Configured scoring penalty applied | Unit | P1 |
| REP-009 | Assess interview with no answers | Deterministic zero-answer report generated | Unit | P1 |
| REP-010 | Store genuine zero score | Score of 0 remains valid | Regression | P1 |
| REP-011 | Aggregate missing or failed assessments | Invalid assessments excluded from relevant aggregates | Regression | P1 |
| REP-012 | Select rubric version in analytics | Selected rubric data displayed consistently | Component | P2 |
| REP-013 | View completed assessment report | Score, feedback, and supported report details displayed | Component/E2E | P1 |
| REP-014 | Access another user's assessment report | HTTP 403 | Integration | P0 |
| REP-015 | Request assessment generation more than once | Report deduplication logic prevents unintended duplication | Unit | P1 |
| REP-016 | Retrieve interview history | User's interview records and statuses returned | Integration | P1 |
| REP-017 | Retrieve analytics across all practice modes | Correct segmented totals returned | Integration | P1 |

---

## 11. AI Reliability Testing

### Preconditions

- Deterministic Gemini and Groq mocks installed.
- Configured AI validation schemas available.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| AI-001 | Generate valid structured output | Response passes configured schema validation | Unit | P1 |
| AI-002 | Receive malformed provider output | Invalid output rejected | Unit | P1 |
| AI-003 | Receive empty AI response | Controlled error or retry behavior | Unit | P1 |
| AI-004 | Provider returns rate-limit error | Configured retry or fallback behavior | Unit | P1 |
| AI-005 | Provider returns authentication error | Non-retry or fallback policy applied | Unit | P1 |
| AI-006 | Provider request exceeds deadline | Timeout handled according to provider policy | Unit | P1 |
| AI-007 | Primary AI provider unavailable | Eligible secondary provider selected | Unit | P1 |
| AI-008 | Rotate configured Gemini models | Model rotation follows configured selection logic | Unit | P1 |
| AI-009 | Receive oversized or type-invalid AI payload | Payload rejected by validation | Unit | P1 |
| AI-010 | Resume contains instruction-like untrusted content | Existing sanitization safeguards applied | Unit | P0 |
| AI-011 | AI output contains unsupported resume claims | Configured claim validation or removal applied | Unit | P1 |
| AI-012 | Execute live Gemini request | Authentication, model availability, and structured output verified | Live | P1 |
| AI-013 | Execute live Groq request | Authentication, model availability, and structured output verified | Live | P1 |

AI reliability tests validate implemented behaviors and do not prove that every generated response is factually correct.

---

## 12. Resume Retrieval and Vector Search

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| RAG-001 | Vector retrieval disabled | Direct resume context used; indexing skipped | Unit | P1 |
| RAG-002 | Chunk resume into retrievable sections | Resume chunks generated correctly | Unit | P1 |
| RAG-003 | Apply user and resume pre-filters | Retrieval restricted to intended user and resume | Unit | P0 |
| RAG-004 | Construct native `$vectorSearch` aggregation | Expected index, query vector, filters, and projection generated | Unit | P1 |
| RAG-005 | Delete associated resume embeddings | Appropriate chunk cleanup performed | Unit | P1 |
| RAG-006 | Vector retrieval unavailable | Supported direct-context fallback used | Unit | P1 |
| RAG-007 | Execute retrieval against live Atlas vector index | Actual index compatibility and authorized retrieval verified | Live — Pending | P1 before enabling |

Mocked aggregation tests verify pipeline construction, not live Atlas Vector Search compatibility.

---

## 13. Redis Cache Testing

### Preconditions

- Dedicated test Redis instance.
- No production Redis credentials.
- Isolated test key prefix.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| CACHE-001 | Request nonexistent cache key | Cache miss returned | Unit/Integration | P1 |
| CACHE-002 | Store and retrieve valid cached response | Cache hit returns expected value | Unit/Integration | P1 |
| CACHE-003 | Wait for configured TTL expiration | Cached value expires | Integration | P1 |
| CACHE-004 | Invalidate existing cache entry | Relevant key removed | Unit | P1 |
| CACHE-005 | Generate key from normalized input | Deterministic cache key produced | Unit | P1 |
| CACHE-006 | Retrieve corrupted cached JSON | Invalid entry handled safely | Unit | P1 |
| CACHE-007 | Simulate Redis cache outage | Configured fail-open behavior preserves eligible operations | Unit | P1 |
| CACHE-008 | Simulate concurrent identical cache misses | Supported request coalescing prevents duplicate work | Unit | P2 |
| CACHE-009 | Reuse resume-related context across users | Unauthorized cross-user cache reuse prevented | Unit | P0 |
| CACHE-010 | Complete cache integration test | Only test-owned keys removed | Integration | P1 |

---

## 14. BullMQ and Background Worker Testing

### Preconditions

- Dedicated queue Redis instance.
- Queue Redis configured with `noeviction`.
- Synthetic job payloads.
- Test-specific queue identifiers.

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| QUEUE-001 | Initialize queue infrastructure | Valid queue configuration created | Unit | P1 |
| QUEUE-002 | Verify queue Redis eviction policy | `noeviction` confirmed | Unit/Smoke | P1 |
| QUEUE-003 | Submit supported background job | Job accepted for processing | Unit/E2E | P1 |
| QUEUE-004 | Configure worker concurrency and retries | Worker uses expected configuration | Unit | P1 |
| QUEUE-005 | Simulate retryable job failure | Configured retry behavior applied | Unit | P1 |
| QUEUE-006 | Reach final failed attempt | Appropriate failed job or application status recorded | Unit | P1 |
| QUEUE-007 | Submit duplicate assessment job | Duplicate processing prevented through configured deduplication | Unit/Integration | P1 |
| QUEUE-008 | Finalize interview while report worker is offline | Assessment remains queued | Integration | P1 |
| QUEUE-009 | Start report worker after interruption | Pending assessment job processed successfully | Integration | P1 |
| QUEUE-010 | Verify resume worker startup | Valid heartbeat detected | Smoke | P1 |
| QUEUE-011 | Verify question worker startup | Valid heartbeat detected | Smoke | P1 |
| QUEUE-012 | Verify report worker startup | Valid heartbeat detected | Smoke | P1 |

---

## 15. Frontend UI and Responsive Testing

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| UI-001 | Navigate application workspace | Correct page displayed | Component/E2E | P1 |
| UI-002 | Collapse and expand sidebar | Sidebar state changes correctly | Component | P2 |
| UI-003 | Open mobile navigation drawer | Mobile navigation remains accessible | Component/E2E | P1 |
| UI-004 | Reload persisted navigation preference | Supported preference restored | Component | P2 |
| UI-005 | Toggle landing video sound | Video sound state updated | Component/E2E | P2 |
| UI-006 | Submit invalid authentication form | Appropriate validation feedback displayed | Component | P1 |
| UI-007 | Render dashboard overview | No duplicated tested navigation or analytics components | Component | P2 |
| UI-008 | Inspect dashboard data requests | Expected API request count maintained | Component | P2 |
| UI-009 | Filter practice sessions | Matching sessions displayed | Component | P2 |
| UI-010 | Review preliminary and final scores | Correct score labels and values displayed | Component | P1 |
| UI-011 | Open confirmation dialog | Correct focus and interaction behavior | Component | P2 |
| UI-012 | Dismiss eligible confirmation dialog with Escape | Dialog closes appropriately | Component | P2 |
| UI-013 | Render mobile landing page | No unintended horizontal overflow in tested layout | E2E/Regression | P1 |

---

## 16. End-to-End User Journeys

The following scenarios represent complete browser workflows.

| Journey ID | Workflow | Expected Result |
|---|---|---|
| E2E-A | Landing page, registration, avatar upload, authentication | User reaches authenticated workspace |
| E2E-B | Domain practice configuration and question generation | Practice session created and displayed |
| E2E-C | Resume upload and resume-based practice | Resume-generated practice session available |
| E2E-D | Interactive mock interview, answer, reload, and skip | Interview state and navigation remain consistent |
| E2E-E | Interview completion, report review, history, and analytics | Assessment and associated data available |
| E2E-F | Mobile viewport navigation | Responsive workflow remains usable |
| E2E-REAL | End-to-end verification against running Docker stack | Selected real application workflows complete without unexpected server errors |

Automated sources:

```text
e2e/journeys.spec.mjs
e2e/realStackSmoke.spec.mjs
```

The deterministic suite groups Journeys A–F into three executable Playwright tests in its reviewed baseline.

---

## 17. Accessibility and Visual Testing

### Accessibility

| Test ID | Test Scenario | Expected Result | Method |
|---|---|---|---|
| A11Y-001 | Scan public application pages | No serious or critical findings in configured scan | E2E |
| A11Y-002 | Scan authenticated workspace pages | No serious or critical findings in configured scan | E2E |
| A11Y-003 | Navigate using keyboard Tab | Accessible focus behavior verified | E2E |
| A11Y-004 | Inspect form labels and accessible names | Tested form controls correctly identified | Component/E2E |
| A11Y-005 | Inspect text contrast | Applicable automated contrast rules satisfied | E2E |
| A11Y-006 | Evaluate physical assistive technology interaction | Interface usable with selected assistive technology | Manual — Extended Verification |

### Visual Baselines

| Test ID | Screen | Viewport | Expected Result |
|---|---|---|---|
| VIS-001 | Landing page | 1440 × 900 | Matches approved desktop baseline |
| VIS-002 | Landing page | 390 × 844 | Matches approved mobile baseline |
| VIS-003 | Dashboard | 1440 × 900 | Matches approved desktop baseline |
| VIS-004 | Dashboard | 768 × 1024 | Matches approved tablet baseline |
| VIS-005 | Mock interview setup | 1440 × 900 | Matches approved desktop baseline |

Automated visual results are dependent on the browser, operating system, fonts, and approved baseline configuration.

---

## 18. Security Testing

| Test ID | Test Scenario | Expected Result | Method | Priority |
|---|---|---|---|---|
| SEC-001 | Submit invalid authentication payload | No authentication bypass | Integration | P0 |
| SEC-002 | Access protected resource without JWT | Access denied | Unit/Integration | P0 |
| SEC-003 | Access another user's protected data | Unauthorized access rejected | Integration | P0 |
| SEC-004 | Submit requests exceeding configured rate limits | HTTP 429 and supported retry guidance | Unit | P1 |
| SEC-005 | Upload invalid or spoofed file | File rejected | Regression | P0 |
| SEC-006 | Scan tracked environment configurations | No prohibited tracked `.env` files detected | Security | P0 |
| SEC-007 | Scan frontend production bundle | No prohibited secrets detected | Security | P0 |
| SEC-008 | Audit backend production dependencies | Findings evaluated against security policy | Security | P1 |
| SEC-009 | Audit frontend production dependencies | Findings evaluated against security policy | Security | P1 |
| SEC-010 | Scan dependency lockfiles with Trivy | Filesystem findings reported | Security | P1 |
| SEC-011 | Scan backend and frontend Docker images | Container vulnerabilities reported | Security | P1 |
| SEC-012 | Introduce synthetic unapproved unfixed critical finding | Security policy blocks release | Unit | P0 |
| SEC-013 | Introduce unfixed high-only findings | Findings remain visible; evaluated under current policy | Unit | P1 |
| SEC-014 | Introduce synthetic secret or expired policy | Security gate rejects invalid security state | Unit | P0 |

Security verification is limited to the configured tests and scanners. It does not replace comprehensive penetration testing.

---

## 19. Jenkins CI/CD and Publishing Tests

### Preconditions

- Jenkins controller online.
- Dedicated Jenkins agent online.
- GitHub SCM configuration available.
- Docker Desktop available.
- Docker Hub credentials available for authorized publication only.

| Test ID | Test Scenario | Expected Result | Method |
|---|---|---|---|
| CI-001 | Checkout expected GitHub repository | Valid source revision retrieved | Jenkins |
| CI-002 | Verify agent environment | Node.js, npm, Docker, and Trivy available | Jenkins |
| CI-003 | Install dependencies using lockfiles | Dependency installation succeeds | Jenkins |
| CI-004 | Require Redis integration while Redis is unavailable | Strict integration fails | Integration |
| CI-005 | Execute strict CI gate | Mandatory stages complete without failures or mandatory skips | Jenkins |
| CI-006 | Execute Playwright and accessibility suites | Required browser verification passes | Jenkins |
| CI-007 | Build application images | Backend and frontend images created | Jenkins |
| CI-008 | Verify image runtime identities | Backend and frontend run as non-root users | Smoke |
| CI-009 | Run publication with `PUBLISH_IMAGES=false` | Publication stage does not push images | Jenkins |
| CI-010 | Validate supported main branch references | Publishing guard accepts verified source metadata | Unit |
| CI-011 | Validate feature branch reference | Publishing guard rejects build | Unit |
| CI-012 | Validate pull-request metadata | Publishing guard rejects build | Unit |
| CI-013 | Validate missing branch metadata | Publishing guard rejects build | Unit |
| CI-014 | Validate conflicting commit metadata | Publishing guard rejects build | Unit |
| CI-015 | Validate unexpected repository origin | Publishing guard rejects build | Unit |
| CI-016 | Validate stale main revision | Publishing guard rejects build | Unit |
| CI-017 | Verify missing release authorization | Publication authorization remains false | Unit |
| CI-018 | Execute explicitly authorized publication | Images published to Docker Hub after required gates | Jenkins |
| CI-019 | Record published image information | Tags and repository digests archived | Jenkins |
| CI-020 | Finish pipeline execution | Build-specific resources cleaned up and reports archived | Jenkins |

Publishing guard tests are implemented in:

```text
backend/tests/unit/securityPolicyGate.test.js
```

The standalone production guard is implemented in:

```text
scripts/verify-publish-target.cjs
```

---

## 20. Docker Infrastructure Testing

| Test ID | Test Scenario | Expected Result | Method |
|---|---|---|---|
| INFRA-001 | Validate Docker Compose configuration | Configuration validation succeeds | Smoke |
| INFRA-002 | Start application services | Seven application containers available | Smoke |
| INFRA-003 | Query backend `/health` | HTTP 200 with expected healthy status | Smoke |
| INFRA-004 | Query frontend `/healthz` | HTTP 200 | Smoke |
| INFRA-005 | Verify MongoDB connectivity | MongoDB connection reported as established | Smoke |
| INFRA-006 | Ping cache Redis | `PONG` | Smoke |
| INFRA-007 | Ping queue Redis | `PONG` | Smoke |
| INFRA-008 | Inspect queue eviction policy | `noeviction` | Smoke |
| INFRA-009 | Inspect all worker heartbeat files | Recent heartbeat detected for each worker | Smoke |
| INFRA-010 | Verify Jenkins agent WebSocket connection | Agent reports connected | Manual/Smoke |
| INFRA-011 | Execute Docker command through Jenkins agent | Host Docker engine responds successfully | Manual/Smoke |

---

## 21. Performance Testing

| Test ID | Test Scenario | Expected Result | Method |
|---|---|---|---|
| PERF-001 | Execute concurrent health endpoint requests | Responses and latency metrics recorded | Performance |
| PERF-002 | Execute concurrent session statistics requests | Valid responses and latency measurements recorded | Performance |
| PERF-003 | Execute concurrent assessment analytics requests | Valid responses and latency measurements recorded | Performance |
| PERF-004 | Execute 10-concurrency Node.js benchmark | Error count, latency distribution, and request totals reported | Performance |
| PERF-005 | Measure P95 response latency | P95 latency recorded for tested endpoints | Performance |
| PERF-006 | Run optional k6 smoke scenario | Independent load-test results generated | Performance — Tool Required |

Performance acceptance requires reviewing measured errors and latency against the intended environment.

The current local benchmark does not enforce a universal production latency SLA.

---

## 22. Manual Release Verification Cases

The following scenarios require manual review or an appropriately configured external environment.

| Test ID | Verification | Expected Result | Status |
|---|---|---|---|
| MAN-001 | Physical microphone | Candidate speech recognized correctly | Pending manual verification |
| MAN-002 | Physical speaker output | AI interviewer questions audible | Pending manual verification |
| MAN-003 | Conversational voice interview | Complete voice interaction verified end-to-end | Pending comprehensive hardware verification |
| MAN-004 | Live Atlas partial-index migration | Intended indexes migrated safely and verified | Pending approval |
| MAN-005 | Live Atlas Vector Search | Native vector retrieval works with configured index | Pending before enabling |
| MAN-006 | Hosted frontend and backend connectivity | Public frontend communicates with hosted API | Pending deployment |
| MAN-007 | Hosted Redis and workers | Processing continues reliably in hosted environment | Pending deployment |
| MAN-008 | Hosted Cloudinary upload | Profile asset remains available after backend restart | Pending deployment |
| MAN-009 | Hosted authentication and CORS | Valid authentication and permitted frontend requests | Pending deployment |

These cases must not be considered passed merely because automated local or Jenkins tests succeeded.

---

## 23. Regression Traceability Matrix

| Regression ID | Previously Identified Defect | Verification Cases |
|---|---|---|
| REG-001 | NoSQL authentication bypass | AUTH-010, SEC-001 |
| REG-002 | Invalid registration or session payload caused HTTP 500 | AUTH-002, DOM-002 |
| REG-003 | Duplicate-key failure with missing idempotency keys | DOM-010, INT-016 |
| REG-004 | Genuine zero assessment scores excluded | REP-010, REP-011 |
| REG-005 | Silent speech synthesis deadlock | VOICE-003 |
| REG-006 | Mobile viewport overflow | UI-013 |
| REG-007 | Accessibility labels and contrast issues | A11Y-001 to A11Y-005 |
| REG-008 | Analytics rubric selection state inconsistency | REP-012 |
| REG-009 | Report worker unavailable during interview completion | QUEUE-008, QUEUE-009 |
| REG-010 | Invalid file handling after upload dependency changes | IMG-002 to IMG-005, RES-002 to RES-005 |
| REG-011 | MongoDB driver and checkpointer migration compatibility | INT-017, INT-018, RAG-004 |
| REG-012 | Jenkins SCM branch metadata and publication guard failure | CI-010 to CI-016 |

---

## 24. Automated Test Source Mapping

### Backend

Paths are relative to `backend/tests/`.

| Test Source | Verification Area |
|---|---|
| `aiService.test.js` | AI reliability, retries, model rotation, and provider fallback |
| `authUploadProfile.test.js` | Profile updates and Cloudinary fallback |
| `unit/authAndValidation.test.js` | Authentication middleware and validation |
| `unit/workersAndQueues.test.js` | Queue configuration and worker behavior |
| `unit/aiReliabilityExtended.test.js` | AI payload validation and sanitization |
| `unit/resumePipeline.test.js` | PDF processing and validation |
| `unit/resumeQuestions.test.js` | Resume-grounded question generation |
| `unit/resumeQueueWorkers.test.js` | Resume job processing and recovery |
| `unit/resumeOwnershipRoutes.test.js` | Resume and session ownership |
| `resumeVectorService.test.js` | Resume chunking, native vector pipeline, fallback |
| `unit/mockInterviewGraph.test.js` | LangGraph interview workflow |
| `unit/assessmentScoring.test.js` | Rubric and assessment scoring |
| `unit/reportQueueAnalytics.test.js` | Reports, ownership, deduplication, analytics |
| `unit/redisCache.test.js` | Cache service behavior |
| `unit/rateLimiter.test.js` | Rate-limit policies |
| `unit/securityPolicyGate.test.js` | Trivy policy and publication guard |
| `integration/apiIntegration.test.js` | Full HTTP application integration |
| `integration/redisAndWorkerRecovery.test.js` | Live Redis and BullMQ recovery |
| `regression/regressionSuite.test.js` | Backend regression verification |
| `live/liveAiSmoke.test.js` | Live Gemini and Groq smoke tests |
| `live/liveCloudinarySmoke.test.js` | Live Cloudinary upload verification |

### Frontend

Paths are relative to `frontend/interview-prep-ai/src/`.

| Test Source | Reviewed Baseline |
|---|---:|
| `hooks/__tests__/voiceAndSpeechRegression.test.jsx` | 3 tests |
| `components/__tests__/navigationAndPrimitives.test.jsx` | 5 tests |
| `pages/__tests__/authAndForms.test.jsx` | 7 tests |
| `pages/__tests__/phase7bUi.test.jsx` | 4 tests |
| `pages/MockInterview/__tests__/voiceInterview.test.jsx` | 5 tests |
| `pages/MockInterview/__tests__/assessmentReport.test.jsx` | 4 tests |
| **Total** | **28 tests** |

### Browser Testing

| Test Source | Reviewed Baseline |
|---|---|
| `e2e/journeys.spec.mjs` | 3 tests covering Journeys A–F |
| `e2e/accessibility.spec.mjs` | 2 tests |
| `e2e/visual.spec.mjs` | 2 tests and 5 snapshot baselines |
| `e2e/realStackSmoke.spec.mjs` | 1 real-stack smoke test |

These counts are historical reviewed baselines. Consult the latest test runner output for current execution counts.

---

## 25. Test Execution Commands

```bash
# Backend unit testing
npm run test:unit

# Backend integration
npm run test:integration

# Backend and frontend regression
npm run test:regression

# Frontend automated tests
npm run test:frontend

# Browser end-to-end testing
npm run test:e2e

# Real-stack smoke testing
npm run test:e2e:real

# Accessibility
npm run test:a11y

# Visual regression
npm run test:visual

# Coverage
npm run test:coverage

# Security
npm run test:security

# Performance
npm run test:performance

# Docker infrastructure
npm run test:docker

# Strict CI
npm run test:ci:strict
```

Execution prerequisites and isolated infrastructure commands are documented in [TESTING.md](TESTING.md).

---

## 26. Test Result Recording

Use the following statuses when reporting executed test cases:

| Status | Description |
|---|---|
| PASS | Actual result matches expected result |
| FAIL | Actual result differs from expected result |
| SKIPPED | Test execution intentionally skipped |
| BLOCKED | Test cannot execute due to an unmet prerequisite |
| NOT RUN | Test execution has not started |
| PARTIAL | Only part of the intended verification completed |

### Execution Record Template

```text
Test Case ID:
Execution Date:
Source Commit:
Build Number:
Test Environment:

Preconditions:
Test Input:
Execution Steps:
Expected Result:
Actual Result:

Status:
Supporting Evidence:
Defect Reference:
Remarks:
```

Test execution results must be recorded using actual test runner reports, Jenkins logs, screenshots, or other verified evidence.

---

## 27. Related Documentation

- [Master Test Plan](TEST_PLAN.md)
- [Testing and QA Guide](TESTING.md)
- [Test Execution Report](TEST_REPORT.md)
- [CI/CD Architecture](CICD.md)
- [Jenkins Infrastructure](../jenkins/README.md)

---

Maintained by [Aryan Kumar](https://github.com/aryansingh0059).