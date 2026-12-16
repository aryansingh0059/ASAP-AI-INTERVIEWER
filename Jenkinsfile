pipeline {
  agent {
    label 'asap-docker-agent'
  }

  options {
    disableConcurrentBuilds()
    skipDefaultCheckout(true)
    timeout(time: 30, unit: 'MINUTES')
    timestamps()
    buildDiscarder(logRotator(numToKeepStr: '15', artifactNumToKeepStr: '10'))
  }

  triggers {
    pollSCM('H/5 * * * *')
  }

  parameters {
    booleanParam(
      name: 'PUBLISH_IMAGES',
      defaultValue: false,
      description: 'Opt-in gate: publish verified Docker images to Docker Hub (main branch only)'
    )
    string(
      name: 'DOCKERHUB_NAMESPACE',
      defaultValue: 'aryan172005',
      description: 'Docker Hub namespace for asap-ai-backend and asap-ai-frontend'
    )
    string(
      name: 'RELEASE_TAG',
      defaultValue: '',
      description: 'Optional traceable release tag alias (e.g. v1.0.0) when PUBLISH_IMAGES is true'
    )
  }

  environment {
    CI = 'true'
    RUN_LIVE_AI_TESTS = 'false'
    RUN_LIVE_CLOUDINARY_TESTS = 'false'
    CI_ENFORCE_AUDIT_POLICY = 'true'
    PLAYWRIGHT_BROWSERS_PATH = '/ms-playwright'
    TRIVY_CACHE_DIR = '/home/jenkins/.cache/trivy'
    MONGOMS_DOWNLOAD_DIR = '/home/jenkins/.cache/mongodb-memory-server'

    CI_TEST_NET = "asap-ci-net-${env.BUILD_NUMBER}"
    CI_CACHE_REDIS = "asap-ci-redis-cache-${env.BUILD_NUMBER}"
    CI_QUEUE_REDIS = "asap-ci-redis-queue-${env.BUILD_NUMBER}"

    CI_SMOKE_NET = "asap-ci-smoke-net-${env.BUILD_NUMBER}"
    CI_SMOKE_MONGO = "asap-ci-smoke-mongo-${env.BUILD_NUMBER}"
    CI_SMOKE_CACHE_REDIS = "asap-ci-smoke-cache-${env.BUILD_NUMBER}"
    CI_SMOKE_QUEUE_REDIS = "asap-ci-smoke-queue-${env.BUILD_NUMBER}"
    CI_SMOKE_BACKEND = "asap-ci-smoke-backend-${env.BUILD_NUMBER}"
    CI_SMOKE_RESUME_W = "asap-ci-smoke-resume-${env.BUILD_NUMBER}"
    CI_SMOKE_QUESTION_W = "asap-ci-smoke-question-${env.BUILD_NUMBER}"
    CI_SMOKE_REPORT_W = "asap-ci-smoke-report-${env.BUILD_NUMBER}"
    CI_SMOKE_FRONTEND = "asap-ci-smoke-frontend-${env.BUILD_NUMBER}"
  }

  stages {
    stage('1. Checkout Source Code') {
      steps {
        cleanWs(cleanWhenNotBuilt: false, deleteDirs: true, disableDeferredWipeout: true)
        script {
          def scmVars = checkout scm
          env.SCM_GIT_BRANCH = (scmVars?.GIT_BRANCH ?: env.GIT_BRANCH ?: '').trim()
          env.SCM_GIT_COMMIT = (scmVars?.GIT_COMMIT ?: env.GIT_COMMIT ?: '').trim()
          env.SCM_GIT_URL = (scmVars?.GIT_URL ?: env.GIT_URL ?: '').trim()
          if (env.SCM_GIT_BRANCH && !env.GIT_BRANCH) {
            env.GIT_BRANCH = env.SCM_GIT_BRANCH
          }
          env.GIT_SHA = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
          env.SHORT_SHA = env.GIT_SHA.take(7)
          env.CI_IMAGE_TAG = "ci-${env.BUILD_NUMBER}-${env.SHORT_SHA}"
          env.BUILD_CREATED_AT = sh(script: 'date -u +"%Y-%m-%dT%H:%M:%SZ"', returnStdout: true).trim()
          env.DOCKER_NS = (params.DOCKERHUB_NAMESPACE ?: 'aryan172005').trim()
          env.BACKEND_CI_IMAGE = "${env.DOCKER_NS}/asap-ai-backend:${env.CI_IMAGE_TAG}"
          env.FRONTEND_CI_IMAGE = "${env.DOCKER_NS}/asap-ai-frontend:${env.CI_IMAGE_TAG}"
        }
        sh '''
          set -eu
          mkdir -p reports
          echo "Commit: ${GIT_SHA} (${SHORT_SHA}) | Branch: ${SCM_GIT_BRANCH:-'(none)'} | URL: ${SCM_GIT_URL:-'(none)'} | Image Tag: ${CI_IMAGE_TAG}"
        '''
      }
    }

    stage('2. Verify Environment') {
      steps {
        sh '''
          set -eu
          id
          node -v
          npm -v
          docker version
          docker compose version
          command -v trivy >/dev/null || { echo "trivy CLI missing — recreate asap-jenkins-agent from asap/jenkins-agent:1.1"; exit 1; }
          trivy --version
          # Confirm no .env secret file was committed in source tree
          test -z "$(git ls-files | grep -E '(^|/)\\.env($|\\.(?!example))' || true)"
        '''
      }
    }

    stage('3. Install Dependencies & Playwright Smoke') {
      steps {
        sh '''
          set -eu
          npm ci
          npm --prefix backend ci
          npm --prefix frontend/interview-prep-ai ci
          node -e "import('playwright-core').then(async ({ chromium }) => { const b = await chromium.launch({ headless: true }); const p = await b.newPage(); await p.setContent('<title>ASAP-PW-OK</title>'); console.log(await p.title()); await b.close(); })"
        '''
      }
    }

    stage('4. Start Isolated Test Infrastructure') {
      steps {
        sh '''
          set -eu
          AGENT_ID="$(cat /etc/hostname)"
          docker network create "${CI_TEST_NET}"
          docker network connect "${CI_TEST_NET}" "${AGENT_ID}"

          docker run -d --name "${CI_CACHE_REDIS}" --network "${CI_TEST_NET}" \
            redis:7-alpine redis-server --save "" --appendonly no

          docker run -d --name "${CI_QUEUE_REDIS}" --network "${CI_TEST_NET}" \
            redis:7-alpine redis-server --save "" --appendonly no --maxmemory-policy noeviction

          for i in $(seq 1 20); do
            C_PING="$(docker exec "${CI_CACHE_REDIS}" redis-cli ping || true)"
            Q_PING="$(docker exec "${CI_QUEUE_REDIS}" redis-cli ping || true)"
            if [ "${C_PING}" = "PONG" ] && [ "${Q_PING}" = "PONG" ]; then
              break
            fi
            sleep 1
          done

          test "$(docker exec "${CI_CACHE_REDIS}" redis-cli ping)" = "PONG"
          test "$(docker exec "${CI_QUEUE_REDIS}" redis-cli ping)" = "PONG"
          POLICY="$(docker exec "${CI_QUEUE_REDIS}" redis-cli CONFIG GET maxmemory-policy | tail -n 1)"
          test "${POLICY}" = "noeviction"
        '''
      }
    }

    stage('5. Strict CI Gate') {
      steps {
        sh '''
          set -eu
          export TEST_REDIS_URL="redis://${CI_CACHE_REDIS}:6379"
          export TEST_QUEUE_REDIS_URL="redis://${CI_QUEUE_REDIS}:6379"
          export CI_ENFORCE_AUDIT_POLICY="true"
          npm run test:ci:strict
          npm --prefix frontend/interview-prep-ai run test:regression
        '''
      }
    }

    stage('6. Playwright E2E & Accessibility') {
      steps {
        sh '''
          set -eu
          npm run test:e2e
          npm run test:a11y
        '''
      }
    }

    stage('7. Coverage & Filesystem Security Scan') {
      steps {
        sh '''
          set -eu
          npm run test:coverage
          trivy fs \
            --scanners vuln,secret \
            --severity HIGH,CRITICAL \
            --ignore-unfixed \
            --exit-code 0 \
            --format json \
            --output reports/trivy-fs-report.json \
            backend/package-lock.json
          trivy fs \
            --scanners vuln,secret \
            --severity HIGH,CRITICAL \
            --ignore-unfixed \
            --exit-code 0 \
            --format json \
            --output reports/trivy-fs-frontend-report.json \
            frontend/interview-prep-ai/package-lock.json
          trivy fs \
            --scanners vuln \
            --severity HIGH,CRITICAL \
            --exit-code 0 \
            --format json \
            --output reports/trivy-fs-unfixed-report.json \
            backend/package-lock.json
          trivy fs \
            --scanners vuln \
            --severity HIGH,CRITICAL \
            --exit-code 0 \
            --format json \
            --output reports/trivy-fs-frontend-unfixed-report.json \
            frontend/interview-prep-ai/package-lock.json
          trivy fs \
            --scanners secret \
            --skip-dirs .git \
            --skip-dirs node_modules \
            --skip-dirs backend/node_modules \
            --skip-dirs frontend/interview-prep-ai/node_modules \
            --skip-dirs frontend/interview-prep-ai/dist \
            --skip-dirs frontend/interview-prep-ai/public \
            --skip-dirs e2e/visual.spec.mjs-snapshots \
            --skip-dirs reports \
            --exit-code 0 \
            --format json \
            --output reports/trivy-secrets-report.json \
            .
          node scripts/trivy-policy-check.mjs \
            --scope fs \
            --out reports/trivy-fs-policy-summary.json \
            --unfixed reports/trivy-fs-unfixed-report.json,reports/trivy-fs-frontend-unfixed-report.json \
            reports/trivy-fs-report.json reports/trivy-fs-frontend-report.json reports/trivy-secrets-report.json
        '''
      }
    }

    stage('8. Build & Scan Docker Images') {
      steps {
        sh '''
          set -eu
          docker build \
            --label "org.opencontainers.image.source=https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER" \
            --label "org.opencontainers.image.revision=${GIT_SHA}" \
            --label "org.opencontainers.image.created=${BUILD_CREATED_AT}" \
            --label "org.opencontainers.image.version=${CI_IMAGE_TAG}" \
            -t "${BACKEND_CI_IMAGE}" \
            ./backend

          docker build \
            --label "org.opencontainers.image.source=https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER" \
            --label "org.opencontainers.image.revision=${GIT_SHA}" \
            --label "org.opencontainers.image.created=${BUILD_CREATED_AT}" \
            --label "org.opencontainers.image.version=${CI_IMAGE_TAG}" \
            --build-arg VITE_API_URL=http://localhost:8000 \
            -t "${FRONTEND_CI_IMAGE}" \
            ./frontend/interview-prep-ai

          trivy image \
            --severity HIGH,CRITICAL \
            --ignore-unfixed \
            --exit-code 0 \
            --format json \
            --output reports/trivy-backend-image.json \
            "${BACKEND_CI_IMAGE}"

          trivy image \
            --severity HIGH,CRITICAL \
            --ignore-unfixed \
            --exit-code 0 \
            --format json \
            --output reports/trivy-frontend-image.json \
            "${FRONTEND_CI_IMAGE}"

          trivy image \
            --severity HIGH,CRITICAL \
            --exit-code 0 \
            --format json \
            --output reports/trivy-backend-image-unfixed.json \
            "${BACKEND_CI_IMAGE}"

          trivy image \
            --severity HIGH,CRITICAL \
            --exit-code 0 \
            --format json \
            --output reports/trivy-frontend-image-unfixed.json \
            "${FRONTEND_CI_IMAGE}"

          node scripts/trivy-policy-check.mjs \
            --scope image \
            --out reports/trivy-image-policy-summary.json \
            --unfixed reports/trivy-backend-image-unfixed.json,reports/trivy-frontend-image-unfixed.json \
            reports/trivy-backend-image.json reports/trivy-frontend-image.json

          node scripts/trivy-policy-check.mjs \
            --combine \
            --out reports/security-combined-summary.json

          node -e "
            const fs = require('fs');
            const { execFileSync } = require('child_process');
            const meta = ['${BACKEND_CI_IMAGE}', '${FRONTEND_CI_IMAGE}'].map((img) => ({
              image: img,
              id: execFileSync('docker', ['inspect', '--format={{.Id}}', img], { encoding: 'utf8' }).trim(),
              sizeBytes: Number(execFileSync('docker', ['inspect', '--format={{.Size}}', img], { encoding: 'utf8' }).trim()),
            }));
            fs.writeFileSync('reports/docker-build-metadata.json', JSON.stringify({ gitSha: '${GIT_SHA}', tag: '${CI_IMAGE_TAG}', images: meta }, null, 2));
          "
        '''
      }
    }

    stage('9. Isolated Container Smoke Tests') {
      steps {
        sh '''
          set -eu
          AGENT_ID="$(cat /etc/hostname)"
          docker network create "${CI_SMOKE_NET}"
          docker network connect "${CI_SMOKE_NET}" "${AGENT_ID}"

          docker run -d --name "${CI_SMOKE_MONGO}" --network "${CI_SMOKE_NET}" mongo:7
          docker run -d --name "${CI_SMOKE_CACHE_REDIS}" --network "${CI_SMOKE_NET}" \
            redis:7-alpine redis-server --save "" --appendonly no
          docker run -d --name "${CI_SMOKE_QUEUE_REDIS}" --network "${CI_SMOKE_NET}" \
            redis:7-alpine redis-server --save "" --appendonly no --maxmemory-policy noeviction

          for i in $(seq 1 30); do
            if docker exec "${CI_SMOKE_MONGO}" mongosh --quiet --eval "db.runCommand({ ping: 1 }).ok" 2>/dev/null | grep -q "1"; then
              break
            fi
            sleep 1
          done

          MONGO_SMOKE_URI="mongodb://${CI_SMOKE_MONGO}:27017/asap_smoke"
          CACHE_SMOKE_URI="redis://${CI_SMOKE_CACHE_REDIS}:6379"
          QUEUE_SMOKE_URI="redis://${CI_SMOKE_QUEUE_REDIS}:6379"

          docker run -d --name "${CI_SMOKE_BACKEND}" --network "${CI_SMOKE_NET}" \
            -e NODE_ENV=production \
            -e PORT=8000 \
            -e MONGO_URI="${MONGO_SMOKE_URI}" \
            -e JWT_SECRET="ci-smoke-only-jwt-secret" \
            -e REDIS_ENABLED=true \
            -e REDIS_URL="${CACHE_SMOKE_URI}" \
            -e QUEUE_REDIS_URL="${QUEUE_SMOKE_URI}" \
            -e QUEUE_REPORTS_ENABLED=true \
            -e QUEUE_QUESTIONS_ENABLED=true \
            -e FRONTEND_URL="http://localhost:3000" \
            "${BACKEND_CI_IMAGE}"

          for spec in \
            "${CI_SMOKE_RESUME_W}:workers/resumeWorker.js" \
            "${CI_SMOKE_QUESTION_W}:workers/questionGenerationWorker.js" \
            "${CI_SMOKE_REPORT_W}:workers/reportWorker.js"; do
            WNAME="${spec%%:*}"
            WCMD="${spec#*:}"
            docker run -d --name "${WNAME}" --network "${CI_SMOKE_NET}" \
              -e NODE_ENV=production \
              -e MONGO_URI="${MONGO_SMOKE_URI}" \
              -e JWT_SECRET="ci-smoke-only-jwt-secret" \
              -e REDIS_ENABLED=true \
              -e REDIS_URL="${CACHE_SMOKE_URI}" \
              -e QUEUE_REDIS_URL="${QUEUE_SMOKE_URI}" \
              "${BACKEND_CI_IMAGE}" node "${WCMD}"
          done

          docker run -d --name "${CI_SMOKE_FRONTEND}" --network "${CI_SMOKE_NET}" "${FRONTEND_CI_IMAGE}"

          node -e "
            (async () => {
              const deadline = Date.now() + 45000;
              while (Date.now() < deadline) {
                try {
                  const [bRes, fRes] = await Promise.all([
                    fetch('http://${CI_SMOKE_BACKEND}:8000/health'),
                    fetch('http://${CI_SMOKE_FRONTEND}:8080/healthz')
                  ]);
                  if (bRes.ok && fRes.ok) {
                    const bJson = await bRes.json();
                    if (bJson.status === 'ok' && bJson.mongodb === 'connected') {
                      console.log('SMOKE_ENDPOINTS_OK', JSON.stringify(bJson));
                      return;
                    }
                  }
                } catch {}
                await new Promise(r => setTimeout(r, 1000));
              }
              throw new Error('Smoke endpoints did not become healthy within 45s');
            })();
          "

          # Verify non-root runtime user and worker heartbeat files across all 3 BullMQ workers
          test "$(docker exec "${CI_SMOKE_BACKEND}" id -u)" != "0"
          test "$(docker exec "${CI_SMOKE_FRONTEND}" id -u)" != "0"
          for WNAME in "${CI_SMOKE_RESUME_W}" "${CI_SMOKE_QUESTION_W}" "${CI_SMOKE_REPORT_W}"; do
            for j in $(seq 1 15); do
              if docker exec "${WNAME}" test -f /tmp/worker-heartbeat 2>/dev/null; then
                break
              fi
              sleep 1
            done
            docker exec "${WNAME}" node -e "const fs=require('fs');const age=Date.now()-fs.statSync('/tmp/worker-heartbeat').mtimeMs;if(age>=45000)process.exit(1);"
            echo "WORKER_SMOKE_OK: ${WNAME}"
          done
        '''
      }
    }

    stage('10. Publish Docker Images (Opt-In)') {
      when {
        expression { return params.PUBLISH_IMAGES == true }
      }
      steps {
        sh '''
          set -eu
          node - <<'VERIFY_MAIN_EOF'
const { execFileSync } = require('child_process');

const ALLOWED_MAIN_REFS = new Set([
  'main',
  'origin/main',
  'refs/heads/main',
  'refs/remotes/origin/main',
]);
const EXPECTED_REPO = 'https://github.com/aryansingh0059/asap-ai-interviewer';

const fail = (msg) => {
  console.error(`[publish-guard] BLOCKED: ${msg}`);
  process.exit(1);
};

const normalizeRepoUrl = (url) =>
  String(url || '').trim().replace(/\.git$/i, '').replace(/\/+$/, '').toLowerCase();

const prVars = ['CHANGE_ID', 'CHANGE_BRANCH', 'CHANGE_TARGET']
  .map((k) => [k, String(process.env[k] || '').trim()])
  .filter(([, v]) => v.length > 0);
if (prVars.length > 0) {
  fail(`Pull request builds are not eligible for publishing (${prVars.map(([k, v]) => `${k}=${v}`).join(', ')}).`);
}

const branchEntries = [
  ['SCM_GIT_BRANCH', process.env.SCM_GIT_BRANCH],
  ['GIT_BRANCH', process.env.GIT_BRANCH],
  ['BRANCH_NAME', process.env.BRANCH_NAME],
]
  .map(([k, v]) => [k, String(v || '').trim()])
  .filter(([, v]) => v.length > 0);

if (branchEntries.length === 0) {
  fail('Missing SCM branch metadata (SCM_GIT_BRANCH, GIT_BRANCH, and BRANCH_NAME are all empty).');
}

const invalidBranch = branchEntries.find(([, v]) => !ALLOWED_MAIN_REFS.has(v));
if (invalidBranch) {
  fail(`Image publishing is restricted to verified main branch refs (rejected ${invalidBranch[0]}=${invalidBranch[1]}).`);
}

const uniqueRefs = [...new Set(branchEntries.map(([, v]) => v))];
const primaryBranch = uniqueRefs[0];

const originUrl = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
if (normalizeRepoUrl(originUrl) !== EXPECTED_REPO) {
  fail(`Unexpected origin remote URL: ${originUrl}`);
}

const scmUrl = String(process.env.SCM_GIT_URL || '').trim();
if (scmUrl && normalizeRepoUrl(scmUrl) !== EXPECTED_REPO) {
  fail(`Conflicting SCM_GIT_URL metadata: ${scmUrl}`);
}

const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim().toLowerCase();
if (!/^[0-9a-f]{40}$/.test(headSha)) {
  fail(`Invalid workspace HEAD revision: ${headSha}`);
}

for (const [k, raw] of [['GIT_SHA', process.env.GIT_SHA], ['SCM_GIT_COMMIT', process.env.SCM_GIT_COMMIT]]) {
  const val = String(raw || '').trim().toLowerCase();
  if (val && val !== headSha) {
    fail(`Conflicting commit metadata: ${k}=${val} does not match HEAD=${headSha}`);
  }
}

const lsOut = execFileSync('git', ['ls-remote', '--heads', 'origin', 'refs/heads/main'], { encoding: 'utf8' }).trim();
const match = lsOut.match(/^([0-9a-f]{40})\s+refs\/heads\/main$/i);
if (!match) {
  fail(`Unable to resolve unique refs/heads/main on origin (output: ${lsOut || 'empty'})`);
}
const remoteMainSha = match[1].toLowerCase();
if (headSha !== remoteMainSha) {
  fail(`Checked-out revision ${headSha} does not match trusted origin/main revision ${remoteMainSha}`);
}

console.log(`[publish-guard] Verified main publish target: branch=${primaryBranch} refs=${uniqueRefs.join(',')} commit=${headSha} remoteMain=${remoteMainSha} repo=${originUrl}`);
VERIFY_MAIN_EOF
          node -e "
            const fs = require('fs');
            const sec = JSON.parse(fs.readFileSync('reports/security-report.json', 'utf8'));
            const fsPol = JSON.parse(fs.readFileSync('reports/trivy-fs-policy-summary.json', 'utf8'));
            const imgPol = JSON.parse(fs.readFileSync('reports/trivy-image-policy-summary.json', 'utf8'));
            const combined = JSON.parse(fs.readFileSync('reports/security-combined-summary.json', 'utf8'));
            const allowlist = JSON.parse(fs.readFileSync('jenkins/security-allowlist.json', 'utf8'));
            if (!sec.passed || !fsPol.policyPassed || !imgPol.policyPassed || (sec.auditPolicy?.unapprovedHighOrCritical?.length || 0) > 0 || (fsPol.unapprovedHighCriticalCount || 0) > 0 || (imgPol.unapprovedHighCriticalCount || 0) > 0 || (fsPol.unfixedExcludedByGate?.unfixedCriticalUnapproved || 0) > 0 || (imgPol.unfixedExcludedByGate?.unfixedCriticalUnapproved || 0) > 0) {
              console.error('Publishing blocked: mandatory security quality gates did not pass cleanly.');
              process.exit(1);
            }
            if (!combined.publishAuthorized || allowlist.userApprovedForPublish !== true) {
              console.error('Publishing blocked: explicit repository owner release authorization required (userApprovedForPublish must be true in jenkins/security-allowlist.json).');
              process.exit(1);
            }
          "
        '''
        withCredentials([
          usernamePassword(
            credentialsId: 'dockerhub-credentials',
            usernameVariable: 'DH_USER',
            passwordVariable: 'DH_TOKEN'
          )
        ]) {
          sh '''
            set -eu
            TMP_DOCKER_CFG="$(mktemp -d)"
            cleanup_auth() {
              DOCKER_CONFIG="${TMP_DOCKER_CFG}" docker logout >/dev/null 2>&1 || true
              rm -rf "${TMP_DOCKER_CFG}"
            }
            trap cleanup_auth EXIT

            echo "${DH_TOKEN}" | DOCKER_CONFIG="${TMP_DOCKER_CFG}" docker login --username "${DH_USER}" --password-stdin

            DOCKER_CONFIG="${TMP_DOCKER_CFG}" docker push "${BACKEND_CI_IMAGE}"
            DOCKER_CONFIG="${TMP_DOCKER_CFG}" docker push "${FRONTEND_CI_IMAGE}"

            PUSHED_TAGS="${CI_IMAGE_TAG}"
            REL_TAG="$(echo "${RELEASE_TAG:-}" | tr -d '[:space:]')"
            if [ -n "${REL_TAG}" ]; then
              if ! echo "${REL_TAG}" | grep -Eq '^[A-Za-z0-9._-]+$'; then
                echo "Invalid RELEASE_TAG format: ${REL_TAG}"
                exit 1
              fi
              docker tag "${BACKEND_CI_IMAGE}" "${DOCKER_NS}/asap-ai-backend:${REL_TAG}"
              docker tag "${FRONTEND_CI_IMAGE}" "${DOCKER_NS}/asap-ai-frontend:${REL_TAG}"
              DOCKER_CONFIG="${TMP_DOCKER_CFG}" docker push "${DOCKER_NS}/asap-ai-backend:${REL_TAG}"
              DOCKER_CONFIG="${TMP_DOCKER_CFG}" docker push "${DOCKER_NS}/asap-ai-frontend:${REL_TAG}"
              PUSHED_TAGS="${PUSHED_TAGS},${REL_TAG}"
            fi

            node -e "
              const fs = require('fs');
              const { execFileSync } = require('child_process');
              const digests = ['${BACKEND_CI_IMAGE}', '${FRONTEND_CI_IMAGE}'].map((img) => ({
                image: img,
                digest: execFileSync('docker', ['inspect', '--format={{index .RepoDigests 0}}', img], { encoding: 'utf8' }).trim(),
              }));
              fs.writeFileSync('reports/published-images.json', JSON.stringify({ tags: '${PUSHED_TAGS}'.split(','), digests }, null, 2));
            "
          '''
        }
      }
    }
  }

  post {
    always {
      sh '''
        set +e
        AGENT_ID="$(cat /etc/hostname)"
        docker network disconnect -f "${CI_TEST_NET}" "${AGENT_ID}" >/dev/null 2>&1 || true
        docker network disconnect -f "${CI_SMOKE_NET}" "${AGENT_ID}" >/dev/null 2>&1 || true

        docker rm -f \
          "${CI_CACHE_REDIS}" "${CI_QUEUE_REDIS}" \
          "${CI_SMOKE_FRONTEND}" "${CI_SMOKE_BACKEND}" \
          "${CI_SMOKE_RESUME_W}" "${CI_SMOKE_QUESTION_W}" "${CI_SMOKE_REPORT_W}" \
          "${CI_SMOKE_CACHE_REDIS}" "${CI_SMOKE_QUEUE_REDIS}" "${CI_SMOKE_MONGO}" \
          >/dev/null 2>&1 || true

        docker network rm "${CI_TEST_NET}" "${CI_SMOKE_NET}" >/dev/null 2>&1 || true
      '''
      junit allowEmptyResults: true, testResults: 'reports/ci-junit.xml,reports/playwright-junit.xml'
      archiveArtifacts artifacts: 'reports/**/*,test-results/**/*', allowEmptyArchive: true, fingerprint: true
    }
  }
}
