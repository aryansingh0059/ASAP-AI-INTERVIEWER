# CI/CD Architecture & Operations Guide

## 1. Overview

ASAP AI Interviewer implements a self-hosted CI/CD pipeline using Jenkins, Docker, GitHub, and Docker Hub.

The pipeline automates source code validation, dependency installation, unit testing, integration testing, regression testing, browser automation, accessibility checks, security scanning, container builds, and controlled Docker image publication.

The CI/CD infrastructure runs locally using Docker Desktop and does not require AWS or dedicated cloud infrastructure.

### Objectives

- Detect defects before releasing application changes.
- Maintain reproducible application builds.
- Prevent vulnerable or unverified images from being published.
- Isolate testing infrastructure from application data.
- Maintain traceability between Git commits and Docker images.
- Support future cloud deployment without changing the core CI/CD architecture.

---

## 2. CI/CD Architecture

```mermaid
flowchart TD
    A[Developer] --> B[GitHub Repository]
    B -->|SCM Polling| C[Jenkins Controller]
    C -->|WebSocket| D[Dedicated Jenkins Agent]

    D --> E[Dependency Installation]
    E --> F[Isolated Test Infrastructure]
    F --> G[Automated Testing]
    G --> H[Security Scanning]
    H --> I[Docker Image Builds]
    I --> J[Container Smoke Tests]

    J --> K{All Quality Gates Passed?}

    K -->|No| L[Build Failed]
    K -->|Yes| M{Publication Authorized?}

    M -->|No| N[Verification Build Completed]
    M -->|Yes| O[Docker Hub]

    O -.-> P[Future Render Deployment]
    B -.-> Q[Future Vercel Deployment]
```

Docker Hub publication and cloud deployment are separate operations.

---

## 3. Infrastructure Components

| Component | Technology / Configuration |
|---|---|
| Source Control | Git and GitHub |
| CI/CD Orchestrator | Jenkins |
| Controller Container | `asap-jenkins` |
| Controller Image | `jenkins/jenkins:lts-jdk21` |
| Agent Container | `asap-jenkins-agent` |
| Jenkins Node | `asap-ci-agent` |
| Agent Label | `asap-docker-agent` |
| Agent Image | `asap/jenkins-agent:1.1` |
| Application Runtime | Node.js 24 |
| Container Engine | Docker |
| Container Orchestration | Docker Compose |
| Browser Automation | Playwright |
| Frontend Testing | Vitest and React Testing Library |
| Backend Testing | Node.js Test Runner |
| Accessibility Testing | Axe |
| Security Scanning | Trivy and npm audit |
| Test Database | MongoMemoryServer and isolated MongoDB |
| Queue Infrastructure | Redis and BullMQ |
| Container Registry | Docker Hub |

---

## 4. Jenkins Controller and Agent Architecture

### Jenkins Controller

The Jenkins controller handles:

- Pipeline scheduling.
- Build orchestration.
- SCM polling.
- Credentials management.
- Build history.
- Test reports.
- Archived artifacts.

Configuration:

- URL: `http://localhost:8080`
- Container: `asap-jenkins`
- Persistent volume: `jenkins_home`
- Built-in executors: `0`
- Docker socket access: Disabled.

### Dedicated Jenkins Agent

The dedicated agent executes application builds, automated tests, Docker commands, and security scans.

Configuration:

- Container: `asap-jenkins-agent`
- Node name: `asap-ci-agent`
- Label: `asap-docker-agent`
- Executors: `1`
- Connection: Inbound WebSocket
- Runtime user: Non-root Jenkins user (`UID 1000`)

Installed tools include:

- Java 21
- Node.js 24
- npm
- Git
- Docker CLI
- Docker Compose
- Trivy
- Playwright Chromium
- MongoMemoryServer runtime dependencies

The agent maintains persistent workspace and cache volumes to reduce repeated setup and dependency download overhead.

### Docker-outside-of-Docker

The Jenkins agent communicates with the Docker Desktop engine through the mounted Docker socket:

```text
/var/run/docker.sock
```

This avoids running a separate Docker daemon inside Jenkins.

Docker socket access provides extensive control over the host Docker engine. The dedicated agent must therefore execute only trusted repository code.

---

## 5. Jenkins Job Configuration

| Setting | Value |
|---|---|
| Job Name | `ASAP-CICD` |
| Job Type | Declarative Pipeline |
| Pipeline Definition | Pipeline script from SCM |
| SCM | Git |
| Repository | `https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git` |
| Branch | `*/main` |
| Script Path | `Jenkinsfile` |
| Agent Label | `asap-docker-agent` |
| SCM Polling | `H/5 * * * *` |
| Concurrent Builds | Disabled |
| Build Timeout | 30 minutes |
| Retained Builds | 15 |
| Retained Artifact Builds | 10 |

SCM polling checks for new repository changes approximately every five minutes.

Docker Desktop, the Jenkins controller, and the Jenkins agent must be running for automatic build execution.

---

## 6. Pipeline Stages

The pipeline is implemented in the root [Jenkinsfile](../Jenkinsfile).

| Stage | Name | Responsibility |
|---|---|---|
| 1 | Checkout Source Code | Retrieve repository code and capture SCM metadata |
| 2 | Verify Environment | Validate required build tools and environment |
| 3 | Install Dependencies & Playwright Smoke | Reproducible dependency installation and browser verification |
| 4 | Start Isolated Test Infrastructure | Start dedicated Redis test containers |
| 5 | Strict CI Gate | Execute mandatory backend and frontend test suites |
| 6 | Playwright E2E & Accessibility | Validate user journeys and accessibility |
| 7 | Coverage & Filesystem Security Scan | Generate coverage and scan dependencies and secrets |
| 8 | Build & Scan Docker Images | Build application images and inspect vulnerabilities |
| 9 | Isolated Container Smoke Tests | Verify application and worker container startup |
| 10 | Publish Docker Images (Opt-In) | Publish authorized images to Docker Hub |
| Post Actions | Reporting & Cleanup | Archive evidence and remove temporary CI resources |

### Stage 1 — Source Checkout

The pipeline cleans its workspace and retrieves source code from GitHub.

It captures:

- Full Git commit SHA.
- Short Git commit SHA.
- SCM branch metadata.
- Repository URL.
- Build timestamp.
- Docker image tag.

The traceable Docker image tag follows this format:

```text
ci-<BUILD_NUMBER>-<SHORT_SHA>
```

Example:

```text
ci-19-a1b2c3d
```

The above commit SHA is illustrative.

### Stage 2 — Environment Verification

Verifies:

- Node.js and npm availability.
- Docker engine connectivity.
- Docker Compose availability.
- Trivy installation.
- Expected repository environment.

### Stage 3 — Dependency Installation

Uses lockfile-based dependency installation:

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend/interview-prep-ai ci
```

A lightweight Chromium smoke test confirms that Playwright can launch its browser inside the Linux Jenkins agent.

### Stage 4 — Isolated Test Infrastructure

A dedicated network is created for each Jenkins build:

```text
asap-ci-net-<BUILD_NUMBER>
```

The pipeline creates temporary Redis containers for:

1. Application caching.
2. BullMQ job queues.

The queue Redis instance uses:

```text
maxmemory-policy noeviction
```

The containers do not expose Redis ports to the host.

### Stage 5 — Strict CI Gate

Executes:

```bash
npm run test:ci:strict
npm --prefix frontend/interview-prep-ai run test:regression
```

Mandatory verification includes:

- Backend unit tests.
- HTTP integration tests.
- Backend regression tests.
- Redis cache integration.
- BullMQ worker recovery.
- Frontend component tests.
- Frontend regression tests.
- ESLint validation.
- Production frontend build.
- Dependency security policy checks.

Mandatory integration test skips are treated as CI failures.

### Stage 6 — Browser and Accessibility Testing

Executes:

```bash
npm run test:e2e
npm run test:a11y
```

Validates application workflows, navigation, authentication, interview interactions, report handling, and automated accessibility checks.

Visual snapshot testing is available separately. Windows-specific snapshots are not automatically replaced by Linux Jenkins builds.

### Stage 7 — Coverage and Filesystem Scanning

Executes:

```bash
npm run test:coverage
```

Trivy scans the backend and frontend dependency lockfiles and performs a repository secret scan with configured exclusions.

Raw vulnerability reports and policy summaries are retained as build evidence.

### Stage 8 — Container Build and Security Scan

Builds:

- Backend API and worker runtime image.
- Frontend Nginx runtime image.

Each image includes OCI metadata for:

- Source repository.
- Git revision.
- Build timestamp.
- Image version.

Trivy scans both images and generates fixable and unfiltered vulnerability reports.

### Stage 9 — Isolated Container Smoke Tests

Creates a separate Docker network:

```text
asap-ci-smoke-net-<BUILD_NUMBER>
```

The smoke environment contains eight temporary containers:

1. MongoDB.
2. Redis cache.
3. Redis queue.
4. Backend API.
5. Resume processing worker.
6. Question generation worker.
7. Report generation worker.
8. Frontend.

Verification includes:

- Backend `/health` endpoint.
- Frontend `/healthz` endpoint.
- MongoDB connectivity.
- Non-root application execution.
- All three worker heartbeat files.

Worker heartbeat verification detects basic startup and liveness problems. Full job-processing behavior is covered separately by integration tests.

The smoke environment does not require production Atlas credentials.

### Stage 10 — Controlled Docker Hub Publication

Docker Hub publication is explicitly opt-in.

The stage runs only when:

```text
PUBLISH_IMAGES=true
```

It also requires successful tests, security gates, verified branch metadata, and repository owner authorization.

---

## 7. Pipeline Parameters

| Parameter | Default | Purpose |
|---|---|---|
| `PUBLISH_IMAGES` | `false` | Enables Docker Hub publication |
| `DOCKERHUB_NAMESPACE` | `aryan172005` | Docker Hub repository namespace |
| `RELEASE_TAG` | Empty | Optional release alias such as `v1.0.0` |

### Verification Build

Use:

```text
PUBLISH_IMAGES = false
```

The pipeline builds and tests the application but does not publish images.

### Publication Build

Use:

```text
PUBLISH_IMAGES = true
DOCKERHUB_NAMESPACE = aryan172005
RELEASE_TAG = v1.0.0
```

Only provide a release tag when intentionally creating that release.

---

## 8. Security Quality Gates

Security policy is implemented using:

- [security-audit.mjs](../scripts/security-audit.mjs)
- [trivy-policy-check.mjs](../scripts/trivy-policy-check.mjs)
- [security-allowlist.json](../jenkins/security-allowlist.json)
- [Jenkinsfile](../Jenkinsfile)

The pipeline distinguishes between:

- Fixable vulnerabilities.
- Unfixed vulnerabilities.
- Approved security exceptions.
- Unapproved security findings.
- Expired exceptions.
- Detected secrets.

Publication is blocked when mandatory security checks fail.

Unfixed critical vulnerabilities require appropriate policy handling and are not silently ignored.

Unfixed high-severity vulnerabilities remain visible in the security reports and must be reviewed before release.

### Reviewed Security Baseline

The security remediation and MongoDB driver migration established the following reviewed baseline:

| Security Metric | Result |
|---|---:|
| Backend production npm audit vulnerabilities | 0 |
| Frontend critical vulnerabilities | 0 |
| Frontend high vulnerabilities | 0 |
| Frontend moderate vulnerabilities | 3 |
| Trivy filesystem high/critical findings | 0 |
| Fixable backend image high/critical findings | 0 |
| Frontend image high/critical findings | 0 |
| Detected secrets in configured scans | 0 |
| Unfixed backend OS critical findings | 0 |
| Unfixed backend OS high findings | 47 |

The remaining unfixed high-severity findings correspond to 12 distinct Debian OS CVEs in the reviewed scan.

These results are a historical security baseline, not a guarantee that future builds contain no vulnerabilities.

Every release must be evaluated against its latest security reports.

### Dependency Security Remediation

Completed improvements include:

- Upgraded Mongoose from version 8 to version 9.
- Migrated MongoDB dependencies to version 7.
- Upgraded LangGraph MongoDB checkpointer.
- Replaced the legacy LangChain MongoDB vector adapter.
- Upgraded Cloudinary SDK.
- Migrated to Multer 2.
- Removed unused upload dependencies.
- Updated backend and frontend container base images.
- Removed unnecessary backend runtime package managers.
- Cleared resolved MongoDB security exceptions.

Recommended maintenance includes regular dependency reviews, refreshed base-image builds, and Trivy rescans.

Automated `npm audit fix --force` is intentionally avoided.

---

## 9. Secure Publishing Guard

Publication verification is implemented separately in:

[scripts/verify-publish-target.cjs](../scripts/verify-publish-target.cjs)

The publishing guard verifies:

- The build targets the `main` branch.
- SCM branch metadata is present and valid.
- Commit metadata matches the checked-out revision.
- The Git origin points to the expected repository.
- The checked-out revision matches the current remote `main` revision.
- The build is not a pull request build.

Accepted main branch references:

```text
main
origin/main
refs/heads/main
refs/remotes/origin/main
```

The guard rejects feature branches, stale revisions, conflicting metadata, and unexpected repositories.

The guard was extracted from the Jenkinsfile into a standalone Node.js script to avoid Groovy and JavaScript escaping conflicts and improve automated testability.

---

## 10. Docker Hub Authentication

Docker Hub authentication uses Jenkins Credentials Binding.

Credential configuration:

| Field | Value |
|---|---|
| Credential Type | Username with password |
| Credential ID | `dockerhub-credentials` |
| Username | `aryan172005` |
| Password | Docker Hub access token |

The access token must be stored only in Jenkins Credentials.

The publication stage uses:

- Credential injection.
- `docker login --password-stdin`.
- Temporary Docker configuration storage.
- Automatic authentication cleanup.

Never commit Docker Hub tokens, Jenkins agent secrets, application API keys, or `.env` files.

---

## 11. Published Docker Images

### Backend

[Docker Hub — asap-ai-backend](https://hub.docker.com/r/aryan172005/asap-ai-backend)

```text
aryan172005/asap-ai-backend
```

The backend image provides the Express API runtime and can also execute the three BullMQ workers using different startup commands.

### Frontend

[Docker Hub — asap-ai-frontend](https://hub.docker.com/r/aryan172005/asap-ai-frontend)

```text
aryan172005/asap-ai-frontend
```

The frontend image contains the compiled React application served through Nginx.

### Image Tags and Digests

Build-specific tags follow:

```text
ci-<BUILD_NUMBER>-<SHORT_SHA>
```

Optional release aliases can also be published.

For immutable deployment references, use image digests rather than relying exclusively on mutable tags.

Exact published tags and digests are recorded in:

```text
reports/published-images.json
```

### Frontend Deployment Configuration

The Jenkins-built frontend currently uses:

```text
VITE_API_URL=http://localhost:8000
```

This configuration is intended for local verification.

For a publicly hosted frontend, build the application with the actual hosted backend URL. Vite environment variables are incorporated during the frontend build process.

---

## 12. Release Authorization

Release authorization is stored in:

```text
jenkins/security-allowlist.json
```

The reviewed configuration contains:

```json
{
  "policyVersion": "3.1.0",
  "userApprovedForPublish": true,
  "approvedAdvisories": {},
  "approvedTrivyCves": {},
  "expiresAt": "2027-03-31"
}
```

This excerpt represents the reviewed authorization baseline.

Repository-level publication authorization does not replace security review of subsequent builds.

Automatic SCM-triggered builds retain:

```text
PUBLISH_IMAGES=false
```

This prevents ordinary source code changes from automatically publishing Docker images.

---

## 13. Build Reports and Artifacts

Jenkins archives available test results, security reports, and image metadata.

| Artifact | Purpose |
|---|---|
| `reports/ci-junit.xml` | CI test results |
| `reports/playwright-junit.xml` | Browser test results |
| `reports/security-report.json` | Dependency security results |
| `reports/trivy-fs-report.json` | Backend filesystem scan |
| `reports/trivy-fs-frontend-report.json` | Frontend filesystem scan |
| `reports/trivy-secrets-report.json` | Secret scanning results |
| `reports/trivy-backend-image.json` | Backend image scan |
| `reports/trivy-frontend-image.json` | Frontend image scan |
| `reports/trivy-fs-policy-summary.json` | Filesystem security policy results |
| `reports/trivy-image-policy-summary.json` | Image security policy results |
| `reports/security-combined-summary.json` | Combined security evaluation |
| `reports/docker-build-metadata.json` | Built image metadata |
| `reports/published-images.json` | Published image tags and digests |

Additional unfiltered vulnerability reports are retained for reviewing unfixed findings.

Access archived artifacts through the corresponding Jenkins build page.

---

## 14. Operating Jenkins Locally

### Start Jenkins

Ensure Docker Desktop is running.

```powershell
docker start asap-jenkins
docker start asap-jenkins-agent
```

### Open Jenkins

```text
http://localhost:8080
```

### Verify Agent Connectivity

```powershell
docker logs --tail 30 asap-jenkins-agent
```

Expected connection messages:

```text
WebSocket connection open
Connected
```

### Verify Agent Tools

```powershell
docker exec asap-jenkins-agent node --version
docker exec asap-jenkins-agent docker --version
docker exec asap-jenkins-agent docker compose version
docker exec asap-jenkins-agent trivy --version
docker exec asap-jenkins-agent docker info
```

### Trigger a Verification Build

1. Open Jenkins.
2. Select `ASAP-CICD`.
3. Select **Build with Parameters**.
4. Leave `PUBLISH_IMAGES` unchecked.
5. Start the build.
6. Review stage results and archived security reports.

### Trigger a Publication Build

1. Review the latest successful verification build.
2. Confirm release authorization.
3. Open `ASAP-CICD`.
4. Select **Build with Parameters**.
5. Enable `PUBLISH_IMAGES`.
6. Optionally provide a release tag.
7. Start the build.
8. Verify Docker Hub publication and archived digests.

### Stop Jenkins

```powershell
docker stop asap-jenkins-agent
docker stop asap-jenkins
```

Stopping Jenkins does not require stopping the application containers.

---

## 15. Jenkinsfile Validation

Before committing Jenkinsfile modifications, validate its Declarative Pipeline syntax against the running Jenkins controller.

PowerShell:

```powershell
curl.exe -X POST --user aryan `
  -F "jenkinsfile=<Jenkinsfile" `
  "http://localhost:8080/pipeline-model-converter/validate"
```

Use an authorized Jenkins account and API token when prompted.

Expected result:

```text
Jenkinsfile successfully validated.
```

Syntax validation does not replace runtime or integration testing.

---

## 16. Troubleshooting

| Issue | Possible Cause | Resolution |
|---|---|---|
| Build remains queued | Agent offline | Start agent and verify WebSocket connection |
| Docker daemon unavailable | Docker Desktop stopped or socket inaccessible | Verify engine and socket configuration |
| Agent handshake error | Incorrect internal URL, node name, or secret | Verify Jenkins agent configuration |
| Redis integration skipped | Temporary Redis infrastructure unavailable | Verify isolated Redis containers and network |
| Playwright fails to launch | Missing browser binaries or runtime libraries | Rebuild the dedicated agent image |
| Jenkinsfile compilation fails | Groovy syntax or escaping error | Run Declarative Pipeline validation |
| Publishing branch guard fails | Missing or conflicting SCM metadata | Verify checkout metadata and remote revision |
| Docker Hub authentication fails | Invalid or expired access token | Update Jenkins credentials |
| Security gate fails | Unapproved vulnerability or secret detected | Investigate reports and remediate findings |
| SCM polling does not trigger | Jenkins unavailable or no new commit | Verify services, polling configuration, and Git history |

Do not bypass security gates to force a successful build.

---

## 17. Resource Cleanup

The Jenkins pipeline performs cleanup through its `post { always }` block.

Cleanup targets build-specific:

- Redis test containers.
- MongoDB smoke-test containers.
- Backend and frontend smoke containers.
- BullMQ smoke workers.
- Temporary Docker networks.

Existing application containers and persistent application volumes are preserved.

Build images and Docker caches may remain for subsequent builds and local inspection.

Avoid indiscriminate cleanup commands that could remove unrelated application data or Jenkins configuration.

---

## 18. Release Milestone

### Jenkins Build #19

The project successfully completed its Docker Hub publication pipeline.

| Verification | Status |
|---|---|
| Source Checkout | Passed |
| Environment Verification | Passed |
| Dependency Installation | Passed |
| Isolated Test Infrastructure | Passed |
| Strict CI Gate | Passed |
| Playwright E2E & Accessibility | Passed |
| Coverage & Security Scanning | Passed |
| Docker Image Build & Scan | Passed |
| Container Smoke Tests | Passed |
| Docker Hub Publication | Passed |
| Post Actions | Passed |

Observed execution time: approximately 7 minutes.

Both backend and frontend Docker images were successfully published to Docker Hub.

This milestone validates the complete CI workflow and controlled image publication process.

---

## 19. Deployment Status and Remaining Work

| Component | Status |
|---|---|
| Local Docker application stack | Completed |
| Automated testing infrastructure | Completed |
| Jenkins controller and agent | Completed |
| Jenkins CI pipeline | Completed |
| Security remediation | Completed for reviewed fixable high/critical findings |
| Docker Hub publication | Completed |
| Vercel frontend deployment | Planned |
| Render backend deployment | Planned |
| Hosted Redis and worker infrastructure | Pending |
| Atlas partial-index migration | Pending approval |
| Physical microphone and speaker verification | Pending manual verification |
| Live Atlas vector search verification | Pending before enabling vector retrieval |
| Automated cloud deployment | Future enhancement |

The current pipeline provides continuous integration and controlled artifact delivery.

Automatic production deployment is not yet enabled.

---

## 20. Related Documentation

- [Project README](../README.md)
- [Setup Guide](../SETUP.md)
- [Docker Deployment Guide](DOCKER_DEPLOYMENT.md)
- [Testing Guide](TESTING.md)
- [Test Report](TEST_REPORT.md)
- [Jenkins Infrastructure Setup](../jenkins/README.md)
- [Jenkins Pipeline](../Jenkinsfile)

---

Maintained by [Aryan Kumar](https://github.com/aryansingh0059).