# Local Setup & Configuration Guide

This document explains how to configure, install, run, and verify
ASAP AI Interviewer using custom service credentials and isolated
development infrastructure.

The recommended setup uses Docker Compose to run the complete
application, including Redis and all BullMQ background workers.

---

## 1. Prerequisites

### Required Development Tools

| Tool | Recommended Version |
|---|---|
| Node.js | 24 LTS |
| npm | 11.x, as used in the verified environment |
| Git | Recent supported version |
| Docker Engine / Docker Desktop | Recent supported version |
| Docker Compose | v2 or compatible newer version |
| Browser | Google Chrome or Microsoft Edge recommended |

Verify your installation:

```bash
node --version
npm --version
git --version
docker --version
docker compose version
```

The project has been verified using Node.js 24.10.0.

Java 21 and Jenkins infrastructure are additionally required when
setting up the optional local CI/CD environment.

### External Services

| Service | Purpose | Requirement |
|---|---|---|
| MongoDB Atlas | Persistent application data | MongoDB connection required |
| Google Gemini | Primary AI provider and optional embeddings | Required for default AI configuration |
| Groq | Secondary or configurable primary AI provider | Recommended |
| Cloudinary | Profile images and optional private resume storage | Required for Cloudinary-backed storage |
| EmailJS | Contact form integration | Optional |
| Redis | Caching, rate limiting and BullMQ queues | Required for complete asynchronous functionality |

Redis is supplied locally by Docker Compose.

---

## 2. Clone the Repository

```bash
git clone https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git
cd ASAP-AI-INTERVIEWER
```

The repository contains three npm dependency locations:

```text
ASAP-AI-INTERVIEWER/
├── package.json
├── backend/package.json
└── frontend/interview-prep-ai/package.json
```

The root package manages automated testing and orchestration.

Docker builds install application dependencies automatically.
Host dependency installation is required when running development
servers or automated tests directly.

---

## 3. Environment File Setup

The repository provides two application environment templates:

```text
backend/.env.example
frontend/interview-prep-ai/.env.example
```

Create local environment files only if they do not already exist.

Do not overwrite existing environment files containing valid credentials.

### Windows PowerShell

```powershell
if (-not (Test-Path backend/.env)) {
    Copy-Item backend/.env.example backend/.env
}

if (-not (Test-Path frontend/interview-prep-ai/.env)) {
    Copy-Item frontend/interview-prep-ai/.env.example `
    frontend/interview-prep-ai/.env
}
```

### Linux / macOS

```bash
[ -f backend/.env ] || \
cp backend/.env.example backend/.env

[ -f frontend/interview-prep-ai/.env ] || \
cp frontend/interview-prep-ai/.env.example \
frontend/interview-prep-ai/.env
```

Edit the copied files with your own configuration.

Never commit actual environment files.

---

## 4. External Service Configuration

### 4.1 MongoDB Atlas

Website:

https://www.mongodb.com/atlas

Configuration steps:

1. Create or select a MongoDB Atlas cluster.
2. Create a dedicated database user.
3. Grant the user the required database permissions.
4. Configure network access for your development environment.
5. Obtain a Node.js driver connection string.
6. Add the connection string to `backend/.env`.

Example:

```env
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/asap-ai-interviewer?retryWrites=true&w=majority
```

The application uses `MONGO_URI`, not `MONGODB_URI`.

The database name can be customized.

If the database password includes reserved URI characters,
percent-encode them before inserting the password into the URI.

Use a separate development database rather than testing against
production user data.

Avoid unrestricted database network exposure in production.

#### Local MongoDB Alternative

When running the backend directly on your host:

```env
MONGO_URI=mongodb://127.0.0.1:27017/asap-ai-interviewer
```

A local MongoDB instance must already be running.

Inside a Docker container, `127.0.0.1` refers to that container,
not your host machine.

For Docker-based development, use MongoDB Atlas or configure
a reachable MongoDB service explicitly.

The standard application Compose file does not include MongoDB.

---

### 4.2 JWT Authentication Secret

Generate a cryptographically random secret:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copy the generated value into:

```env
JWT_SECRET=your_generated_random_secret
```

Requirements:

- Use a unique secret for each environment.
- Never use the placeholder value in an actual deployment.
- Never expose the secret to the frontend.
- Store the same appropriate environment secret across application
  instances that need to validate the same authentication tokens.

Rotating the JWT secret invalidates tokens signed with the previous
secret.

---

### 4.3 Google Gemini API

Website:

https://aistudio.google.com/apikey

Create an API key and configure the backend:

```env
GEMINI_API_KEY=your_gemini_api_key

GEMINI_MODEL=gemini-2.5-flash

GEMINI_MODEL_LIST=gemini-2.5-flash,gemini-flash-lite-latest
```

`GEMINI_MODEL_LIST` accepts comma-separated model identifiers.

The application supports model rotation across configured models.

`GEMINI_MODEL` provides the single-model configuration when the
model list is not supplied.

Model availability depends on provider configuration and account
access. Verify configured model identifiers if a provider reports
an unavailable or unsupported model.

Gemini is also used for optional resume embedding generation.

---

### 4.4 Groq API

Website:

https://console.groq.com/keys

Create an API key:

```env
GROQ_API_KEY=your_groq_api_key

GROQ_MODEL=openai/gpt-oss-120b

GROQ_MODEL_LIST=openai/gpt-oss-120b,openai/gpt-oss-20b
```

Groq can act as the primary or fallback AI provider.

Configure the provider order:

```env
AI_PRIMARY_PROVIDER=gemini
AI_FALLBACK_PROVIDER=groq
```

To use Groq as the primary provider:

```env
AI_PRIMARY_PROVIDER=groq
AI_FALLBACK_PROVIDER=gemini
```

To use Gemini without Groq:

```env
AI_PRIMARY_PROVIDER=gemini
AI_FALLBACK_PROVIDER=none
```

The configured providers must have valid credentials and
accessible models.

### AI Reliability Settings

```env
AI_REQUEST_TIMEOUT_MS=45000
AI_ATTEMPT_TIMEOUT_MS=20000
AI_MAX_RETRIES=2
```

| Setting | Purpose |
|---|---|
| AI_REQUEST_TIMEOUT_MS | Overall AI request time budget |
| AI_ATTEMPT_TIMEOUT_MS | Maximum time allowed for an individual attempt |
| AI_MAX_RETRIES | Configured retry limit |

The provider router manages retryable failures, model rotation,
timeouts, and fallback behavior.

Retries remain subject to the overall request time budget.

---

### 4.5 Cloudinary

Website:

https://cloudinary.com/

Use an existing Cloudinary product environment or create a new one.

From the Cloudinary dashboard, obtain:

- Cloud Name.
- API Key.
- API Secret.

Configure:

```env
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

The API credentials must have sufficient permissions for the
upload operations performed by the application.

For the current backend configuration, a separate `CLOUDINARY_URL`
variable is not required when the three individual credentials
are configured correctly.

Cloudinary is used for:

- User profile images.
- Optional authenticated resume PDF storage.

Do not configure public storage for private resume documents.

#### Resume File Storage

```env
RESUME_STORE_PRIVATE_ASSET=false
RESUME_RETENTION_DAYS=90
```

With private asset storage disabled, uploaded PDFs are staged
temporarily for processing and successful processing removes
the staged binary data.

The application retains the configured resume metadata, sanitized
text, and structured analysis in MongoDB.

When private asset storage is enabled, resume documents use
authenticated Cloudinary storage.

#### Optional Live Upload Verification

Install backend dependencies before running the live smoke test.

PowerShell:

```powershell
npm --prefix backend ci

$env:RUN_LIVE_CLOUDINARY_TESTS="true"

node --test --env-file=backend/.env `
backend/tests/live/liveCloudinarySmoke.test.js

Remove-Item Env:RUN_LIVE_CLOUDINARY_TESTS
```

This opt-in test uploads a disposable test image and removes
that test asset.

It uses real Cloudinary credentials and performs a live
storage operation.

---

### 4.6 EmailJS

Website:

https://www.emailjs.com/

EmailJS is optional and is used by the contact form.

Configure an email service and template with the required
contact form variables.

Update:

```text
frontend/interview-prep-ai/.env
```

```env
VITE_EMAILJS_SERVICE_ID=your_service_id
VITE_EMAILJS_TEMPLATE_ID=your_template_id
VITE_EMAILJS_PUBLIC_KEY=your_public_key
```

Optional contact page configuration:

```env
VITE_CONTACT_EMAIL=your-email@example.com
VITE_CONTACT_GITHUB_URL=https://github.com/your-username
VITE_CONTACT_GITHUB_USERNAME=your-username
VITE_CONTACT_LINKEDIN_URL=https://www.linkedin.com/in/your-profile/
VITE_CONTACT_PROJECT_URL=https://github.com/your-username/ASAP-AI-INTERVIEWER
```

All `VITE_` variables are frontend configuration and may
be exposed to browser users.

Never store backend API credentials, database passwords,
JWT secrets, or Cloudinary API secrets in a `VITE_` variable.

---

## 5. Redis and BullMQ Configuration

The application uses two Redis instances.

```mermaid
flowchart LR
    A["Express Backend"] --> B["Application Redis"]
    A --> C["Queue Redis"]

    B --> D["AI Caching"]
    B --> E["Rate Limiting"]
    B --> F["Interview Cache and Locks"]

    C --> G["Resume Worker"]
    C --> H["Question Worker"]
    C --> I["Report Worker"]
```

### Application Redis

Responsibilities:

- Cache AI responses.
- Reduce duplicate requests.
- Distributed rate limiting.
- Active interview state caching.
- Interview operation locking.

### Queue Redis

Responsibilities:

- BullMQ job coordination.
- Job persistence.
- Retry scheduling.
- Worker recovery.

The dedicated queue instance uses:

```text
maxmemory-policy noeviction
```

### Connection Configuration

For native backend development using host-accessible Redis:

```env
REDIS_ENABLED=true
REDIS_URL=redis://127.0.0.1:6379
QUEUE_REDIS_URL=redis://127.0.0.1:6380
```

The Redis services must actually be running on these host ports.

The standard application Docker Compose stack automatically
overrides these URLs with internal service addresses:

```env
REDIS_URL=redis://redis:6379
QUEUE_REDIS_URL=redis://redis-queue:6379
```

Do not manually set container services to use localhost for
other container dependencies.

### AI Response Caching

```env
AI_CACHE_ENABLED=true

AI_CACHE_QUESTIONS_TTL_SEC=86400
AI_CACHE_EXPLANATION_TTL_SEC=604800

AI_CACHE_LOCK_TTL_MS=15000
AI_CACHE_LOCK_WAIT_MS=2500
```

| Cached Operation | Example TTL |
|---|---|
| Interview questions | 24 hours |
| Concept explanations | 7 days |

### Distributed Rate Limiting

```env
RATE_LIMIT_ENABLED=true

RATE_LIMIT_AUTH_WINDOW_MS=900000
RATE_LIMIT_AUTH_MAX=20

RATE_LIMIT_AI_WINDOW_MS=600000
RATE_LIMIT_AI_QUESTIONS_MAX=20
RATE_LIMIT_AI_EXPLAIN_MAX=40

RATE_LIMIT_AUTH_FAILURE_POLICY=memory-fallback
RATE_LIMIT_AI_FAILURE_POLICY=memory-fallback
```

The supported failure policies determine whether certain
operations fall back to local memory, fail open, or fail closed
when the configured Redis infrastructure is unavailable.

Review these policies before production deployment.

### Background Queue Settings

```env
QUEUE_RESUME_NAME=resume-processing
QUEUE_RESUME_CONCURRENCY=2
QUEUE_RESUME_ATTEMPTS=3
QUEUE_RESUME_BACKOFF_MS=2000

QUEUE_QUESTIONS_ENABLED=true
QUEUE_QUESTIONS_NAME=question-generation
QUEUE_QUESTIONS_CONCURRENCY=2
QUEUE_QUESTIONS_ATTEMPTS=2
QUEUE_QUESTIONS_BACKOFF_MS=2000

QUEUE_REPORTS_ENABLED=true
QUEUE_REPORTS_NAME=interview-report
QUEUE_REPORTS_CONCURRENCY=2
QUEUE_REPORTS_ATTEMPTS=2
QUEUE_REPORTS_BACKOFF_MS=3000
```

When asynchronous question and report generation are enabled,
their corresponding workers should be running.

Resume processing requires its dedicated worker and queue.

Question and report operations have synchronous fallback paths
under supported conditions, but an accepted job waiting in an
online queue still needs a worker to process it.

---

## 6. Resume and Vector Retrieval Settings

### Resume Processing

```env
RESUME_MAX_FILE_SIZE_BYTES=5242880
RESUME_MAX_TEXT_CHARS=24000

RESUME_STORE_PRIVATE_ASSET=false
RESUME_RETENTION_DAYS=90

RESUME_JOB_OVERALL_DEADLINE_MS=120000
RESUME_STALE_JOB_GRACE_MS=60000
```

### Optional Semantic Retrieval

```env
RESUME_VECTOR_RETRIEVAL_ENABLED=false
RESUME_DIRECT_CONTEXT_MAX_CHARS=15000

RESUME_CHUNK_SIZE=1000
RESUME_CHUNK_OVERLAP=150

GEMINI_EMBEDDING_MODEL=text-embedding-004
ATLAS_VECTOR_INDEX_NAME=resume_chunks_vector_index
```

Vector retrieval is disabled by default.

Direct resume context remains available without configuring
an Atlas vector index.

To enable semantic retrieval:

1. Configure a compatible embedding model.
2. Configure an Atlas Vector Search index.
3. Match the vector index dimension to the embedding model.
4. Configure the required user and resume filter fields.
5. Validate the native `$vectorSearch` aggregation against
   the actual Atlas instance.
6. Enable the vector retrieval environment setting.

Do not enable the feature in production solely because mocked
vector retrieval tests pass.

See:

[Atlas Vector Search Guide](docs/ATLAS_VECTOR_SEARCH.md)

---

## 7. Interview Configuration

Interactive interviews support configurable follow-up
questions, session timing, and voice request limits.

```env
MOCK_INTERVIEW_MAX_FOLLOWUPS=2
MOCK_INTERVIEW_CACHE_TTL_SEC=3600

RATE_LIMIT_VOICE_WINDOW_MS=300000
RATE_LIMIT_VOICE_MAX=60
```

LangGraph checkpoint persistence requires an active MongoDB
connection.

Interview state is persisted using MongoDB-backed checkpoints
and application interview documents.

No separate LangGraph server is required.

---

## 8. Minimal Backend Environment Configuration

Location:

```text
backend/.env
```

The following is a representative local full-stack configuration.

Use `backend/.env.example` as the complete template and retain
its additional settings where appropriate.

```env
# Database

MONGO_URI=your_mongodb_connection_string

# Authentication

JWT_SECRET=your_generated_jwt_secret

# AI Providers

AI_PRIMARY_PROVIDER=gemini
AI_FALLBACK_PROVIDER=groq

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
GEMINI_MODEL_LIST=gemini-2.5-flash,gemini-flash-lite-latest

GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
GROQ_MODEL_LIST=openai/gpt-oss-120b,openai/gpt-oss-20b

AI_REQUEST_TIMEOUT_MS=45000
AI_ATTEMPT_TIMEOUT_MS=20000
AI_MAX_RETRIES=2

# Cloudinary

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Redis

REDIS_ENABLED=true
REDIS_URL=redis://127.0.0.1:6379
QUEUE_REDIS_URL=redis://127.0.0.1:6380

AI_CACHE_ENABLED=true
RATE_LIMIT_ENABLED=true

# Background Processing

QUEUE_QUESTIONS_ENABLED=true
QUEUE_REPORTS_ENABLED=true

# Resume Configuration

RESUME_MAX_FILE_SIZE_BYTES=5242880
RESUME_STORE_PRIVATE_ASSET=false
RESUME_RETENTION_DAYS=90

# Optional Vector Retrieval

RESUME_VECTOR_RETRIEVAL_ENABLED=false

# Server

NODE_ENV=development
PORT=8000

FRONTEND_URL=http://localhost:3000,http://localhost:5173
```

Docker Compose overrides the relevant Redis URLs, queue flags,
and runtime environment for container execution.

---

## 9. Frontend Environment Configuration

Location:

```text
frontend/interview-prep-ai/.env
```

```env
VITE_API_URL=http://localhost:8000

VITE_EMAILJS_SERVICE_ID=your_service_id
VITE_EMAILJS_TEMPLATE_ID=your_template_id
VITE_EMAILJS_PUBLIC_KEY=your_public_key

VITE_CONTACT_EMAIL=your-email@example.com
VITE_CONTACT_GITHUB_URL=https://github.com/your-username
VITE_CONTACT_GITHUB_USERNAME=your-username

VITE_CONTACT_LINKEDIN_URL=https://www.linkedin.com/in/your-profile/
VITE_CONTACT_PROJECT_URL=https://github.com/your-username/ASAP-AI-INTERVIEWER
```

The frontend API URL should point to the backend base URL.

Correct:

```env
VITE_API_URL=http://localhost:8000
```

The frontend API paths already include their respective
`/api/...` namespaces.

Do not append `/api` to the base URL unless the application
client is intentionally reconfigured to expect that format.

---

## 10. Running the Application — Docker Compose

Docker Compose is the recommended full-stack execution method.

### Step 1 — Start Docker

Ensure Docker Desktop or Docker Engine is running.

```bash
docker info
```

### Step 2 — Build and Start All Containers

From the repository root:

```bash
docker compose --env-file frontend/interview-prep-ai/.env up --build -d --wait
```

Using the frontend environment file explicitly allows Compose
to interpolate its public frontend Docker build arguments.

Backend credentials are loaded separately through the backend
service's configured `env_file`.

For default frontend configuration, the shorter command is:

```bash
docker compose up --build -d --wait
```

Do not separately start the Node.js backend or BullMQ workers
when running the complete Compose stack.

They are already running inside containers.

### Step 3 — Verify Container Status

```bash
docker compose ps
```

Expected application containers:

```text
asap-ai-frontend
asap-ai-backend
asap-ai-redis
asap-ai-redis-queue
asap-ai-resume-worker
asap-ai-question-worker
asap-ai-report-worker
```

All seven services should start with healthy status once
their health checks complete.

### Step 4 — Access the Application

| Component | URL |
|---|---|
| Docker Frontend | http://localhost:3000 |
| Express Backend | http://localhost:8000 |
| Backend Health | http://localhost:8000/health |
| Frontend Health | http://localhost:3000/healthz |

The backend does not define a generic `GET /api` endpoint.

Receiving `Cannot GET /api` at that URL does not necessarily
mean the backend is unavailable.

Use `/health` or a supported API endpoint.

### Step 5 — Verify Redis

```bash
docker compose exec redis redis-cli ping

docker compose exec redis-queue redis-cli ping
```

Expected response:

```text
PONG
```

Check the dedicated queue Redis eviction policy:

```bash
docker compose exec redis-queue redis-cli CONFIG GET maxmemory-policy
```

Expected policy:

```text
noeviction
```

### Step 6 — Inspect Logs

All services:

```bash
docker compose logs --tail=100
```

Backend:

```bash
docker compose logs -f backend
```

Background workers:

```bash
docker compose logs -f resume-worker question-worker report-worker
```

Press `Ctrl+C` to stop following logs without stopping the containers.

### Step 7 — Stop or Restart Services

Stop the application while retaining containers and volumes:

```bash
docker compose stop
```

Start existing services again:

```bash
docker compose start
```

Remove application containers and networks while retaining
named volumes:

```bash
docker compose down
```

Avoid using `docker compose down -v` unless intentionally
removing stored Redis and upload data.

---

## 11. Applying Configuration and Source Changes

Different changes require different container operations.

### Backend Credential or Environment Changes

After modifying `backend/.env`:

```bash
docker compose up -d --force-recreate backend resume-worker question-worker report-worker
```

Recreation ensures that containers receive updated environment
variables.

A simple `docker compose restart` does not reload modified
container environment configuration.

### Backend Source Code Changes

```bash
docker compose up --build -d --wait backend resume-worker question-worker report-worker
```

The API and workers share the backend image.

### Frontend Source Code Changes

```bash
docker compose --env-file frontend/interview-prep-ai/.env up --build -d --wait frontend
```

### Frontend Environment Changes

Vite variables are compiled into the frontend build.

After modifying `VITE_API_URL` or another frontend environment
variable, rebuild the frontend image:

```bash
docker compose --env-file frontend/interview-prep-ai/.env up --build -d --wait frontend
```

Restarting an existing Nginx container does not rebuild
the compiled React application.

---

## 12. Hybrid Development — Vite Frontend with Docker Backend

This setup is useful when actively modifying frontend components.

Keep the Docker backend, Redis services, and workers running.

Install frontend dependencies:

```bash
npm --prefix frontend/interview-prep-ai ci
```

Run the Vite development server:

```bash
npm --prefix frontend/interview-prep-ai run dev
```

Open:

```text
http://localhost:5173
```

The Vite development frontend communicates with the existing
Docker backend:

```text
http://localhost:8000
```

The Nginx frontend may remain running on port 3000.

There is no need to start another backend or another set of workers.

---

## 13. Native Development — Without Application Containers

This alternative runs Node.js and Vite directly on the host.

Use it when developing backend services with Nodemon.

### Step 1 — Stop the Full Application Stack

If the application Compose stack is running, stop it first:

```bash
docker compose stop
```

Do not run both the Docker backend and native backend on
the same host port.

Use a separate development database where possible.

### Step 2 — Install Dependencies

From the repository root:

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend/interview-prep-ai ci
```

### Step 3 — Start Dedicated Development Redis Instances

Create host-accessible Redis containers on separate development
ports to avoid conflicts with the isolated test Redis instances.

```bash
docker run -d --name asap-dev-cache -p 127.0.0.1:16379:6379 redis:7-alpine
```

```bash
docker run -d --name asap-dev-queue -p 127.0.0.1:16380:6379 redis:7-alpine redis-server --maxmemory-policy noeviction
```

These containers are intended for local development.

If they already exist and are stopped, start them instead of
creating duplicates:

```bash
docker start asap-dev-cache asap-dev-queue
```

Configure the native backend environment:

```env
NODE_ENV=development

PORT=8000

REDIS_ENABLED=true
REDIS_URL=redis://127.0.0.1:16379
QUEUE_REDIS_URL=redis://127.0.0.1:16380

QUEUE_QUESTIONS_ENABLED=true
QUEUE_REPORTS_ENABLED=true
```

### Step 4 — Start Backend

Terminal 1:

```bash
cd backend
npm run dev
```

### Step 5 — Start Resume Worker

Terminal 2:

```bash
cd backend
npm run worker:resume:dev
```

### Step 6 — Start Question Generation Worker

Terminal 3:

```bash
cd backend
npm run worker:questions:dev
```

### Step 7 — Start Assessment Report Worker

Terminal 4:

```bash
cd backend
npm run worker:reports:dev
```

### Step 8 — Start Frontend

Terminal 5:

```bash
cd frontend/interview-prep-ai
npm run dev
```

Application URL:

```text
http://localhost:5173
```

Backend URL:

```text
http://localhost:8000
```

### Step 9 — Stop Native Development

Stop each Node.js process using `Ctrl+C`.

Stop the separate development Redis containers:

```bash
docker stop asap-dev-cache asap-dev-queue
```

These instructions do not remove the development containers.

Native development Redis data should not be treated as
production-persistent infrastructure.

---

## 14. Automated Testing Setup

The project includes:

- Backend unit tests.
- HTTP integration tests.
- Redis and BullMQ integration tests.
- Regression tests.
- React component tests.
- Playwright E2E tests.
- Accessibility tests.
- Visual regression tests.
- Coverage reporting.
- Dependency and filesystem security checks.
- Docker smoke verification.

### Install Test Dependencies

From the repository root:

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend/interview-prep-ai ci
```

Install Chromium for Playwright:

```bash
npx playwright install chromium
```

On a fresh Linux machine, browser system dependencies
may also need installation.

### Isolated Test Redis

Start the dedicated test infrastructure:

```bash
docker compose -f docker-compose.test.yml up -d --wait
```

Test-only Redis services:

| Container | Host Port |
|---|---:|
| asap-test-redis-cache | 6379 |
| asap-test-redis-queue | 6380 |

These services are separate from the main application Redis
containers.

Ensure the host ports are not occupied by unrelated Redis
instances before starting test infrastructure.

### Run Strict CI Tests

```bash
npm run test:ci:strict
```

Strict test mode fails when required Redis integration tests
are skipped.

### Run Individual Test Suites

```bash
npm run test:unit
npm run test:integration
npm run test:regression
npm run test:frontend
npm run test:e2e
npm run test:a11y
npm run test:visual
npm run test:coverage
npm run test:security
npm run test:performance
npm run test:docker
```

### Real-Stack Smoke Tests

With the complete application Compose stack running:

```bash
npm run test:e2e:real
```

This is an opt-in test against the actual running application
and may use external service credentials and API quotas.

Use a dedicated verification environment and review the
test's synthetic account behavior before execution.

### Clean Up Test Infrastructure

```bash
docker compose -f docker-compose.test.yml down
```

This removes the dedicated test infrastructure without
stopping the standard application Compose stack.

See:

[Testing Guide](docs/TESTING.md)

---

## 15. Jenkins CI/CD Setup

The Jenkins environment is independent of the application stack.

It uses:

- Jenkins controller.
- Dedicated inbound Docker agent.
- Java 21.
- Node.js 24.
- Docker CLI and Compose.
- Trivy.
- Playwright Chromium.
- Jenkins-managed Docker Hub credentials.

Configuration files:

```text
jenkins/
├── agent/
├── docker-compose.yml
├── .env.example
├── security-allowlist.json
└── README.md

Jenkinsfile
```

The Jenkins environment has its own credential configuration.

Do not reuse application authentication secrets as
Jenkins agent connection secrets.

Do not mount the Docker daemon socket on the Jenkins controller.

The dedicated build agent has Docker access for trusted
pipeline operations.

### Pipeline Configuration

```text
Job: ASAP-CICD

Definition: Pipeline script from SCM

Repository:
https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git

Branch: */main

Script Path: Jenkinsfile

Agent Label: asap-docker-agent

SCM Polling: H/5 * * * *
```

### Image Publication

Routine verification builds keep:

```text
PUBLISH_IMAGES=false
```

Publishing requires explicit authorization and successful
quality gate execution.

The registry credential is stored in Jenkins as:

```text
dockerhub-credentials
```

View Jenkins locally:

```text
http://localhost:8080
```

References:

- [Jenkins Setup Guide](jenkins/README.md)
- [CI/CD Architecture Guide](docs/CICD.md)

---

## 16. Browser and Voice Compatibility

Interactive voice mode uses browser speech APIs.

Recommended browser:

- Google Chrome.
- Microsoft Edge.

Actual speech recognition and synthesis availability depends
on the browser, operating system, installed voices, and
microphone permissions.

### Voice Verification

1. Open the application in a supported browser.
2. Create an interactive voice mock interview.
3. Allow microphone access when requested.
4. Confirm that the AI question is spoken aloud.
5. Confirm that microphone input generates a transcript.
6. Edit and submit the transcript.
7. Confirm contextual follow-up question generation.
8. Complete the interview and open the assessment report.

Text mode remains available when speech recognition is
unsupported or microphone permissions are denied.

### Privacy

The application does not implement server-side raw microphone
audio recording.

Browser speech recognition may use a browser vendor's remote
speech processing service.

Candidates can use text mode instead of voice interaction.

In production, use HTTPS for browser functionality that
requires a secure context.

---

## 17. Troubleshooting

### Docker Engine Not Running

Check:

```bash
docker info
```

Start Docker Desktop or the appropriate Docker Engine service
before creating containers.

### Backend Port Already in Use

Check whether the Docker backend is already running:

```bash
docker compose ps
```

On Windows, inspect port 8000:

```powershell
Get-NetTCPConnection -LocalPort 8000 -State Listen
```

Do not start a second backend on the same port.

### MongoDB Connection Error

Verify:

- `MONGO_URI`.
- Database user credentials.
- Database network access.
- Internet connectivity.
- URI encoding of special password characters.
- Container access to the configured database endpoint.

Inspect:

```bash
docker compose logs --tail=100 backend
```

### Redis Connection Error

Check the appropriate Redis services:

```bash
docker compose exec redis redis-cli ping
docker compose exec redis-queue redis-cli ping
```

Verify whether the backend is running on the host or in Docker.

Use the corresponding Redis addresses.

### Resume Processing Stuck in Queued State

Check the resume worker:

```bash
docker compose logs --tail=100 resume-worker
```

Confirm:

- Queue Redis health.
- Resume worker readiness.
- Valid AI provider credentials.
- Processing record status.

### Question Generation or Reports Not Completing

Check the corresponding worker services:

```bash
docker compose logs --tail=100 question-worker report-worker
```

If the queues are online but the workers are stopped, accepted
jobs may remain pending.

Start the missing workers:

```bash
docker compose up -d resume-worker question-worker report-worker
```

### AI Rate Limit or Model Error

Verify:

- Gemini and Groq credentials.
- Configured model availability.
- Provider quotas.
- Primary and fallback provider configuration.
- Configured timeout settings.

Check backend and worker logs for structured AI error categories.

### Cloudinary Upload Forbidden

Verify that:

- The configured cloud name is correct.
- The API key belongs to that product environment.
- The API secret matches the key.
- The credentials permit the required upload operations.

Run the optional live Cloudinary smoke test after correcting
the configuration.

### Frontend Cannot Connect to Backend

Verify:

```env
VITE_API_URL=http://localhost:8000
```

Check backend health:

```text
http://localhost:8000/health
```

For the Docker frontend, rebuild the image if the Vite
configuration has changed.

### Browser Shows AI Speaking Without Audio

Check:

- Browser audio output.
- System volume.
- Available speech synthesis voices.
- Browser speech permissions and compatibility.
- Text-mode fallback.

Try replaying the question.

### Integration Tests Skip Redis Verification

Start isolated test Redis:

```bash
docker compose -f docker-compose.test.yml up -d --wait
```

Then run:

```bash
npm run test:ci:strict
```

### Existing MongoDB Idempotency Index Conflict

Inspect existing indexes using:

```bash
node scripts/inspect-mongo-indexes.mjs
```

Review the migration dry run:

```bash
node scripts/migrate-atlas-partial-indexes.mjs
```

Do not apply index changes without reviewing the target database,
taking an appropriate backup, and approving the migration.

---

## 18. Production Deployment Preparation

The intended production topology is:

| Component | Planned Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | MongoDB Atlas |
| Cloud Storage | Cloudinary |
| Application Redis | Hosted compatible Redis |
| Queue Redis | Hosted BullMQ-compatible Redis |
| Background Workers | Persistent worker hosting |
| CI/CD | Jenkins |
| Image Registry | Docker Hub |

### Production Backend Settings

Configure private variables in the backend hosting platform.

Example:

```env
NODE_ENV=production

FRONTEND_URL=https://your-frontend-domain

MONGO_URI=your_production_database_uri
JWT_SECRET=your_production_jwt_secret

REDIS_URL=rediss://your-hosted-cache-connection
QUEUE_REDIS_URL=rediss://your-hosted-queue-connection
```

Use the host-provided `PORT` variable where required.

Do not set `VERCEL=1` for a conventional Render-hosted
Express server.

The backend binds its HTTP port in both development and
production when launched normally.

The `VERCEL=1` setting is specifically used for the
serverless application export behavior.

### Production Frontend Settings

Configure in Vercel:

```env
VITE_API_URL=https://your-backend-domain
```

Add public EmailJS and contact settings as required.

### Hosted Worker Requirements

Persistent BullMQ workers require:

- Reliable Node.js process execution.
- Access to the same appropriate MongoDB database.
- Access to the configured queue Redis.
- Consistent queue names.
- Required AI credentials.
- Worker health and restart policies.

A dedicated worker must remain available for resume processing.

Hosting a frontend and backend alone does not guarantee
that asynchronous interview functions will operate.

Review hosting costs and provider restrictions before selecting
the final worker deployment topology.

---

## 19. Security Checklist

Before committing or deploying:

- [ ] Actual `.env` files are ignored by Git.
- [ ] Placeholder credentials have been replaced.
- [ ] JWT secrets are strong and environment-specific.
- [ ] Backend secrets are not exposed in frontend variables.
- [ ] MongoDB network access is restricted appropriately.
- [ ] Redis production connections use appropriate authentication and TLS.
- [ ] Queue Redis supports BullMQ and the required memory policy.
- [ ] Cloudinary credentials have appropriate permissions.
- [ ] Private resumes are not uploaded as public assets.
- [ ] Production frontend origins are reviewed.
- [ ] Production database index migration is reviewed and approved.
- [ ] Optional vector retrieval remains disabled until verified.
- [ ] Security scans and mandatory tests pass.
- [ ] Browser voice and microphone functionality is manually verified.
- [ ] All required production workers are available.

---

## 20. Related Documentation

- [README](README.md)
- [Architecture Overview](ARCHITECTURE.md)
- [API Contracts](docs/API_CONTRACTS.md)
- [Docker Deployment Guide](docs/DOCKER_DEPLOYMENT.md)
- [Jenkins Setup Guide](jenkins/README.md)
- [CI/CD Architecture](docs/CICD.md)
- [Testing Guide](docs/TESTING.md)
- [Atlas Vector Search](docs/ATLAS_VECTOR_SEARCH.md)
- [Assessment Rubrics](docs/ASSESSMENT_RUBRICS.md)

---

**Project:** ASAP AI Interviewer

**Maintainer:** Aryan Kumar

**Recommended Local Environment:** Docker Compose

**Current Release Status:** Docker images published through Jenkins;
public production deployment pending.