# ASAP AI Interviewer — Phase 9 CI/CD Architecture & Operations Guide

This document describes the automated Jenkins CI/CD pipeline (`Jenkinsfile`), isolated DooD test architecture, security quality gates, and opt-in Docker Hub publishing workflow.

---

## 1. Topology Overview

| Component | Name | Host / Network | Role |
|---|---|---|---|
| **Jenkins Controller** | `asap-jenkins` | `127.0.0.1:8080`, `jenkins-network` (`jenkins_home`) | Orchestration, UI, credentials store, **0 executors**, **NO Docker socket** |
| **Dedicated Build Agent** | `asap-ci-agent` | `jenkins-network` (`jenkins_agent_workspace`) | Inbound WebSocket agent (`uid=1000(jenkins)`), Node 24.10.0, Playwright Chromium 1.66.0, Trivy 0.77.0, DooD socket (`DOCKER_GID`) |
| **Per-Build Test Network** | `asap-ci-net-${BUILD_NUMBER}` | Isolated Docker bridge | Hosts ephemeral CI Redis cache + `noeviction` queue containers with zero host port exposure |
| **Per-Build Smoke Network** | `asap-ci-smoke-net-${BUILD_NUMBER}` | Isolated Docker bridge | Hosts ephemeral `mongo:7`, cache/queue Redis, CI backend, 3 BullMQ workers, and Nginx frontend |
| **Application Stack** | `asap-ai-*` (`7` containers) | `ai-interviewer_asap-edge` / `asap-internal` | Untouched live local stack on `:3000` / `:8000` |

---

## 2. Declarative Pipeline Stages (`Jenkinsfile`)

`ASAP-CICD` executes strictly on `agent { label 'asap-docker-agent' }` with `disableConcurrentBuilds()`, `30m` timeout, timestamped logs, build retention (`15` logs / `10` artifact builds), and SCM polling (`H/5 * * * *`):

1. **Checkout Source Code:** Cleans workspace and checks out trusted `origin/main` commit, exporting `GIT_SHA`, `SHORT_SHA`, and traceable `CI_IMAGE_TAG=ci-${BUILD_NUMBER}-${SHORT_SHA}`.
2. **Verify Environment:** Confirms non-root `uid=1000`, Node 24, npm, Docker CLI/Compose daemon access, Trivy CLI, and verifies zero `.env` files are tracked in Git.
3. **Install Dependencies & Playwright Smoke:** Runs `npm ci` across root, `backend`, and `frontend/interview-prep-ai`, then verifies headless Chromium launches cleanly using cached `/ms-playwright`.
4. **Start Isolated Test Infrastructure:** Creates `asap-ci-net-${BUILD_NUMBER}`, launches ephemeral `redis:7-alpine` cache + `noeviction` queue containers, and connects `asap-ci-agent` to that bridge network.
5. **Strict CI Gate:** Runs `npm run test:ci:strict` (`7/7` stages with `REQUIRE_REDIS_INTEGRATION=true`, `TEST_REDIS_URL`, `TEST_QUEUE_REDIS_URL`, `CI_ENFORCE_AUDIT_POLICY=true`) plus `npm --prefix frontend/interview-prep-ai run test:regression`. Ordinary CI keeps `RUN_LIVE_AI_TESTS=false` and `RUN_LIVE_CLOUDINARY_TESTS=false` (zero API quota cost).
6. **Playwright E2E & Accessibility:** Runs `npm run test:e2e` and `npm run test:a11y` against the isolated mock server & Vite test server (`127.0.0.1:8002` / `4174`). *(Windows visual baselines `*-win32.png` in `e2e/visual.spec.mjs-snapshots/` are preserved untouched and never overwritten on Linux.)*
7. **Coverage & Filesystem Security Scan:** Generates backend/frontend coverage (`npm run test:coverage`) and scans source/lockfiles with `trivy fs --scanners vuln,secret --severity HIGH,CRITICAL --ignore-unfixed --ignorefile jenkins/.trivyignore --exit-code 1`.
8. **Build & Scan Docker Images:** Runs only after Stages 1–7 pass. Builds `asap-ai-backend` and `asap-ai-frontend` with OCI metadata labels and scans both images via `trivy image --exit-code 1`.
9. **Isolated Container Smoke Tests:** Starts an ephemeral 8-container verification stack (`mongo:7`, cache Redis, `noeviction` queue Redis, CI backend, `resume-worker`, `question-worker`, `report-worker`, Nginx frontend), verifies `/health`, `/healthz`, non-root UIDs, and BullMQ `/tmp/worker-heartbeat` freshness, then destroys all smoke containers cleanly.
10. **Publish Docker Images (Opt-In):** Runs only when `PUBLISH_IMAGES=true` on `main`, binding `dockerhub-credentials` inside a temporary `DOCKER_CONFIG`, logging in via `--password-stdin`, pushing `${CI_IMAGE_TAG}` (and optional validated `RELEASE_TAG`), and recording `RepoDigests` to `reports/published-images.json`.

---

## 3. GitHub Integration & SCM Polling (`ASAP-CICD`)

Jenkins runs locally on Windows Docker Desktop without public exposure (no ngrok/Cloudflare Tunnel). Because local Jenkins cannot receive public GitHub webhooks directly, automatic change detection uses SCM polling (`H/5 * * * *`):

1. Ensure `Jenkinsfile` is committed and pushed to `https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git` (`main`).
2. In Jenkins -> `ASAP-CICD` -> **Configure**:
   - Under **Triggers**: check **Poll SCM** (`H/5 * * * *`) *(auto-synced on first SCM run from `Jenkinsfile`)*.
   - Under **Pipeline**:
     - Definition: **Pipeline script from SCM**
     - SCM: **Git**
     - Repository URL: `https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git`
     - Credentials: `- none -` (public repo unauthenticated checkout; use Jenkins credentials if repo becomes private)
     - Branch Specifier: `*/main`
     - Script Path: `Jenkinsfile`
   - Click **Save**.
3. Docker Desktop and both `asap-jenkins` / `asap-ci-agent` containers must remain running for scheduled 5-minute polling to detect new `main` commits.

---

## 4. Docker Hub Repository & `dockerhub-credentials` Setup

1. Create two repositories on Docker Hub under your namespace (`aryan172005`):
   - `asap-ai-backend`
   - `asap-ai-frontend`
2. Create a scoped Docker Hub **Access Token** (Read & Write scope; never store your account password in Jenkins).
3. In Jenkins -> **Manage Jenkins > Credentials > System > Global credentials > Add Credentials**:
   - Kind: **Username with password**
   - Scope: **Global**
   - Username: your Docker Hub username (e.g., `aryan172005`)
   - Password: the scoped Docker Hub Access Token
   - ID: `dockerhub-credentials`
   - Description: `Docker Hub scoped push token for ASAP AI Interviewer`
4. Keep `PUBLISH_IMAGES=false` during routine CI checks; trigger **Build with Parameters** -> `PUBLISH_IMAGES=true` only after approval to publish verified images.

---

## 5. Security Policy & Exception Governance

- **npm Audit Gate (`scripts/security-audit.mjs --ci-policy`):** Evaluates live `npm audit --omit=dev` against `jenkins/security-allowlist.json` (`expiresAt: 2027-03-31`). Fails CI immediately on audit connectivity loss, expired exceptions, or any **new** High/Critical advisory.
- **Trivy Policy Gate (`scripts/trivy-policy-check.mjs`):** Evaluates filesystem lockfile/secret scans (`--scope fs`) and container image scans (`--scope image`) separately against `jenkins/security-allowlist.json` (`expiresAt: 2027-03-31`), surfaces unfixed upstream OS CVEs explicitly via `--unfixed` rather than hiding them, and generates `reports/security-combined-summary.json` (`--combine`). Fails CI immediately on any leaked secret, expired exception, unapproved fixable High/Critical CVE, or **any unapproved unfixed `CRITICAL` CVE**.
- **Explicit Release Authorization & Clean Baseline:** In `jenkins/security-allowlist.json` (`policyVersion: "3.1.0"`, `expiresAt: 2027-03-31`), all previous MongoDB driver exceptions remain removed (`approvedAdvisories: {}`, `approvedTrivyCves: {}`, `0` fixable High/Critical Trivy findings across lockfiles and images, `0` High/Critical `npm audit --omit=dev` findings). Following Jenkins `ASAP-CICD` Build #7 (`1b63f86`) verification, `userApprovedForPublish` is explicitly set to `true` **strictly for the documented `47` unfixed Debian `13.8` OS High CVEs (`12` unique CVEs, `0` Critical) and `3` frontend moderate findings**. Any new High/Critical advisory, fixable CVE, unfixed Critical CVE, secret, or expired review still fails CI and blocks publishing; `PUBLISH_IMAGES` stays `false` by default unless explicitly opted in during **Build with Parameters**.
- **`--force` Prohibition:** Automated jobs never run `npm audit fix --force`.

---

## 6. Jenkins Reports & Artifacts

Published automatically in `post { always }`:
- **JUnit Test Results:** `reports/ci-junit.xml` and `reports/playwright-junit.xml`
- **Archived Reports & Failure Evidence:** `reports/**/*` (coverage summary, Playwright HTML, security JSONs, Trivy JSONs, image build/publish metadata) and `test-results/**/*` (Playwright failure screenshots/traces). No `.env` files, API keys, private resumes, or user transcripts are archived.

---

## 7. Troubleshooting

| Symptom | Cause | Resolution |
|---|---|---|
| `docker info` permission denied on agent | `DOCKER_GID` mismatch between `/var/run/docker.sock` and `group_add` | Check `docker run --rm -v /var/run/docker.sock:/var/run/docker.sock redis:7-alpine stat -c '%g' /var/run/docker.sock`, set `DOCKER_GID` in `jenkins/.env`, and recreate `jenkins-agent`. |
| Mandatory Redis integration test skipped/failed | Agent container not attached to `asap-ci-net-*` or `TEST_REDIS_URL` unset | Verify Stage 4 attached `$(cat /etc/hostname)` to `asap-ci-net-${BUILD_NUMBER}` and Stage 5 exported `TEST_REDIS_URL` / `TEST_QUEUE_REDIS_URL`. |
| Security policy gate failed | Expired `2027-03-31` allowlist or newly disclosed High/Critical CVE | Inspect `reports/security-report.json` or `reports/trivy-*.json`, patch safely, or document/approve reviewed exception cleanly. |
| `PUBLISH_IMAGES` skipped or failed | Not on `main`, or missing `dockerhub-credentials` | Confirm branch is `*/main` and credential ID `dockerhub-credentials` exists in Jenkins Global store. |
