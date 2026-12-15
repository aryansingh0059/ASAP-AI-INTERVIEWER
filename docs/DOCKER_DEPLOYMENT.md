# Docker Containerization & Docker Hub Guide (Phase 8)

This document defines the containerized architecture, local full-stack Docker Compose workflow, health checks, and immutable Docker Hub tagging conventions for **ASAP AI Interviewer**.

> [!IMPORTANT]
> Public production hosting remains **zero-budget**: **Vercel** serves the React frontend, **Render** (or container host) serves the backend API, and **MongoDB Atlas** remains the external database. The frontend Docker image provides portable local verification and self-contained Nginx delivery.

---

## 1. Container Architecture

| Service | Image | Exposed Ports | Network(s) | Responsibility |
| --- | --- | --- | --- | --- |
| `frontend` | `asap-ai-frontend` (`nginxinc/nginx-unprivileged:1.27-alpine`) | `127.0.0.1:3000 -> 8080` | `asap-edge` | Serves production Vite bundle with SPA fallback (`try_files`), security headers, immutable asset caching, and `/healthz`. |
| `backend` | `asap-ai-backend` (`node:24-slim` non-root `node`) | `127.0.0.1:8000 -> 8000` | `asap-edge`, `asap-internal` | Unified Node.js/Express 5 API, LangChain/LangGraph orchestration, `/health`, and persistent `backend_uploads` volume. |
| `resume-worker` | Reuses `asap-ai-backend` | Internal only | `asap-internal` | BullMQ worker (`workers/resumeWorker.js`) for PDF parsing and resume structuring. |
| `question-worker` | Reuses `asap-ai-backend` | Internal only | `asap-internal` | BullMQ worker (`workers/questionGenerationWorker.js`) for async Mode 2 question generation. |
| `report-worker` | Reuses `asap-ai-backend` | Internal only | `asap-internal` | BullMQ worker (`workers/reportWorker.js`) for weighted assessment report generation. |
| `redis` | `redis:7-alpine` | Internal `6379` | `asap-internal` | Ephemeral caching and distributed rate limiting (`redis_data` persistent volume). |
| `redis-queue` | `redis:7-alpine` | Internal `6379` | `asap-internal` | Dedicated BullMQ broker configured with `--maxmemory-policy noeviction` (`redis_queue_data` volume). |

### Security & Isolation Controls

- **Zero Embedded Secrets:** `.dockerignore` excludes `.env`, `.env.*`, tests, local uploads, and `.git` from all image layers. Secrets are injected strictly at container startup via `env_file: ./backend/.env` or external orchestrator secrets.
- **Non-Root Runtime Users:** Both backend/worker containers (`USER node`) and Nginx (`UID 101` via `nginx-unprivileged`) run without root privileges.
- **Internal Service Privacy:** `redis`, `redis-queue`, `resume-worker`, `question-worker`, and `report-worker` attach exclusively to `asap-internal` without host port mappings.
- **Permissions-Policy Voice Support:** Nginx sets `Permissions-Policy "camera=(), geolocation=(), microphone=(self)"` so Phase 6B voice interviews remain permitted on the frontend origin.

---

## 2. Build & Local Startup Commands

### Build All Images

```bash
docker compose build
```

*(Pass frontend build overrides when needed, e.g. `VITE_API_URL=http://localhost:8000` in shell env before running `docker compose build frontend`.)*

### Start Full Stack

Ensure `backend/.env` exists with valid `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY` (and optional `GROQ_API_KEY`, `CLOUDINARY_*`). Compose automatically overrides `REDIS_URL=redis://redis:6379` and `QUEUE_REDIS_URL=redis://redis-queue:6379` inside container networking:

```bash
docker compose up -d
docker compose ps
```

### Inspect Logs & Stop

```bash
docker compose logs -f backend resume-worker question-worker report-worker
docker compose down
```

*(Add `-v` only if you want to erase persistent `redis_data`, `redis_queue_data`, and `backend_uploads` volumes.)*

---

## 3. Health Checks & Graceful Shutdown

- **Backend (`GET /health`):** Verifies active MongoDB Atlas connectivity and Redis readiness; Docker waits on `service_healthy` before starting workers and the frontend.
- **Workers:** Touch `/tmp/worker-heartbeat` every 15s (`utils/workerHeartbeat.js`); Docker checks heartbeat freshness every 15s and allocates `stop_grace_period: 30s` so active BullMQ jobs finish cleanly on `SIGINT`/`SIGTERM`.
- **Frontend (`GET /healthz`):** Returns `200 ok` cleanly via Nginx.

---

## 4. Docker Hub Image Naming & Immutable Tagging

Use deterministic semantic version + immutable Git commit SHA tags (`<dockerhub-user>/<repo>:<version>-sha-<shortsha>` and `:sha-<shortsha>`):

```bash
# Set your Docker Hub username/namespace and short Git SHA
export DOCKERHUB_USER="<your-dockerhub-username>"
export VERSION="1.0.0"
export GIT_SHA="$(git rev-parse --short HEAD)"

# Tag images deterministically (do NOT push without explicit approval)
docker build \
  -t "${DOCKERHUB_USER}/asap-ai-backend:${VERSION}-sha-${GIT_SHA}" \
  -t "${DOCKERHUB_USER}/asap-ai-backend:sha-${GIT_SHA}" \
  ./backend

docker build \
  --build-arg VITE_API_URL="https://your-backend-url.onrender.com" \
  -t "${DOCKERHUB_USER}/asap-ai-frontend:${VERSION}-sha-${GIT_SHA}" \
  -t "${DOCKERHUB_USER}/asap-ai-frontend:sha-${GIT_SHA}" \
  ./frontend/interview-prep-ai

# Authenticate and push only when explicitly approved
docker login
docker push "${DOCKERHUB_USER}/asap-ai-backend:${VERSION}-sha-${GIT_SHA}"
docker push "${DOCKERHUB_USER}/asap-ai-backend:sha-${GIT_SHA}"
docker push "${DOCKERHUB_USER}/asap-ai-frontend:${VERSION}-sha-${GIT_SHA}"
docker push "${DOCKERHUB_USER}/asap-ai-frontend:sha-${GIT_SHA}"
```

---

## 5. Free-Tier Production Hosting Notes

- Running 3 persistent BullMQ workers requires always-on processes; free serverless tiers (Vercel) or idle-sleeping free web services may pause workers when idle. For zero-budget production hosting:
  - **Vercel** hosts `frontend/interview-prep-ai`.
  - **Render** hosts the unified `backend` API (`Dockerfile` or Node build) and remains functional with `QUEUE_QUESTIONS_ENABLED=false` + synchronous report fallback when external Redis/workers are offline, or connects to an always-on Docker worker host when available.
