# Docker Containerization and Deployment Guide

## 1. Overview

ASAP AI Interviewer uses Docker and Docker Compose to provide
a reproducible containerized application environment.

The application is organized into seven independently managed
containers, supported by an external MongoDB database and
external generative AI services.

Docker images are built, tested, scanned, and published through
the Jenkins CI/CD pipeline.

### Current Containerization Status

| Capability | Status |
|---|---|
| Multi-stage Docker builds | Implemented |
| Non-root application containers | Implemented |
| Docker Compose orchestration | Implemented |
| Separate Redis services | Implemented |
| Independent BullMQ workers | Implemented |
| Container health checks | Implemented |
| Isolated test infrastructure | Implemented |
| Trivy image scanning | Implemented |
| Jenkins automated image builds | Implemented |
| Docker Hub publication | Completed |
| Public production deployment | Pending |

---

## 2. Container Architecture

```mermaid
flowchart TD
    Browser["Candidate Browser"]

    subgraph Edge["asap-edge Network"]
        Frontend["Nginx Frontend"]
        Backend["Express API"]
    end

    subgraph Internal["asap-internal Network"]
        Cache["Application Redis"]
        Queue["Dedicated Queue Redis"]
        R["Resume Worker"]
        Q["Question Generation Worker"]
        A["Assessment Report Worker"]
    end

    subgraph External["External Services"]
        Mongo[("MongoDB Atlas")]
        Gemini["Google Gemini"]
        Groq["Groq"]
        Cloudinary["Cloudinary"]
    end

    Browser -->|localhost:3000| Frontend
    Browser -->|localhost:8000| Backend

    Backend --> Cache
    Backend --> Queue

    Queue --> R
    Queue --> Q
    Queue --> A

    Backend --> Mongo
    Backend --> Gemini
    Backend --> Groq
    Backend --> Cloudinary

    R --> Mongo
    Q --> Mongo
    A --> Mongo

    R --> Gemini
    Q --> Gemini
    A --> Gemini

    R --> Groq
    Q --> Groq
    A --> Groq
```

The frontend serves the React production bundle using Nginx.

The browser communicates directly with the configured Express API URL.

The backend and three worker processes share the same backend
Docker image.

MongoDB, Gemini, Groq, and Cloudinary are external dependencies
rather than containers in the standard application Compose stack.

---

## 3. Application Services

Configuration:

```text
docker-compose.yml
```

| Compose Service | Container Name | Responsibility |
|---|---|---|
| frontend | asap-ai-frontend | React application served by Nginx |
| backend | asap-ai-backend | Express REST API |
| redis | asap-ai-redis | Application cache and rate limiting |
| redis-queue | asap-ai-redis-queue | Dedicated BullMQ infrastructure |
| resume-worker | asap-ai-resume-worker | Resume extraction and analysis |
| question-worker | asap-ai-question-worker | Resume-based question generation |
| report-worker | asap-ai-report-worker | Interview assessment generation |

### Published and Internal Ports

| Service | Container Port | Host Port |
|---|---:|---|
| Frontend | 8080 | 127.0.0.1:3000 |
| Backend | 8000 | 127.0.0.1:8000 |
| Application Redis | 6379 | Not published |
| Queue Redis | 6379 | Not published |
| Resume Worker | Not applicable | Not published |
| Question Worker | Not applicable | Not published |
| Report Worker | Not applicable | Not published |

Only the frontend and backend are exposed to the local host.

The default host bindings use the loopback address rather than
making the application publicly accessible.

The backend's current Compose container port is fixed at 8000.
Keep `BACKEND_PORT=8000` unless the Compose port and runtime
configuration are updated together.

---

## 4. Docker Image Architecture

### 4.1 Backend Dockerfile

Location:

```text
backend/Dockerfile
```

The backend uses a multi-stage production Docker build.

```mermaid
flowchart LR
    A["Node 24 Debian Image"] --> B["Dependency Stage"]
    B --> C["npm ci --omit=dev"]
    C --> D["Runtime Stage"]
    D --> E["OS Security Updates"]
    E --> F["Copy Dependencies and Source"]
    F --> G["Non-Root Node Runtime"]
    G --> H["Backend Image"]
```

Current base image:

```dockerfile
FROM node:24-trixie-slim
```

### Build Characteristics

- Reproducible npm installation using the package lockfile.
- Production-only Node.js dependencies.
- Separate dependency and runtime stages.
- Debian operating-system security updates.
- Removal of unused package-manager command-line tools
  from the final runtime image.
- Explicit copying of required backend source directories.
- Non-root application execution.
- HTTP health check.
- Shared image for Express and BullMQ workers.

Default entry point:

```dockerfile
CMD ["node", "server.js"]
```

Default port:

```text
8000
```

The API and worker containers use the same runtime image
but execute different Node.js commands.

---

### 4.2 Frontend Dockerfile

Location:

```text
frontend/interview-prep-ai/Dockerfile
```

The frontend uses a multi-stage build with Node.js for
compilation and Nginx for runtime.

```mermaid
flowchart LR
    A["React Source"] --> B["Node 24 Build Stage"]
    B --> C["npm ci"]
    C --> D["Vite Production Build"]
    D --> E["Compiled dist Assets"]
    E --> F["Non-Root Nginx Runtime"]
    F --> G["Frontend Image"]
```

Build base image:

```dockerfile
FROM node:24-trixie-slim AS builder
```

Runtime base image:

```dockerfile
FROM nginxinc/nginx-unprivileged:mainline-alpine3.24 AS runtime
```

### Build Characteristics

- Locked dependency installation.
- Vite production bundle generation.
- Configurable public frontend build arguments.
- Nginx static asset delivery.
- Alpine package security updates.
- Non-root runtime user with UID 101.
- Lightweight health endpoint.
- No Node.js development server in the runtime image.

Container listener:

```text
8080
```

Host application URL:

```text
http://localhost:3000
```

---

## 5. Nginx Configuration

Location:

```text
frontend/interview-prep-ai/nginx/default.conf
```

Nginx serves the compiled React application from:

```text
/usr/share/nginx/html
```

### React Router Support

The server includes a single-page application fallback:

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

This allows users to refresh or directly navigate to
React Router pages without receiving a static-server 404.

### Security Headers

Configured headers include:

```nginx
X-Frame-Options: SAMEORIGIN
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), geolocation=(), microphone=(self)
```

The microphone permission policy allows the frontend origin
to request microphone access for interactive voice interviews.

Browser permission requirements still apply.

### Asset Caching

| Asset Category | Configured Cache Policy |
|---|---|
| HTML shell | No-store and no-cache |
| Content-hashed Vite assets | One year, immutable |
| Supported static media | One day |

The HTML document is not cached for long periods so browsers
can retrieve updated asset references after a release.

### Health Endpoint

```text
GET /healthz
```

Expected response:

```text
ok
```

---

## 6. Shared Worker Image Strategy

The same backend Docker image is reused for all four
backend-related services.

```mermaid
flowchart TD
    A["asap-ai-backend Image"] --> B["Express API Container"]
    A --> C["Resume Worker Container"]
    A --> D["Question Worker Container"]
    A --> E["Assessment Report Worker Container"]

    B --> F["node server.js"]
    C --> G["node workers/resumeWorker.js"]
    D --> H["node workers/questionGenerationWorker.js"]
    E --> I["node workers/reportWorker.js"]
```

### Worker Commands

| Service | Runtime Command |
|---|---|
| backend | `node server.js` |
| resume-worker | `node workers/resumeWorker.js` |
| question-worker | `node workers/questionGenerationWorker.js` |
| report-worker | `node workers/reportWorker.js` |

Benefits:

- Consistent backend dependency versions.
- Reduced duplication of Dockerfiles.
- Shared AI, validation, and database services.
- Independent process lifecycle management.
- Independent worker concurrency configuration.
- Simplified image testing and publication.

The Express API does not start all three workers inside
its HTTP process.

Workers execute independently as background consumers.

---

## 7. Docker Networking

Two application bridge networks are defined.

```text
asap-edge
asap-internal
```

### Edge Network

Connected services:

- frontend
- backend

Purpose:

- Frontend and API networking.
- Host-facing application entry points.

### Internal Network

Connected services:

- backend
- redis
- redis-queue
- resume-worker
- question-worker
- report-worker

Purpose:

- Application caching.
- Queue coordination.
- Worker communication.
- Dependency isolation from public host ports.

The internal network name describes its application role.
It is configured as a Docker bridge network and is not
declared with Docker's `internal: true` network option.

This allows application processes to reach necessary
external dependencies.

### Container DNS

Compose services communicate using service names:

```env
REDIS_URL=redis://redis:6379

QUEUE_REDIS_URL=redis://redis-queue:6379
```

The services can resolve each other through Docker networking.

Do not configure Redis container dependencies using
`localhost` inside the backend or worker containers.

### Browser Networking

The frontend runs in the user's browser after being served
by Nginx.

Therefore, the frontend API URL must be reachable by
the browser.

Local configuration:

```env
VITE_API_URL=http://localhost:8000
```

The Docker service name `backend` is not generally
resolvable by a browser running outside Docker.

---

## 8. Redis Container Configuration

### Application Redis

Image:

```text
redis:7-alpine
```

Responsibilities:

- AI response caching.
- Distributed rate limiting.
- Interview caching.
- Lock coordination.

Configuration:

```text
redis-server --appendonly yes --save 60 1
```

### Dedicated Queue Redis

Image:

```text
redis:7-alpine
```

Responsibilities:

- BullMQ job data.
- Queue coordination.
- Job scheduling.
- Retry tracking.

Configuration:

```text
redis-server --appendonly yes --save 60 1 --maxmemory-policy noeviction
```

Both Redis containers use separate persistent volumes.

The dedicated queue Redis service explicitly sets
`maxmemory-policy=noeviction`.

This avoids Redis automatically evicting queued job keys
when a configured memory limit is reached.

Memory capacity and Redis availability remain operational
requirements.

---

## 9. Persistent Storage

Docker Compose defines three application volumes.

| Volume | Mount Location | Purpose |
|---|---|---|
| redis_data | `/data` | Application Redis persistence |
| redis_queue_data | `/data` | BullMQ queue Redis persistence |
| backend_uploads | `/app/uploads` | Supported local upload fallback |

Inspect existing volumes:

```bash
docker volume ls
```

Docker Compose normally prefixes named volumes with
the Compose project name.

MongoDB data is not stored in these volumes.

The standard application stack uses an external MongoDB
connection.

### Storage Preservation

The following command removes application containers
and networks but retains named volumes:

```bash
docker compose down
```

Do not use this command casually:

```bash
docker compose down -v
```

The `-v` option removes associated named volumes and can
delete persisted Redis jobs and local upload files.

Take an appropriate backup before intentionally modifying
or deleting persistent infrastructure.

---

## 10. Environment Configuration

Backend credentials are loaded at container runtime from:

```text
backend/.env
```

Frontend public configuration is supplied during image compilation.

### Backend Environment

Relevant settings:

```env
MONGO_URI=your_mongodb_connection_string

JWT_SECRET=your_generated_secret

GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

Docker Compose supplies the container-specific runtime settings:

```env
NODE_ENV=production
PORT=8000

REDIS_ENABLED=true
REDIS_URL=redis://redis:6379
QUEUE_REDIS_URL=redis://redis-queue:6379

QUEUE_QUESTIONS_ENABLED=true
QUEUE_REPORTS_ENABLED=true
```

### Frontend Build Configuration

Location:

```text
frontend/interview-prep-ai/.env
```

Example:

```env
VITE_API_URL=http://localhost:8000

VITE_EMAILJS_SERVICE_ID=your_service_id
VITE_EMAILJS_TEMPLATE_ID=your_template_id
VITE_EMAILJS_PUBLIC_KEY=your_public_key
```

The frontend Dockerfile accepts the corresponding
`VITE_` build arguments.

These values become part of the compiled frontend
application.

Changing runtime environment variables on an already built
Nginx image does not change the compiled React API URL.

A frontend rebuild is required.

---

## 11. Building and Running the Application

### Prerequisites

- Docker Engine or Docker Desktop.
- Docker Compose.
- Valid backend environment configuration.
- Reachable MongoDB instance.
- Valid credentials for configured AI providers.

From the repository root, verify Docker:

```bash
docker info
```

### Build All Application Images

```bash
docker compose --env-file frontend/interview-prep-ai/.env build
```

The optional `--env-file` argument supplies public frontend
configuration for Compose variable interpolation.

### Build and Start the Complete Stack

```bash
docker compose --env-file frontend/interview-prep-ai/.env up --build -d --wait
```

For the default frontend configuration:

```bash
docker compose up --build -d --wait
```

### Check Running Services

```bash
docker compose ps
```

### Application URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend | http://localhost:8000 |
| Backend Health | http://localhost:8000/health |
| Frontend Health | http://localhost:3000/healthz |

The complete application stack includes the three workers.

Separate `npm run worker:*` commands are not required when
running the full Docker Compose environment.

---

## 12. Container Health Checks

### Backend Health

The backend health check calls:

```text
http://127.0.0.1:8000/health
```

The HTTP endpoint reports:

- MongoDB connection status.
- Redis health information.
- Application uptime.

The current API health response does not automatically fail
solely because Redis is degraded when MongoDB is connected.

Redis status should therefore be inspected independently.

### Frontend Health

The frontend image checks:

```text
http://127.0.0.1:8080/healthz
```

The endpoint returns a lightweight Nginx liveness response.

### Redis Health

Both Redis services use:

```bash
redis-cli ping
```

Manual verification:

```bash
docker compose exec redis redis-cli ping
docker compose exec redis-queue redis-cli ping
```

Expected:

```text
PONG
```

Check queue memory policy:

```bash
docker compose exec redis-queue redis-cli CONFIG GET maxmemory-policy
```

Expected:

```text
noeviction
```

### Worker Health

Workers periodically update:

```text
/tmp/worker-heartbeat
```

The Compose health check verifies that the heartbeat file
is less than 45 seconds old.

Worker health checks run every 15 seconds.

Manual verification:

```bash
docker compose exec resume-worker ls -l /tmp/worker-heartbeat
docker compose exec question-worker ls -l /tmp/worker-heartbeat
docker compose exec report-worker ls -l /tmp/worker-heartbeat
```

A fresh heartbeat indicates a running worker process.
It does not verify that every possible background operation
will succeed against external providers.

### Startup Dependencies

The backend waits for both Redis services to become healthy.

The frontend and workers wait for the required backend
health condition.

This prevents many common dependency-startup race conditions.

---

## 13. Container Lifecycle Management

### Inspect Application Logs

```bash
docker compose logs --tail=100
```

Backend logs:

```bash
docker compose logs -f backend
```

Worker logs:

```bash
docker compose logs -f resume-worker question-worker report-worker
```

### Stop the Stack

```bash
docker compose stop
```

### Resume Existing Containers

```bash
docker compose start
```

### Remove Containers While Retaining Data

```bash
docker compose down
```

### Restart a Specific Service

```bash
docker compose restart report-worker
```

### Start Missing Workers

```bash
docker compose up -d resume-worker question-worker report-worker
```

### Recreate Containers After Credential Changes

```bash
docker compose up -d --force-recreate backend resume-worker question-worker report-worker
```

This reloads backend environment configuration.

### Rebuild Backend Source Changes

```bash
docker compose up --build -d --wait backend resume-worker question-worker report-worker
```

Rebuild the API and workers together because they reuse
the same backend image.

### Rebuild Frontend Changes

```bash
docker compose --env-file frontend/interview-prep-ai/.env up --build -d --wait frontend
```

### Refresh Base Images

For maintenance or security remediation:

```bash
docker compose --env-file frontend/interview-prep-ai/.env build --pull
```

For an intentionally complete uncached rebuild:

```bash
docker compose --env-file frontend/interview-prep-ai/.env build --pull --no-cache
```

Recreate the application after completing the intended builds:

```bash
docker compose up -d --wait
```

Fresh builds must be rescanned because vulnerability results
may change as base images and security databases evolve.

---

## 14. Graceful Shutdown

The Compose configuration specifies shutdown grace periods.

| Component | Grace Period |
|---|---:|
| Frontend | 10 seconds |
| Backend | 15 seconds |
| Background Workers | 30 seconds |

The backend registers signal handlers for:

```text
SIGINT
SIGTERM
```

Shutdown responsibilities include:

- Close queue producer connections.
- Close Redis connections.
- Disconnect MongoDB.
- Close the HTTP server.

Worker processes also support graceful shutdown behavior.

A grace period gives workers time to stop appropriately,
but does not guarantee that every long-running job can
finish within the configured duration.

BullMQ recovery and retry behavior remains important
after interruptions.

---

## 15. Isolated Docker Testing Infrastructure

Configuration:

```text
docker-compose.test.yml
```

The standard test Compose file starts two separate
Redis containers.

| Test Service | Container | Published Port |
|---|---|---|
| test-redis-cache | asap-test-redis-cache | 127.0.0.1:6379 |
| test-redis-queue | asap-test-redis-queue | 127.0.0.1:6380 |

Test services do not reuse the application Redis containers.

Their persistence settings are optimized for isolated tests.

### Start Test Infrastructure

```bash
docker compose -f docker-compose.test.yml up -d --wait
```

### Execute Strict CI Verification

Install host test dependencies if not already installed.

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend/interview-prep-ai ci
```

Run:

```bash
npm run test:ci:strict
```

### Stop Test Infrastructure

```bash
docker compose -f docker-compose.test.yml down
```

The test Compose project is separate from the primary
application Compose project.

The strict integration suite verifies actual Redis operations
and BullMQ worker recovery without relying only on mocked queues.

---

## 16. Jenkins Container Build and Smoke Architecture

The Jenkins pipeline dynamically creates isolated
infrastructure for each verification build.

The image build and smoke test stages run on the
dedicated Docker build agent.

```mermaid
flowchart TD
    A["GitHub Checkout"] --> B["Jenkins Docker Agent"]
    B --> C["Mandatory Test Suites"]
    C --> D["Build Backend Image"]
    C --> E["Build Frontend Image"]

    D --> F["Trivy Image Scanning"]
    E --> F

    F --> G["Security Policy Gate"]
    G --> H["Create Isolated Smoke Network"]

    H --> Mongo["Temporary MongoDB"]
    H --> Cache["Temporary Cache Redis"]
    H --> Queue["Temporary Queue Redis"]
    H --> API["Backend Candidate Image"]
    H --> Frontend["Frontend Candidate Image"]

    H --> R["Resume Worker"]
    H --> Q["Question Worker"]
    H --> AWorker["Report Worker"]

    Mongo --> Result["Smoke Verification"]
    Cache --> Result
    Queue --> Result
    API --> Result
    Frontend --> Result
    R --> Result
    Q --> Result
    AWorker --> Result

    Result --> Decision{"Publication Authorized?"}

    Decision -->|Yes| Registry["Docker Hub"]
    Decision -->|No| Reports["Archive Reports"]

    Registry --> Reports
    Reports --> Cleanup["Clean Up Temporary Resources"]
```

### Isolated Smoke Stack

The pipeline creates eight temporary application and
dependency containers:

1. MongoDB.
2. Application Redis.
3. Queue Redis.
4. Backend API.
5. Frontend.
6. Resume worker.
7. Question worker.
8. Report worker.

The smoke stack checks:

- Backend readiness.
- MongoDB connectivity.
- Frontend liveness.
- Non-root backend and frontend execution.
- Worker heartbeat freshness.

The temporary smoke stack does not require connecting
to the actual application database.

The pipeline removes the temporary smoke containers
and networks during post-build cleanup.

The regular seven-container application stack and its
persistent volumes are kept separate.

---

## 17. Container Security

### Docker Build Context Protection

The project uses `.dockerignore` files to exclude:

- Actual environment files.
- Local node_modules.
- Local build artifacts where applicable.
- Logs.
- Git metadata.
- Backend test files.
- Local backend uploads.
- Coverage files.

Example environment templates may remain available in
the build context, but must not contain private credentials.

Backend secrets are injected at runtime rather than
embedded in the published images.

### Non-Root Runtime Execution

Backend:

```dockerfile
USER node
```

Frontend:

```dockerfile
USER 101
```

The three background workers inherit the backend
image's non-root runtime user.

### Network Exposure

Only the application frontend and backend have
published local host ports.

Redis and worker services do not expose public
host ports in the standard stack.

### Security Verification

The Jenkins pipeline performs:

- Production dependency vulnerability audits.
- Filesystem vulnerability scanning.
- Secret scanning.
- Container image vulnerability scanning.
- Separate recording of unfixed vulnerabilities.
- Security policy enforcement.
- Explicit publication authorization.

A successful scan gate does not mean that the image
contains no known vulnerabilities.

The reviewed residual operating-system and moderate
dependency findings remain documented for continued review.

See:

[Security Policy](../jenkins/security-allowlist.json)

---

## 18. Docker Hub Publication

Published repositories:

### Backend

```text
aryan172005/asap-ai-backend
```

https://hub.docker.com/r/aryan172005/asap-ai-backend

### Frontend

```text
aryan172005/asap-ai-frontend
```

https://hub.docker.com/r/aryan172005/asap-ai-frontend

The successful Jenkins Build #19 publication
established the container distribution milestone.

### Automated Image Tagging

The Jenkins pipeline generates build-specific tags:

```text
ci-<BUILD_NUMBER>-<SHORT_GIT_SHA>
```

Example format:

```text
aryan172005/asap-ai-backend:ci-19-abcdef0

aryan172005/asap-ai-frontend:ci-19-abcdef0
```

These are illustrative tag examples, not verified
published tags.

An optional release alias can be provided:

```text
v1.0.0
```

Build-specific tags improve traceability.

Registry tags can technically be overwritten unless
an immutable-tag policy prevents replacement.

For stronger release reproducibility, record and use
the published image digest.

### OCI Image Metadata

Jenkins attaches OCI labels containing:

```text
org.opencontainers.image.source
org.opencontainers.image.revision
org.opencontainers.image.created
org.opencontainers.image.version
```

This connects a built image to its repository source,
Git revision, creation timestamp, and build identifier.

### Publication Artifacts

Jenkins records build metadata in:

```text
reports/docker-build-metadata.json
```

After image publication:

```text
reports/published-images.json
```

The publication report includes the pushed tags and
registry image digest information.

These generated reports are archived through Jenkins.

---

## 19. Running Published Docker Hub Images

The following workflow allows developers to use a
previously published image instead of rebuilding from source.

The application source repository and its Compose
configuration are still required.

Valid runtime service credentials must also be configured.

### Windows PowerShell

Read an actual shared image tag from Docker Hub or the
Jenkins publication report:

```powershell
$env:DOCKERHUB_NAMESPACE="aryan172005"

$env:IMAGE_TAG=Read-Host "Enter a verified published image tag"
```

Pull the corresponding images:

```powershell
docker pull "$($env:DOCKERHUB_NAMESPACE)/asap-ai-backend:$($env:IMAGE_TAG)"

docker pull "$($env:DOCKERHUB_NAMESPACE)/asap-ai-frontend:$($env:IMAGE_TAG)"

docker pull redis:7-alpine
```

Start the locally pulled images:

```powershell
docker compose up -d --no-build --pull never --wait
```

Docker Compose reuses the published backend image
for the API and all three workers.

This command updates the existing application Compose stack
if containers for that stack are already present.

### Linux / macOS

```bash
export DOCKERHUB_NAMESPACE=aryan172005

read -r -p "Enter a verified published image tag: " IMAGE_TAG
export IMAGE_TAG
```

```bash
docker pull "${DOCKERHUB_NAMESPACE}/asap-ai-backend:${IMAGE_TAG}"

docker pull "${DOCKERHUB_NAMESPACE}/asap-ai-frontend:${IMAGE_TAG}"

docker pull redis:7-alpine
```

```bash
docker compose up -d --no-build --pull never --wait
```

### Published Frontend Configuration

The current Jenkins pipeline compiles the frontend with:

```env
VITE_API_URL=http://localhost:8000
```

This makes the published verification frontend suitable
for the corresponding local backend configuration.

For another backend URL, compile a new frontend bundle
with the intended environment configuration.

Do not assume the existing frontend image will automatically
switch to a hosted production backend.

---

## 20. Image Rollback Strategy

Published images can be used to restore a previously
verified application release.

### Rollback Procedure

1. Identify the previous verified frontend and backend
   image tags or digests.
2. Review database schema compatibility.
3. Review required environment configuration.
4. Ensure the application state is appropriately backed up.
5. Pull the selected image versions.
6. Recreate the corresponding application services.
7. Verify backend, frontend, and worker health.
8. Execute appropriate post-rollback smoke tests.

The current Compose configuration supports a shared
`IMAGE_TAG` for the frontend and backend image pair.

For example, in PowerShell:

```powershell
$env:DOCKERHUB_NAMESPACE="aryan172005"

$env:IMAGE_TAG=Read-Host "Enter the previous verified image tag"
```

```powershell
docker pull "$($env:DOCKERHUB_NAMESPACE)/asap-ai-backend:$($env:IMAGE_TAG)"

docker pull "$($env:DOCKERHUB_NAMESPACE)/asap-ai-frontend:$($env:IMAGE_TAG)"
```

```powershell
docker compose up -d --no-build --pull never --wait
```

Application image rollback does not automatically roll
back database migrations or previously persisted data.

Compatibility must be reviewed before reverting application
versions.

---

## 21. Production Deployment Considerations

Public production hosting is a separate milestone.

The current intended deployment topology is:

```mermaid
flowchart TD
    User["Internet User"] --> Vercel["Vercel Frontend"]
    Vercel --> Render["Render Backend"]

    Render --> Mongo["MongoDB Atlas"]
    Render --> Cache["Hosted Application Redis"]
    Render --> Queue["Hosted Queue Redis"]

    Queue --> Resume["Persistent Resume Worker"]
    Queue --> Question["Persistent Question Worker"]
    Queue --> Report["Persistent Report Worker"]

    Render --> AI["Gemini and Groq"]
    Resume --> AI
    Question --> AI
    Report --> AI

    Jenkins["Jenkins"] --> Registry["Docker Hub"]
    Registry -.Future deployment integration.-> Render
    Registry -.Future deployment integration.-> Resume
    Registry -.Future deployment integration.-> Question
    Registry -.Future deployment integration.-> Report
```

### Frontend on Vercel

The React frontend can be built from its source directory:

```text
frontend/interview-prep-ai
```

The published Nginx frontend Docker image is not required
for the planned Vercel static frontend deployment.

Configure the production backend URL at frontend build time.

### Backend on Render

The backend image can be used on a compatible Docker
hosting platform.

Required production configuration includes:

- MongoDB connection string.
- JWT secret.
- AI provider credentials.
- Cloudinary configuration.
- Allowed frontend origin.
- Application Redis connection.
- Queue Redis connection.

### Persistent Background Workers

The three background worker processes require
continuous availability to consume their respective queues.

A hosted backend API alone is insufficient for the full
asynchronous architecture.

Potential worker hosting must be evaluated for:

- Persistent Node.js process execution.
- Redis compatibility.
- Memory requirements.
- Restart behavior.
- Job recovery.
- Hosting costs.

### Redis Hosting

The hosted queue service must support the Redis commands,
connection behavior, and eviction requirements used by BullMQ.

Application Redis and queue Redis should remain separated
according to the current infrastructure design.

Do not expose a production Redis endpoint publicly without
appropriate authentication and transport security.

### Cost Constraints

The project prioritizes low-cost hosting without AWS.

Vercel, Render, external Redis, and persistent workers must
be evaluated against their actual hosting restrictions
before deployment.

The availability of free continuous worker execution
has not been assumed.

The current local Docker deployment is verified.

Public application hosting and automatic production
deployment remain pending.

---

## 22. Troubleshooting

### Docker Engine Unavailable

```bash
docker info
```

Start Docker Desktop or Docker Engine before attempting
to build or run application containers.

### Backend Container Unhealthy

```bash
docker compose logs --tail=100 backend
```

Check:

- MongoDB URI.
- MongoDB network access.
- Environment credentials.
- Redis readiness.
- Backend port configuration.

### Frontend Cannot Reach Backend

Confirm:

```text
http://localhost:8000/health
```

Check the configured frontend build argument:

```env
VITE_API_URL=http://localhost:8000
```

Rebuild the frontend if required.

### Port Conflicts

Check:

```bash
docker compose ps
docker ps
```

On Windows:

```powershell
Get-NetTCPConnection -LocalPort 8000 -State Listen
```

Do not start a host-based backend while the application's
Docker backend is already using port 8000.

### Resume or Assessment Processing Remains Queued

Check the workers:

```bash
docker compose ps
```

```bash
docker compose logs --tail=100 resume-worker question-worker report-worker
```

Check Queue Redis:

```bash
docker compose exec redis-queue redis-cli ping
```

Start missing worker services:

```bash
docker compose up -d resume-worker question-worker report-worker
```

### Image Pull Fails

Verify:

- Docker Hub repository name.
- Published tag.
- Docker registry connectivity.
- Registry authentication when needed.
- Image platform compatibility.

### Configuration Changes Are Not Applied

Use the appropriate operation:

- Runtime credential change: recreate containers.
- Backend code change: rebuild backend and workers.
- Frontend build variable change: rebuild frontend.

A simple container restart does not replace compiled
frontend assets or reload modified environment files.

### Docker Disk Usage

Inspect Docker resource usage:

```bash
docker system df
```

Review unused images and stopped containers before
performing cleanup.

Avoid broad destructive cleanup commands on a machine
hosting active Jenkins and application infrastructure.

Do not delete Jenkins or application persistent volumes
without a verified backup and explicit intention.

---

## 23. Related Documentation

- [Project README](../README.md)
- [Architecture](../ARCHITECTURE.md)
- [Setup Guide](../SETUP.md)
- [Current System](CURRENT_SYSTEM.md)
- [Testing Guide](TESTING.md)
- [CI/CD Guide](CICD.md)
- [Jenkins Setup](../jenkins/README.md)
- [Test Report](TEST_REPORT.md)

---

**Project:** ASAP AI Interviewer

**Maintainer:** Aryan Kumar

**Containerization Status:** Completed

**Docker Hub Publication:** Completed

**Production Deployment:** Pending