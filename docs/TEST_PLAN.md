# ASAP AI Interviewer — Master Test Plan

## 1. Document Information

| Field | Details |
|---|---|
| Project | ASAP AI Interviewer |
| Document | Master Software Test Plan |
| Document Version | 2.0 |
| Application Version | 1.0.0 |
| Testing Methodology | Manual and Automated Testing |
| Testing Approach | Risk-Based Testing |
| CI/CD Platform | Jenkins |
| Maintainer | Aryan Kumar |
| Repository | [ASAP-AI-INTERVIEWER](https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER) |

---

## 2. Introduction

ASAP AI Interviewer is a full-stack, AI-powered interview preparation platform supporting domain-based practice, resume-based preparation, and interactive AI mock interviews.

The application integrates multiple technologies, including React, Express, MongoDB, LangChain, LangGraph, Gemini, Groq, Redis, BullMQ, Cloudinary, Docker, and Jenkins.

This test plan defines a structured quality assurance strategy for verifying application functionality, reliability, security, accessibility, performance, and deployment readiness.

Testing covers individual components, service interactions, browser workflows, distributed background processing, and automated release quality gates.

---

## 3. Testing Objectives

The primary objectives are:

- Verify that application features meet their functional requirements.
- Preserve existing functionality during application enhancements.
- Identify defects before application releases.
- Prevent recurrence of previously resolved defects.
- Validate AI-generated structured responses.
- Verify authentication, authorization, and resource ownership.
- Ensure reliable resume processing and background job execution.
- Validate interactive interview state management.
- Verify assessment scoring and report generation.
- Evaluate frontend usability and accessibility.
- Measure application performance and concurrency behavior.
- Identify dependency vulnerabilities and exposed secrets.
- Validate reproducible Docker image builds.
- Establish automated CI/CD quality gates.
- Prevent unauthorized Docker image publication.

---

## 4. Testing Scope

### 4.1 In-Scope Functional Modules

| Module | Testing Scope |
|---|---|
| Authentication | Registration, login, JWT validation, protected routes |
| User Profile | Profile retrieval, updates, avatar upload |
| Domain Practice | Role selection, technology selection, AI question generation |
| Resume Management | PDF upload, parsing, validation, ownership, deletion |
| Resume Practice | Resume-grounded questions, difficulty and interview configuration |
| Interactive Mock Interview | Interview state, answers, follow-ups, skipping, completion |
| Voice Interaction | Speech synthesis, recognition handling, text fallback |
| Assessment Reports | Evaluation, scoring, feedback, report retrieval |
| Analytics | Score aggregation, performance trends, rubric-based grouping |
| Interview History | Session history, status filters, report access |
| AI Reliability | Provider routing, structured output, retry, timeout, fallback |
| Redis Cache | Cache hits, misses, TTL, invalidation |
| BullMQ Workers | Queue lifecycle, asynchronous processing, recovery |
| Frontend UI | Navigation, forms, responsive layout, loading and error states |
| Docker Infrastructure | Container startup, networking, health checks |
| CI/CD | Automated testing, scanning, image builds, publishing safeguards |

### 4.2 In-Scope Non-Functional Requirements

- Application reliability.
- Security.
- Accessibility.
- Responsive design.
- Maintainability.
- Error recovery.
- Performance.
- Concurrency.
- Data isolation.
- Reproducible builds.
- Release traceability.

### 4.3 Out-of-Scope Activities

The following activities are outside the current automated release scope:

- Large-scale production stress testing.
- Formal third-party penetration testing.
- Formal WCAG compliance certification.
- Exhaustive testing across every browser and operating system.
- AWS deployment verification.
- Automatic production cloud deployment.
- Verification of every possible AI-generated answer.
- Live Atlas Vector Search validation until explicitly enabled.
- Destructive testing against production databases.
- Physical microphone and speaker validation through headless automation.

These activities may be added to future testing phases where applicable.

---

## 5. System Under Test

```mermaid
flowchart TD
    A[React Frontend] --> B[Express REST API]

    B --> C[Authentication and Validation]
    B --> D[Interview Services]
    B --> E[Resume Services]
    B --> F[Assessment Services]

    D --> G[AI Provider Router]
    E --> G
    F --> G

    G --> H[Gemini]
    G --> I[Groq]

    B --> J[MongoDB]
    B --> K[Redis Cache]
    B --> L[BullMQ Queues]

    L --> M[Resume Worker]
    L --> N[Question Worker]
    L --> O[Report Worker]

    M --> J
    N --> J
    O --> J

    B --> P[Cloudinary]

    Q[Jenkins QA Pipeline] -.-> A
    Q -.-> B
    Q -.-> J
    Q -.-> K
    Q -.-> L
```

Testing verifies both individual components and communication across these components.

---

## 6. Testing Strategy

The project follows a layered testing strategy based on the software testing pyramid.

```mermaid
flowchart BT
    A[Unit and Component Tests] --> B[Integration Tests]
    B --> C[End-to-End Tests]
    C --> D[Manual and Live-Service Verification]
```

| Testing Layer | Purpose |
|---|---|
| Unit Testing | Verify individual functions and service logic |
| Component Testing | Verify frontend components and user interactions |
| Integration Testing | Verify interactions between application services |
| Regression Testing | Prevent previously resolved defects from recurring |
| End-to-End Testing | Validate complete browser-based workflows |
| Manual Testing | Verify usability, hardware, and real-world interactions |

Security, accessibility, performance, and infrastructure verification complement these testing layers.

The strategy prioritizes deterministic tests for frequent execution and uses live-service tests selectively.

---

## 7. Testing Types and Methodology

### 7.1 Unit Testing

**Tools:** Node.js Test Runner, Vitest

Unit tests validate individual functions, services, and business rules.

Coverage includes:

- Authentication middleware.
- Input validation schemas.
- AI provider routing.
- Retry and timeout handling.
- Resume sanitization.
- Interview configuration.
- Assessment scoring.
- Redis key generation.
- Queue configuration.
- LangGraph state logic.
- Security policy evaluation.

### 7.2 Integration Testing

**Tools:** Supertest, MongoMemoryServer, Redis, BullMQ

Integration tests verify communication between:

- REST API routes and database models.
- Authentication and protected resources.
- AI services and application controllers.
- Resume processing and storage.
- Redis cache services.
- BullMQ producers and workers.
- Mock interview workflows and checkpoint persistence.
- Assessment reports and analytics.

### 7.3 Regression Testing

Regression testing ensures that changes do not reintroduce previously resolved defects.

Priority regression scenarios include:

- NoSQL injection attempts.
- Malformed authentication requests.
- MongoDB duplicate-key errors.
- Genuine zero assessment scores.
- Silent speech synthesis deadlocks.
- Dashboard duplication.
- Report generation failures.
- Invalid or oversized file uploads.
- Dependency migration compatibility.
- Jenkins publication security failures.

Regression tests should accompany significant defect fixes.

### 7.4 End-to-End Testing

**Tool:** Playwright

End-to-end tests simulate application usage through Chromium.

Primary workflows include:

- Registration and login.
- Domain-based interview practice.
- Resume upload and question generation.
- Interactive AI mock interviews.
- Assessment report retrieval.
- Analytics and interview history.
- Responsive application navigation.

### 7.5 Accessibility Testing

**Tools:** Axe, Playwright

Testing focuses on:

- Accessible form labels.
- Semantic elements.
- Keyboard navigation.
- Focus management.
- Text contrast.
- Accessible names.
- Responsive layout.
- WCAG 2.1 AA automated rule checks.

Automated accessibility testing is supplemented by manual evaluation when required.

### 7.6 Visual Regression Testing

**Tool:** Playwright

Visual regression tests compare screenshots against approved baselines.

Supported baseline resolutions:

- Desktop: 1440 × 900.
- Tablet: 768 × 1024.
- Mobile: 390 × 844.

Intentional UI changes require reviewed baseline updates.

### 7.7 Security Testing

**Tools:** npm audit, Trivy, automated security tests

Security verification covers:

- Authentication and authorization.
- Cross-user access restrictions.
- NoSQL injection prevention.
- Input validation.
- File upload restrictions.
- Secret exposure.
- Dependency vulnerabilities.
- Container image vulnerabilities.
- AI input sanitization.
- Secure Docker image publication.

### 7.8 Performance Testing

**Tools:** k6, Node.js HTTP benchmark

Performance testing evaluates:

- API response times.
- Concurrent request handling.
- Error rates.
- Latency distribution.
- P95 response times.
- Basic throughput behavior.
- Redis cache integration.

Performance results are treated as environment-specific measurements rather than guarantees of production capacity.

### 7.9 Infrastructure Testing

**Tools:** Docker, Docker Compose, Jenkins

Infrastructure verification includes:

- Container startup.
- Docker Compose configuration.
- Container health endpoints.
- MongoDB connectivity.
- Redis connectivity.
- BullMQ worker heartbeats.
- Non-root application execution.
- Container security scanning.
- Image publication authentication.

### 7.10 Manual Testing

Manual testing covers functionality that cannot be fully verified through deterministic automated tests.

Examples:

- Physical microphone operation.
- Audible AI text-to-speech.
- Browser permission prompts.
- Subjective UI clarity.
- Interview conversational quality.
- Manual keyboard interaction.
- Real-world resume compatibility.
- Actual AI answer usefulness.

---

## 8. Functional Test Scenarios

### 8.1 Mode 1 — Domain-Based Interview Practice

Verify that users can:

1. Authenticate successfully.
2. Configure a target role or domain.
3. Specify experience and focus areas.
4. Generate relevant interview questions.
5. View AI-generated answers.
6. Request concept explanations.
7. Pin questions.
8. Save personal notes.
9. Retrieve previous practice sessions.

Negative test scenarios include missing required fields, unsupported payloads, invalid authentication, and AI service failures.

### 8.2 Mode 2 — Resume-Based Interview Practice

Verify that users can:

1. Upload a supported PDF resume.
2. Receive the appropriate upload-processing status.
3. Complete asynchronous resume extraction.
4. Configure interview difficulty and other supported settings.
5. Generate questions grounded in resume information.
6. Retrieve completed practice sessions.
7. Retry eligible failed processing operations.

Negative test scenarios include invalid MIME types, oversized uploads, malformed files, extraction failures, and unauthorized access to another user's resume.

### 8.3 Mode 3 — Interactive AI Mock Interview

Verify that users can:

1. Select an available resume.
2. Configure interview preferences.
3. Start a mock interview.
4. Receive an AI-generated question.
5. Submit a text or voice answer.
6. Receive relevant follow-up questions.
7. Skip a question where supported.
8. Resume a persisted interview.
9. Finish or end an interview.
10. Receive an assessment report.

Negative test scenarios include duplicate submissions, expired sessions, unsupported voice features, provider errors, and interrupted report processing.

### 8.4 Assessment and Analytics

Verify that:

- Scores remain within the valid range of 0 to 100.
- Genuine zero scores are retained.
- Missing or failed assessments are excluded appropriately.
- Rubric categories remain consistent.
- Assessment reports belong to the correct user.
- Interview history reflects actual session status.
- Retry and recovery operations do not create unintended duplicate reports.

---

## 9. Test Design Techniques

| Technique | Application |
|---|---|
| Equivalence Partitioning | Valid and invalid authentication, upload, and interview inputs |
| Boundary Value Analysis | File limits, score ranges, duration limits, schema constraints |
| Decision Table Testing | Authentication, queue status, AI fallback, publication authorization |
| State Transition Testing | Resume processing, interview lifecycle, assessment generation |
| Negative Testing | Invalid requests, unauthorized access, service failures |
| Error Guessing | Duplicate submissions, race conditions, silent audio, missing workers |
| Risk-Based Testing | Prioritize critical business and security functionality |

### Example: Score Boundary Analysis

| Input | Expected Behavior |
|---|---|
| -1 | Rejected by score validation |
| 0 | Accepted as a genuine zero score |
| 50 | Accepted |
| 100 | Accepted |
| 101 | Rejected by score validation |

### Example: Assessment Processing States

```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> Processing
    Processing --> Completed
    Processing --> Failed
    Failed --> Queued: Eligible retry
    Completed --> [*]
```

Tests should verify valid transitions, error handling, retry behavior, and duplicate-processing prevention.

---

## 10. Test Environments

| Environment | Configuration | Purpose |
|---|---|---|
| Unit Test Environment | Node.js and JSDOM | Isolated logic and component tests |
| Integration Environment | MongoMemoryServer and test Redis | API and service integration |
| Browser Test Environment | Isolated Express and Vite servers | Deterministic Playwright tests |
| Local Application Environment | Docker Compose | Real application smoke tests |
| Jenkins Environment | Dedicated Linux build agent | Automated CI verification |
| Live Service Environment | Authorized external test credentials | Gemini, Groq, and Cloudinary verification |
| Future Hosted Environment | Vercel and Render | Planned cloud deployment verification |

### Test Service Addresses

| Service | Address |
|---|---|
| Isolated Playwright Frontend | `127.0.0.1:4174` |
| Isolated Playwright Backend | `127.0.0.1:8002` |
| Test Cache Redis | `127.0.0.1:6379` |
| Test Queue Redis | `127.0.0.1:6380` |
| Local Docker Frontend | `localhost:3000` |
| Local Docker Backend | `localhost:8000` |
| Jenkins Controller | `localhost:8080` |

Jenkins creates build-specific Docker networks instead of exposing dedicated integration Redis instances through host ports.

---

## 11. Test Data Management

The project uses synthetic and isolated test data.

Test data includes:

- Synthetic user accounts.
- Sample resumes.
- Mock AI-generated responses.
- Test interview sessions.
- Synthetic assessment reports.
- Temporary Redis keys.
- Temporary BullMQ jobs.
- Disposable Cloudinary assets.

### Data Management Rules

- Do not use personal or confidential resumes as committed fixtures.
- Do not commit real user credentials.
- Do not expose API keys in test logs.
- Isolate MongoDB test instances.
- Use dedicated Redis test instances.
- Clean up only resources created by the test.
- Do not delete unrelated user records.
- Do not execute destructive operations against production services.

Real-stack and live-service tests require explicit execution and appropriate cleanup.

---

## 12. Software Testing Life Cycle

```mermaid
flowchart TD
    A[Requirement Analysis] --> B[Test Planning]
    B --> C[Test Case Design]
    C --> D[Test Environment Setup]
    D --> E[Test Execution]
    E --> F{Defects Identified?}

    F -->|Yes| G[Defect Reporting]
    G --> H[Defect Resolution]
    H --> I[Retesting and Regression]
    I --> E

    F -->|No| J[Test Closure]
    J --> K[Release Readiness Review]
```

### Testing Activities

| Phase | Deliverable |
|---|---|
| Requirement Analysis | Functional and non-functional requirements |
| Test Planning | Master test plan |
| Test Design | Test case matrix and automation scripts |
| Environment Setup | Isolated test infrastructure |
| Test Execution | Automated and manual results |
| Defect Reporting | Failure details and reproduction steps |
| Retesting | Verification of implemented fixes |
| Regression Testing | Confirmation of existing functionality |
| Test Closure | Test report and release readiness summary |

---

## 13. Defect Management

All discovered defects should be documented with reproducible evidence.

### Defect Report Template

```text
Defect ID:
Title:
Affected Module:
Severity:
Priority:
Environment:
Source Revision:

Preconditions:
Steps to Reproduce:
Expected Result:
Actual Result:

Supporting Evidence:
Root Cause:
Resolution:
Regression Test:
Status:
```

GitHub Issues may be used for defect tracking and maintenance.

### Defect Lifecycle

```mermaid
flowchart LR
    A[New] --> B[Triaged]
    B --> C[In Progress]
    C --> D[Fixed]
    D --> E[Retesting]
    E -->|Passed| F[Closed]
    E -->|Failed| G[Reopened]
    G --> C
```

A defect should be closed after its fix has been verified.

---

## 14. Defect Severity and Priority

### Severity

| Severity | Description | Example |
|---|---|---|
| S1 — Critical | Security breach, data loss, or major system compromise | Authentication bypass |
| S2 — High | Critical feature unavailable or major workflow failure | Interview report never completes |
| S3 — Medium | Partial functionality affected | Incorrect session filter |
| S4 — Low | Minor usability or presentation issue | Spacing inconsistency |

### Priority

| Priority | Description |
|---|---|
| P0 | Immediate resolution |
| P1 | Resolve before release |
| P2 | Resolve during a planned maintenance cycle |
| P3 | Future improvement |

Severity describes technical or business impact.

Priority describes the urgency of resolving the defect.

---

## 15. Risk-Based Testing

| Risk | Impact | Priority | Mitigation |
|---|---|---|---|
| Authentication bypass | Critical | P0 | Input validation and security regression tests |
| Cross-user data exposure | Critical | P0 | Resource ownership and authorization tests |
| Database inconsistency | High | P1 | Integration and index regression verification |
| AI provider unavailable | High | P1 | Retry, timeout, and fallback verification |
| Invalid AI-generated output | High | P1 | Structured output and Zod validation |
| Redis unavailable | High | P1 | Failure handling and recovery tests |
| Background worker offline | High | P1 | BullMQ worker recovery testing |
| Duplicate interview submissions | High | P1 | Idempotency and concurrency validation |
| Report generation failure | High | P1 | Queue integration and assessment tests |
| Voice interview failure | High | P1 | Speech watchdog and text fallback |
| Resume upload defects | High | P1 | File validation and upload regression tests |
| Dependency vulnerabilities | High | P1 | npm audit and Trivy policy gates |
| Credential exposure | Critical | P0 | Secret scanning and secure credentials storage |
| Unauthorized image publication | Critical | P0 | Branch, revision, and authorization guards |
| Responsive layout defects | Medium | P2 | Visual and browser testing |

---

## 16. Test Entry Criteria

Testing can begin when:

- Relevant functional requirements are understood.
- Application source code is available.
- Dependency installation succeeds.
- Required test tools are configured.
- The test environment is isolated.
- Test data is available.
- Required services are operational for the selected test type.
- Expected behavior is documented.
- The source revision under test is identifiable.

Live external service testing additionally requires valid credentials and permission to consume the associated service resources.

---

## 17. Test Exit Criteria

A verification build is considered successful when:

- All seven mandatory strict CI stages pass.
- Mandatory backend integration and regression tests have no skips.
- Frontend production build succeeds.
- ESLint reports no errors.
- Mandatory Playwright E2E tests pass.
- Automated accessibility checks report no serious or critical violations in the configured scope.
- Required Docker images build successfully.
- Isolated application container smoke tests pass.
- All three BullMQ worker heartbeats are verified.
- No secrets are detected in configured scans.
- No unapproved fixable high or critical vulnerabilities remain.
- No unapproved unfixed critical vulnerabilities remain.
- Mandatory security policies pass.
- Known limitations and residual risks are documented.

### Coverage Objective

Target at least 80% line coverage for backend critical modules.

This is a quality improvement objective and must be evaluated from the relevant coverage reports.

The existing pipeline generates coverage evidence but does not independently enforce a mandatory per-module coverage threshold.

### Defect Acceptance

Known critical security and functional defects must be resolved before release.

Any accepted residual risk must be documented, reviewed, and explicitly authorized where required.

---

## 18. Release Quality Gates

The Jenkins pipeline applies the following quality gate sequence:

| Gate | Requirement |
|---|---|
| Source Checkout | Valid repository and source revision |
| Environment | Required tools available |
| Dependencies | Reproducible installation |
| Unit Testing | Mandatory suites passed |
| Integration | Mandatory services and tests verified |
| Regression | Existing functionality preserved |
| Frontend | Tests, lint, and build successful |
| Browser Testing | Required user journeys passed |
| Accessibility | Configured accessibility checks passed |
| Security | Dependency and Trivy policy passed |
| Container Build | Application images created |
| Container Smoke | API, frontend, and workers verified |
| Publication | Main branch and release authorization verified |

```mermaid
flowchart TD
    A[Source Code Change] --> B[Automated Testing]
    B --> C{Tests Passed?}

    C -->|No| D[Block Build]
    C -->|Yes| E[Security Scanning]

    E --> F{Security Policy Passed?}
    F -->|No| D
    F -->|Yes| G[Docker Build and Smoke Tests]

    G --> H{Containers Verified?}
    H -->|No| D
    H -->|Yes| I{Publication Authorized?}

    I -->|No| J[Verification Complete]
    I -->|Yes| K[Publish Docker Images]
```

Publication remains disabled by default.

---

## 19. Cloud Deployment Acceptance Criteria

Docker Hub publication does not establish public deployment readiness.

Before deploying the application through Vercel and Render:

- Complete the reviewed MongoDB Atlas index migration if still required.
- Verify production database configuration.
- Configure hosted Redis cache and queue infrastructure.
- Ensure all three BullMQ workers have persistent execution.
- Configure Cloudinary server-side credentials.
- Configure the hosted frontend API base URL.
- Verify backend CORS configuration.
- Verify public HTTPS connectivity.
- Execute smoke tests against the deployed application.
- Complete manual microphone and speaker verification.
- Review the latest dependency and image security reports.
- Confirm monitoring and troubleshooting access.

Optional Atlas Vector Search must remain disabled until its live compatibility has been validated.

Automated production deployment is outside the current Jenkins implementation.

---

## 20. Testing Schedules and Triggers

| Trigger | Required Testing |
|---|---|
| New feature | Unit and relevant integration tests |
| Bug fix | Targeted retest and regression testing |
| Backend changes | Backend unit, integration, and regression tests |
| UI changes | Frontend, browser, accessibility, and visual tests |
| Dependency upgrade | Regression, integration, and security tests |
| Dockerfile change | Image build, container scan, and smoke tests |
| GitHub main branch update | Jenkins verification pipeline |
| Release preparation | Strict CI, security review, and relevant manual tests |
| Cloud deployment | Hosted smoke tests and production configuration checks |

Jenkins uses SCM polling to detect repository changes approximately every five minutes while the infrastructure is running.

---

## 21. Testing Responsibilities

| Responsibility | Assignment |
|---|---|
| Test Planning | Project maintainer |
| Test Case Design | Project maintainer |
| Unit Test Maintenance | Development and QA |
| Integration Test Maintenance | Development and QA |
| Defect Resolution | Development |
| Automated Pipeline Execution | Jenkins |
| Security Scanning | Jenkins and maintainer review |
| Manual Verification | Project maintainer |
| Release Authorization | Repository owner |
| Test Documentation | Project maintainer |

For the current independently maintained project, the project maintainer assumes multiple software development, QA, and DevOps responsibilities.

---

## 22. Test Deliverables

The testing process produces:

- Master test plan.
- Test case matrix.
- Automated test source code.
- Test execution results.
- JUnit XML reports.
- Playwright HTML reports.
- Code coverage reports.
- Security vulnerability reports.
- Performance benchmark reports.
- Screenshots and failure traces.
- Defect reports.
- Docker image metadata.
- Release verification evidence.

### Documentation References

| Document | Purpose |
|---|---|
| [TESTING.md](TESTING.md) | Testing commands and execution guide |
| [TEST_PLAN.md](TEST_PLAN.md) | Testing strategy and acceptance criteria |
| [TEST_CASES.md](TEST_CASES.md) | Detailed test scenario matrix |
| [TEST_REPORT.md](TEST_REPORT.md) | Historical execution outcomes and known limitations |
| [CICD.md](CICD.md) | Automated pipeline and release process |

Test plans define intended verification; test reports establish which checks were actually executed.

---

## 23. Test Suspension and Resumption Criteria

Testing should be suspended when:

- Critical defects prevent meaningful execution.
- The test environment becomes unavailable.
- Test infrastructure cannot be isolated safely.
- Required credentials are invalid.
- A dependency failure prevents valid test execution.
- Production data could be unintentionally modified.
- Significant security incidents are detected.

Testing resumes after:

- The blocking issue is resolved.
- Test environment availability is restored.
- Data integrity and isolation are confirmed.
- Affected tests are rerun.
- Relevant regression tests are executed.

---

## 24. Continuous Quality Improvement

Future testing improvements may include:

- Increased backend and frontend coverage.
- Automated coverage thresholds.
- Cross-browser testing with Firefox and WebKit.
- Expanded live-service integration tests.
- Cloud deployment smoke tests.
- Distributed performance testing.
- Queue throughput benchmarking.
- Fault injection and resilience testing.
- Live Atlas Vector Search integration testing.
- More comprehensive accessibility evaluation.
- Periodic security vulnerability rescanning.

These are proposed improvements and are not represented as completed functionality.

---

## 25. Conclusion

The ASAP AI Interviewer testing strategy combines deterministic automation, isolated integration environments, browser testing, manual verification, and security quality gates.

The implemented testing architecture supports reliable application development and controlled Docker image publication through Jenkins.

Quality assurance remains an ongoing engineering process, with each application change evaluated against functional requirements, security expectations, and release acceptance criteria.

---

Maintained by [Aryan Kumar](https://github.com/aryansingh0059).