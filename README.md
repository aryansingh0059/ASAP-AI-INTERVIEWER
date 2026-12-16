<div align="center">

# ASAP AI Interviewer

### AI-Powered Technical Interview Preparation & Adaptive Mock Interview Platform

Prepare smarter. Practice with AI. Evaluate your performance. Improve with personalized feedback.

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express.js-5-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

[![Gemini](https://img.shields.io/badge/Google-Gemini-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Groq](https://img.shields.io/badge/Groq-LLM-F55036?style=for-the-badge)](https://groq.com/)
[![LangChain](https://img.shields.io/badge/LangChain.js-1C3C3C?style=for-the-badge&logo=langchain&logoColor=white)](https://www.langchain.com/)
[![LangGraph](https://img.shields.io/badge/LangGraph-AI_Workflows-1C3C3C?style=for-the-badge)](https://www.langchain.com/langgraph)

[![Redis](https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![BullMQ](https://img.shields.io/badge/BullMQ-Background_Jobs-D32F2F?style=for-the-badge)](https://bullmq.io/)
[![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![Jenkins](https://img.shields.io/badge/Jenkins-CI%2FCD-D24939?style=for-the-badge&logo=jenkins&logoColor=white)](https://www.jenkins.io/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E_Testing-2EAD33?style=for-the-badge)](https://playwright.dev/)
[![Trivy](https://img.shields.io/badge/Trivy-Security_Scanning-1904DA?style=for-the-badge)](https://trivy.dev/)

[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![CI/CD](https://img.shields.io/badge/Jenkins_Build_%2319-Passed-brightgreen)](docs/CICD.md)
[![Docker Hub](https://img.shields.io/badge/Docker_Hub-Images_Published-2496ED?logo=docker&logoColor=white)](https://hub.docker.com/r/aryan172005/asap-ai-backend)

[Getting Started](#getting-started) ·
[Features](#key-features) ·
[Architecture](#system-architecture) ·
[Testing](#testing--quality-assurance) ·
[CI/CD](#jenkins-cicd-pipeline) ·
[Report Issue](https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER/issues)

</div>

---

## Overview

**ASAP AI Interviewer** is a full-stack, AI-powered interview preparation
platform designed to help students, fresh graduates, and software engineering
professionals prepare for technical, project-based, behavioral, and HR interviews.

The platform combines generative AI, resume intelligence, adaptive conversational
workflows, browser-based voice interaction, and structured performance evaluation
to deliver personalized interview preparation.

Unlike a conventional question-generation application, ASAP supports three
independent preparation modes backed by a shared AI orchestration layer,
persistent data storage, distributed caching, and asynchronous background workers.

The project also incorporates software engineering practices such as automated
testing, containerized infrastructure, vulnerability scanning, security quality
gates, and Jenkins-based CI/CD with Docker Hub image publication.

---

## Table of Contents

- [Key Features](#key-features)
- [Interview Preparation Modes](#interview-preparation-modes)
- [System Architecture](#system-architecture)
- [Generative AI Architecture](#generative-ai-architecture)
- [Resume Intelligence and RAG](#resume-intelligence-and-rag)
- [Redis and BullMQ](#redis-and-bullmq)
- [Assessment and Scoring](#assessment-and-scoring)
- [Technology Stack](#technology-stack)
- [Security and Reliability](#security-and-reliability)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Docker Architecture](#docker-architecture)
- [API Endpoints](#api-endpoints)
- [Testing and Quality Assurance](#testing--quality-assurance)
- [Jenkins CI/CD Pipeline](#jenkins-cicd-pipeline)
- [Docker Hub](#docker-hub)
- [Project Structure](#project-structure)
- [Deployment Status](#deployment-status)
- [Documentation](#documentation)
- [Future Roadmap](#future-roadmap)
- [License and Attribution](#license--attribution)

---

## Key Features

| Feature | Description |
|---|---|
| Domain-Based Preparation | Generate interview questions based on role, experience, and technology stack |
| Resume Intelligence | Upload PDF resumes and extract structured skills, experience, and project information |
| Resume-Based Preparation | Generate personalized questions grounded in the uploaded resume |
| Interactive AI Interviews | Conduct adaptive mock interviews with contextual follow-up questions |
| Voice Interview Mode | Browser-based speech recognition and text-to-speech interaction |
| Text Interview Mode | Accessible alternative to voice-based interviews |
| AI Concept Explanations | Detailed explanations with Markdown and syntax-highlighted code |
| Assessment Reports | Structured feedback, weighted scores, strengths, and improvement recommendations |
| Performance Analytics | Track interview history, topic performance, and rubric-specific score trends |
| Multi-Provider AI | Gemini and Groq routing, model rotation, retries, and fallback |
| Redis Caching | Reduce repeated AI requests and improve response efficiency |
| Distributed Job Processing | Independent BullMQ workers for resource-intensive operations |
| Authentication | JWT-based authentication and bcrypt password hashing |
| Session Management | Save questions, pin important topics, and maintain personal notes |
| Containerized Infrastructure | Docker Compose orchestration of seven application services |
| Automated QA | Unit, integration, regression, E2E, accessibility, and visual testing |
| DevSecOps Pipeline | Jenkins CI/CD, Trivy scanning, security gates, and Docker Hub publication |

---

## Interview Preparation Modes

### Mode 1 — Domain & Technology Stack Preparation

Generate personalized technical interview questions based on:

- Target job role.
- Years of experience.
- Technologies and focus topics.
- Desired number of questions.

Features include:

- AI-generated questions and detailed answers.
- On-demand concept explanations.
- Markdown and syntax-highlighted code snippets.
- Saved preparation sessions.
- Question pinning and personal notes.
- Additional question generation.

### Mode 2 — Resume-Based Interview Preparation

Upload a resume and generate preparation material tailored to your
actual professional experience.

The resume intelligence pipeline supports:

- PDF upload and validation.
- Text extraction and sanitization.
- Structured resume analysis.
- Skills and project identification.
- Resume-grounded interview questions.
- Background processing and retry support.
- Direct context retrieval for shorter resumes.
- Optional MongoDB Atlas Vector Search for semantic retrieval.

### Mode 3 — Interactive AI Mock Interview

Experience an adaptive mock interview powered by LangGraph.js.

The interviewer can:

- Ask contextual interview questions.
- Accept answers through voice or text.
- Generate relevant follow-up questions.
- Adapt subsequent questions to candidate responses.
- Maintain interview state across conversational turns.
- Support question skipping and interview completion.
- Generate structured assessment reports.

Supported assessment categories:

- Technical
- Project-Based
- Behavioral
- HR
- Mixed

> Voice functionality uses browser speech recognition and speech synthesis.
> Availability depends on browser support and microphone permissions.
> Text mode provides an alternative when speech APIs are unavailable.

---

## System Architecture

ASAP AI Interviewer uses a unified Node.js backend with independent
background workers and external AI providers.

```mermaid
flowchart TD
    User["Candidate"] --> Frontend["React + Vite Frontend"]

    Frontend --> API["Node.js + Express REST API"]

    API --> Auth["JWT Authentication and Validation"]

    Auth --> Mode1["Domain Preparation"]
    Auth --> Mode2["Resume Preparation"]
    Auth --> Mode3["Interactive Mock Interview"]

    Mode1 --> AI["AI Provider Router"]
    Mode2 --> LangChain["LangChain.js"]
    Mode3 --> LangGraph["LangGraph.js"]

    LangChain --> AI
    LangGraph --> AI

    AI --> Gemini["Google Gemini"]
    AI --> Groq["Groq LLM API"]

    API --> MongoDB[("MongoDB Atlas")]
    API --> Cache[("Redis Cache and Rate Limiting")]
    API --> Cloudinary["Cloudinary Storage"]

    Mode2 --> Queue["BullMQ Job Queues"]
    Mode3 --> Queue

    Queue --> QueueRedis[("Dedicated Queue Redis")]

    QueueRedis --> ResumeWorker["Resume Worker"]
    QueueRedis --> QuestionWorker["Question Generation Worker"]
    QueueRedis --> ReportWorker["Assessment Report Worker"]

    ResumeWorker --> LangChain
    QuestionWorker --> AI
    ReportWorker --> AI

    ResumeWorker --> MongoDB
    QuestionWorker --> MongoDB
    ReportWorker --> MongoDB

    LangGraph --> MongoDB
```

### Architectural Principles

- Separation of synchronous requests and background jobs.
- Persistent data stored in MongoDB.
- Independent cache and queue Redis instances.
- Modular AI provider abstraction.
- Stateful conversational workflows.
- Structured AI output validation.
- Explicit resource ownership checks.
- Containerized and independently managed worker processes.
- Failure recovery and bounded retry policies.

---

## Generative AI Architecture

The application uses LangChain.js and a provider-routing abstraction
to communicate with multiple LLM providers.

```mermaid
flowchart LR
    A["Application Request"] --> B["AI Service Layer"]
    B --> C["Provider Router"]

    C --> D["Primary Provider"]
    C --> E["Fallback Provider"]

    D --> F["Gemini"]
    E --> G["Groq"]

    F --> H["Structured Response Validation"]
    G --> H

    H --> I{"Valid Response?"}

    I -->|Yes| J["Application Result"]
    I -->|No| K["Bounded Retry or Controlled Error"]

    K --> C
```

### AI Reliability Features

- Configurable primary and fallback providers.
- Round-robin model rotation.
- Bounded automatic retries.
- Request and per-attempt timeouts.
- Rate-limit handling.
- Zod-based structured response validation.
- Redis-backed response caching.
- Cache locking to reduce duplicate generation.
- Structured AI operation logging.
- Controlled error handling when providers are unavailable.

### LangGraph Interview Orchestration

LangGraph.js manages interactive interview workflows, including:

- Interview state.
- Current question and conversational context.
- Candidate answer processing.
- Follow-up question decisions.
- Question progression.
- Interview completion.
- MongoDB-backed checkpoint persistence.

Individual conversational turns use the synchronous AI workflow,
while post-interview assessment generation can be delegated to BullMQ.

---

## Resume Intelligence and RAG

The resume preparation system uses document processing and contextual
AI generation to ground interview questions in candidate-provided information.

```mermaid
flowchart TD
    A["Resume PDF Upload"] --> B["File Validation"]
    B --> C["BullMQ Resume Queue"]
    C --> D["Resume Processing Worker"]

    D --> E["PDF Text Extraction"]
    E --> F["Text Sanitization and Structured Analysis"]

    F --> G[("MongoDB Resume Storage")]
    G --> H{"Retrieval Strategy"}

    H -->|Direct Context| I["Resume Context"]
    H -->|Optional Vector Search| J["Text Chunking and Embeddings"]

    J --> K[("Atlas Vector Search")]
    K --> I

    I --> L["LangChain Question Generation"]
    L --> M["Personalized Interview Questions"]
```

### Resume Processing Capabilities

- PDF file size and type validation.
- Sanitized text extraction.
- Structured resume analysis.
- Resume-derived skills and project context.
- Configurable document retention.
- Optional authenticated Cloudinary storage for original PDFs.
- Background processing with job status tracking.
- Failed job retry support.

### Retrieval Strategy

The application supports two approaches:

1. **Direct Context Retrieval:** Uses extracted resume content directly,
   avoiding unnecessary embedding and vector-search overhead for shorter documents.
2. **Optional Semantic Retrieval:** Uses text chunking, Gemini embeddings,
   and MongoDB Atlas Vector Search for relevant context retrieval.

The vector-search implementation uses MongoDB's native `$vectorSearch`
aggregation pipeline with user and resume-specific filtering.

> **Note:** Vector retrieval is disabled by default. A compatible Atlas vector
> index must be configured and validated before enabling it in production.

See [Atlas Vector Search Guide](docs/ATLAS_VECTOR_SEARCH.md).

---

## Redis and BullMQ

The application uses two separate Redis services to isolate caching
operations from durable background job processing.

| Redis Instance | Responsibility |
|---|---|
| Application Redis | AI response caching, distributed rate limiting, and ephemeral interview state |
| Queue Redis | BullMQ job storage, retries, scheduling, and worker coordination |

The queue Redis instance uses the `noeviction` memory policy to prevent
job keys from being evicted under memory pressure.

### Background Workers

| Worker | Queue | Responsibility |
|---|---|---|
| Resume Worker | `resume-processing` | PDF extraction and structured resume analysis |
| Question Generation Worker | `question-generation` | Asynchronous resume-based question generation |
| Assessment Report Worker | `interview-report` | Post-interview evaluation and report generation |

### Job Processing Workflow

```mermaid
sequenceDiagram
    participant U as Candidate
    participant A as Express API
    participant Q as BullMQ
    participant W as Worker
    participant AI as AI Provider
    participant DB as MongoDB

    U->>A: Submit processing request
    A->>DB: Create processing record
    A->>Q: Enqueue job
    A-->>U: Return accepted status

    Q->>W: Dispatch job
    W->>AI: Process AI operation
    AI-->>W: Structured result
    W->>DB: Persist completed result

    U->>A: Check processing status
    A->>DB: Retrieve status and result
    A-->>U: Return completed response
```

### Queue Reliability

- Configurable worker concurrency.
- Automatic job retries.
- Retry backoff.
- Idempotent job processing.
- Stale job reconciliation.
- Separate queue infrastructure.
- Worker heartbeat monitoring.
- Graceful shutdown.
- Synchronous fallback for supported operations.

---

## Assessment and Scoring

The platform generates structured evaluation reports after interactive
mock interviews.

The AI provides criterion-level evaluations and evidence-based feedback,
while the backend calculates weighted scores deterministically.

### Example Technical Interview Rubric

| Evaluation Criterion | Weight |
|---|---:|
| Technical Accuracy | 35% |
| Conceptual Understanding | 25% |
| Answer Relevance | 15% |
| Problem-Solving Ability | 15% |
| Communication Clarity | 10% |
| **Total** | **100%** |

Different interview categories use their own versioned assessment rubrics.

### Scoring Formula

```text
Weighted Turn Score = Sum(Criterion Score × Criterion Weight)

Overall Interview Score = Sum(Turn Scores) / Total Questions
```

Skipped questions contribute zero to the overall session score.

### Assessment Report Features

- Overall interview score.
- Individual question evaluation.
- Criterion-level scores.
- Strengths and missing concepts.
- Suggested improved answers.
- Topic-wise performance.
- Answered and skipped question statistics.
- Historical performance trends.
- Rubric-version-specific analytics.

> Assessment scores are intended for educational interview preparation.
> They are not validated hiring decisions or employment predictions.

See [Assessment Rubrics and Scoring](docs/ASSESSMENT_RUBRICS.md).

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React 19, Vite 6, Tailwind CSS 4 |
| Routing | React Router |
| HTTP Client | Axios |
| Backend | Node.js 24, Express.js 5 |
| Database | MongoDB Atlas, Mongoose 9 |
| Generative AI | Google Gemini, Groq |
| AI Frameworks | LangChain.js, LangGraph.js |
| Embeddings and Retrieval | Gemini Embeddings, MongoDB Atlas Vector Search |
| Validation | Zod |
| Authentication | JWT, bcryptjs |
| Caching | Redis, ioredis |
| Background Processing | BullMQ |
| Document Processing | pdf-parse |
| File Uploads | Multer 2, Cloudinary 2 |
| Voice Interaction | Web Speech API |
| Containerization | Docker, Docker Compose |
| Web Server | Nginx |
| CI/CD | Jenkins |
| Container Registry | Docker Hub |
| Backend Testing | Node.js Test Runner, Supertest, MongoDB Memory Server |
| Frontend Testing | Vitest, React Testing Library |
| Browser Testing | Playwright |
| Accessibility | axe-core |
| Security Scanning | Trivy, npm audit |
| Planned Hosting | Vercel, Render |

---

## Security and Reliability

Security and reliability controls are integrated into the application
and its automated delivery pipeline.

### Application Security

- JWT authentication.
- Password hashing using bcrypt.
- Resource ownership validation.
- Request payload validation.
- NoSQL injection regression protection.
- Distributed authentication and AI rate limiting.
- File size, MIME type, and file signature validation.
- Private resume storage options.
- Environment-based credential management.
- Configurable CORS.
- Structured AI response validation.
- Untrusted resume content isolation within AI prompts.

### Infrastructure Security

- Non-root backend and frontend container execution.
- Multi-stage Docker builds.
- Internal Docker networking.
- Redis services without public host exposure in the application stack.
- Dedicated queue Redis with `noeviction`.
- Secret exclusion from Docker build contexts.
- Jenkins-managed registry credentials.
- Isolated CI test infrastructure.
- Dependency and container vulnerability scanning.
- Controlled Docker Hub publication from the trusted main branch.

### Security Remediation

The project underwent dependency and container security remediation,
including migration to:

- Mongoose 9 and MongoDB Node.js driver 7.
- LangGraph MongoDB Checkpointer 2.
- Multer 2.
- Cloudinary 2.
- Updated frontend and backend container base images.

The documented security review reported:

| Security Metric | Reviewed Result |
|---|---|
| Backend production npm audit | 0 vulnerabilities |
| Frontend production High/Critical npm findings | 0 |
| Fixable High/Critical Trivy findings | 0 |
| Unfixed Critical image findings | 0 |
| Detected secrets | 0 |

Known unfixed operating-system vulnerabilities and remaining moderate
frontend advisories are documented separately and require continued review.

These results represent a reviewed point-in-time baseline, not a permanent
guarantee that the application is vulnerability-free.

See [Security Policy](jenkins/security-allowlist.json) and
[Test Report](docs/TEST_REPORT.md).

---

## Getting Started

### Prerequisites

Install the following tools:

- Node.js 24 LTS.
- npm.
- Git.
- Docker Desktop or Docker Engine.
- Docker Compose v2 or compatible newer version.

External service credentials:

- MongoDB Atlas or another configured MongoDB instance.
- Google Gemini API key.
- Groq API key for multi-provider fallback.
- Cloudinary credentials for media uploads.
- EmailJS credentials, optionally for the contact form.

### 1. Clone the Repository

```bash
git clone https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git
cd ASAP-AI-INTERVIEWER
```

### 2. Configure Environment Variables

Create the environment files from the provided templates.

#### Windows PowerShell

```powershell
Copy-Item backend/.env.example backend/.env

Copy-Item frontend/interview-prep-ai/.env.example `
frontend/interview-prep-ai/.env
```

#### Linux / macOS

```bash
cp backend/.env.example backend/.env

cp frontend/interview-prep-ai/.env.example \
frontend/interview-prep-ai/.env
```

Update the generated files with your own credentials before starting
the application.

### 3. Start the Full Application

Docker Compose is the recommended way to run the complete platform.

```bash
docker compose up --build -d --wait
```

This starts the frontend, backend, two Redis services, and all three
background workers.

### 4. Verify Application Health

```bash
docker compose ps
```

| Service | URL |
|---|---|
| Application | http://localhost:3000 |
| Backend API | http://localhost:8000 |
| Backend Health | http://localhost:8000/health |
| Frontend Health | http://localhost:3000/healthz |

### 5. Inspect Logs

```bash
docker compose logs -f backend
```

```bash
docker compose logs -f resume-worker question-worker report-worker
```

### 6. Stop the Application

```bash
docker compose down
```

Persistent volumes are retained by default.

Avoid using `docker compose down -v` unless you intentionally want to
remove the associated persistent volumes.

---

### Frontend Development

For frontend development with Vite, keep the Docker backend and its
supporting services running:

```bash
npm --prefix frontend/interview-prep-ai ci
npm --prefix frontend/interview-prep-ai run dev
```

Open:

```text
http://localhost:5173
```

The frontend uses `VITE_API_URL` to communicate with the backend.

---

## Environment Variables

### Backend Configuration

Location: `backend/.env`

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT signing secret |
| `GEMINI_API_KEY` | Gemini API authentication |
| `GEMINI_MODEL` | Default Gemini model |
| `GEMINI_MODEL_LIST` | Configurable Gemini model rotation |
| `GROQ_API_KEY` | Groq API authentication |
| `GROQ_MODEL` | Default Groq model |
| `GROQ_MODEL_LIST` | Configurable Groq model rotation |
| `AI_PRIMARY_PROVIDER` | Primary AI provider |
| `AI_FALLBACK_PROVIDER` | Fallback AI provider |
| `AI_REQUEST_TIMEOUT_MS` | Overall AI request timeout |
| `AI_ATTEMPT_TIMEOUT_MS` | Per-attempt timeout |
| `AI_MAX_RETRIES` | Maximum retry configuration |
| `REDIS_ENABLED` | Enable Redis integration |
| `REDIS_URL` | Application Redis connection |
| `QUEUE_REDIS_URL` | Dedicated BullMQ Redis connection |
| `AI_CACHE_ENABLED` | Enable AI response caching |
| `RATE_LIMIT_ENABLED` | Enable rate limiting |
| `QUEUE_QUESTIONS_ENABLED` | Enable asynchronous question generation |
| `QUEUE_REPORTS_ENABLED` | Enable asynchronous assessment generation |
| `RESUME_VECTOR_RETRIEVAL_ENABLED` | Enable optional vector retrieval |
| `RESUME_STORE_PRIVATE_ASSET` | Enable private resume PDF storage |
| `RESUME_RETENTION_DAYS` | Resume retention configuration |
| `GEMINI_EMBEDDING_MODEL` | Embedding model configuration |
| `ATLAS_VECTOR_INDEX_NAME` | Atlas vector index name |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary environment |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `FRONTEND_URL` | Allowed frontend origins |
| `NODE_ENV` | Application environment |
| `PORT` | Backend port |

For all supported variables, refer to
[backend/.env.example](backend/.env.example).

### Frontend Configuration

Location: `frontend/interview-prep-ai/.env`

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

See [Frontend Environment Template](frontend/interview-prep-ai/.env.example).

> Never commit actual `.env` files or private credentials.
> Variables prefixed with `VITE_` are exposed to the browser and must not
> contain backend secrets.
>
> Docker frontend build arguments are supplied through the Compose environment.
> Rebuild the frontend image after changing `VITE_API_URL`.

---

## Docker Architecture

The application is orchestrated through Docker Compose with seven
independent services.

```mermaid
flowchart TD
    Browser["Browser"] --> Frontend["Nginx Frontend :3000"]
    Browser --> Backend["Express API :8000"]

    Backend --> MongoDB[("External MongoDB Atlas")]
    Backend --> Redis["Application Redis"]
    Backend --> QueueRedis["Queue Redis - noeviction"]

    QueueRedis --> W1["Resume Worker"]
    QueueRedis --> W2["Question Worker"]
    QueueRedis --> W3["Report Worker"]

    W1 --> MongoDB
    W2 --> MongoDB
    W3 --> MongoDB
```

### Application Containers

| Container | Responsibility |
|---|---|
| `asap-ai-frontend` | React production bundle served using Nginx |
| `asap-ai-backend` | Express REST API |
| `asap-ai-redis` | Application cache and rate limiting |
| `asap-ai-redis-queue` | BullMQ queue infrastructure |
| `asap-ai-resume-worker` | Resume processing |
| `asap-ai-question-worker` | Question generation |
| `asap-ai-report-worker` | Assessment report generation |

### Docker Infrastructure Features

- Multi-stage Dockerfiles.
- Shared backend image for all worker processes.
- Non-root runtime containers.
- Application and internal Docker networks.
- Persistent Redis volumes.
- Backend health endpoint.
- Nginx health endpoint.
- Worker heartbeat checks.
- Health-based service startup dependencies.
- Graceful process shutdown.
- Separate Redis infrastructure for integration testing.

See [Docker Deployment Guide](docs/DOCKER_DEPLOYMENT.md).

---

## API Endpoints

Base URL:

```text
http://localhost:8000
```

Protected endpoints require an authentication token:

```http
Authorization: Bearer <JWT_TOKEN>
```

### Health

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | API status |
| GET | `/health` | Application dependency health |

### Authentication

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/upload-image` | Public |
| GET | `/api/auth/profile` | Private |
| PATCH | `/api/auth/profile` | Private |
| PUT | `/api/auth/profile` | Private |

### Domain Preparation and AI

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/ai/generate-questions` | Generate interview questions |
| POST | `/api/ai/generate-explanation` | Generate concept explanations |
| POST | `/api/sessions/create` | Create preparation session |
| GET | `/api/sessions/my-sessions` | Retrieve user sessions |
| GET | `/api/sessions/stats` | Retrieve session statistics |
| GET | `/api/sessions/:id` | Retrieve session details |
| DELETE | `/api/sessions/:id` | Delete session |
| POST | `/api/questions/add` | Append questions |
| POST | `/api/questions/:id/pin` | Toggle question pin |
| POST | `/api/questions/:id/note` | Update question notes |

### Resume Management

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/resumes/upload` | Upload resume |
| GET | `/api/resumes` | List user resumes |
| GET | `/api/resumes/:id` | Retrieve resume analysis |
| GET | `/api/resumes/:id/status` | Check processing status |
| PATCH | `/api/resumes/:id` | Update resume analysis |
| POST | `/api/resumes/:id/retry` | Retry processing |
| DELETE | `/api/resumes/:id` | Delete resume |

### Resume-Based Preparation

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/resume-sessions` | Create resume preparation session |
| GET | `/api/resume-sessions/:id/status` | Check generation status |
| POST | `/api/resume-sessions/:id/retry` | Retry question generation |
| POST | `/api/resume-sessions/:id/regenerate` | Regenerate questions |

### Interactive Interviews

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/interviews` | Start mock interview |
| GET | `/api/interviews` | List mock interviews |
| GET | `/api/interviews/:id` | Retrieve interview state |
| POST | `/api/interviews/:id/answer` | Submit candidate answer |
| POST | `/api/interviews/:id/skip` | Skip current question |
| POST | `/api/interviews/:id/end` | Complete interview |

### Reports and Analytics

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/reports/analytics` | Retrieve performance analytics |
| GET | `/api/reports/:interviewId` | Retrieve assessment report |
| GET | `/api/reports/:interviewId/status` | Check report status |
| POST | `/api/reports/:interviewId/retry` | Retry report generation |

All interview, resume, question, session, and report endpoints are
protected and enforce user authentication.

---

## Testing & Quality Assurance

The project implements a multi-layer automated testing strategy.

| Testing Layer | Tools | Responsibility |
|---|---|---|
| Unit Testing | Node.js Test Runner | Business logic, validators, AI services, scoring |
| Integration Testing | Supertest, MongoDB Memory Server | REST APIs and database operations |
| Infrastructure Integration | Redis, BullMQ | Caching, queue processing, worker recovery |
| Regression Testing | Node.js, Vitest | Previously identified defects |
| Frontend Testing | Vitest, React Testing Library | React components and application behavior |
| End-to-End Testing | Playwright | Complete user journeys |
| Accessibility Testing | axe-core, Playwright | Automated accessibility checks |
| Visual Testing | Playwright Snapshots | Responsive UI regression detection |
| Coverage | Node.js Coverage, Vitest V8 | Backend and frontend test coverage |
| Security Testing | npm audit, Trivy | Dependency, filesystem, and image scanning |
| Performance Testing | k6 or Node.js benchmark | Local concurrent HTTP requests |
| Container Smoke Testing | Docker | API health, frontend health, worker readiness |

### Install Testing Dependencies

Run from the repository root:

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend/interview-prep-ai ci

npx playwright install chromium
```

### Individual Test Commands

```bash
npm run test:unit
npm run test:frontend
npm run test:regression
npm run test:integration
npm run test:e2e
npm run test:a11y
npm run test:visual
npm run test:coverage
npm run test:security
npm run test:performance
npm run test:docker
```

### Strict Integration and CI Testing

Start isolated Redis test infrastructure:

```bash
docker compose -f docker-compose.test.yml up -d --wait
```

Execute the strict CI suite:

```bash
npm run test:ci:strict
```

Clean up the test infrastructure:

```bash
docker compose -f docker-compose.test.yml down
```

The strict CI suite fails when mandatory integration or regression
tests are skipped.

### Testing Isolation

Standard automated tests use:

- Isolated MongoDB Memory Server instances.
- Dedicated Redis test containers.
- Deterministic AI provider mocks.
- Mocked Cloudinary operations.
- Isolated browser testing environments.

Live AI and real-stack smoke tests are available separately as opt-in
verification.

### Latest CI Milestone

**Jenkins ASAP-CICD Build #19**

- All 10 pipeline stages completed successfully.
- Strict CI quality gate passed.
- Playwright E2E and accessibility stage passed.
- Coverage and filesystem security stage passed.
- Docker image build and scanning passed.
- Isolated container smoke tests passed.
- Frontend and backend images published to Docker Hub.
- Approximate build duration: 6 minutes and 54 seconds.

See [Testing Guide](docs/TESTING.md) and [Test Report](docs/TEST_REPORT.md)
for detailed verification results and known limitations.

---

## Jenkins CI/CD Pipeline

The project implements a Jenkins-based automated build, test,
security verification, and container publication pipeline.

### CI/CD Architecture

```mermaid
flowchart TD
    A["Developer Git Commit"] --> B["GitHub Repository"]
    B --> C["Jenkins SCM Polling"]
    C --> D["Jenkins Controller"]
    D --> E["Dedicated Docker Build Agent"]

    E --> F["Dependency Installation"]
    F --> G["Isolated Redis Test Infrastructure"]
    G --> H["Unit, Integration and Regression Tests"]
    H --> I["Playwright E2E and Accessibility"]
    I --> J["Coverage and Filesystem Security Scan"]
    J --> K["Docker Image Build"]
    K --> L["Trivy Image Security Scan"]
    L --> M["Container Smoke Tests"]

    M --> N{"Quality Gates Passed?"}

    N -->|No| O["Fail Build and Archive Reports"]
    N -->|Yes| P{"Publication Approved?"}

    P -->|No| Q["Successful CI Build"]
    P -->|Yes| R["Verify Trusted Main Revision"]

    R --> S["Publish Backend and Frontend Images"]
    S --> T["Docker Hub"]

    T --> U["Archive Release Metadata"]
    U --> V["Cleanup Temporary Infrastructure"]
```

### Pipeline Stages

| Stage | Description |
|---|---|
| 1. Checkout Source Code | Retrieve repository source and commit metadata |
| 2. Verify Environment | Validate missing dependencies, Docker access, and environment prerequisites |
| 3. Install Dependencies & Playwright | Reproducible npm installs and Chromium readiness |
| 4. Start Isolated Test Infrastructure | Start dedicated Redis test services |
| 5. Strict CI Gate | Unit, integration, regression, frontend, and security checks |
| 6. Playwright E2E & Accessibility | Browser journeys and automated accessibility validation |
| 7. Coverage & Filesystem Security | Code coverage and Trivy filesystem scanning |
| 8. Build & Scan Docker Images | Build and scan frontend and backend images |
| 9. Isolated Container Smoke Tests | Validate API, frontend, database, Redis, and worker health |
| 10. Publish Docker Images | Opt-in Docker Hub publication |
| Post Actions | Archive reports and clean up temporary infrastructure |

### Jenkins Infrastructure

- Containerized Jenkins controller.
- Dedicated inbound Jenkins build agent.
- Java 21.
- Node.js 24.
- Docker CLI and Docker Compose.
- Playwright Chromium.
- Trivy security scanner.
- Isolated per-build Docker networks.
- Jenkins-managed Docker Hub credentials.
- Concurrent build prevention.
- Build timeout and retention policies.

### Automatic CI Trigger

GitHub changes are detected using Jenkins SCM polling:

```groovy
pollSCM('H/5 * * * *')
```

Routine verification builds run without publishing images.

### Controlled Image Publication

Docker Hub publication requires:

- Successful completion of mandatory quality gates.
- Explicit release authorization.
- `PUBLISH_IMAGES=true`.
- Verification of the trusted repository and main branch revision.
- Valid Jenkins-managed registry credentials.

The pipeline uses a standalone publishing guard to validate the
checked-out revision before pushing images.

Images are tagged using build and Git commit metadata:

```text
ci-<BUILD_NUMBER>-<SHORT_GIT_SHA>
```

An optional versioned release alias can also be published.

### Build Artifacts

Jenkins archives:

- JUnit test reports.
- Playwright test reports.
- Coverage summaries.
- npm audit results.
- Trivy security reports.
- Combined security policy summaries.
- Docker image publication metadata and digests.

See [CI/CD Architecture and Operations Guide](docs/CICD.md) and
[Jenkins Setup Guide](jenkins/README.md).

---

## Docker Hub

Official project container repositories:

| Image | Repository |
|---|---|
| Backend API and Workers | [aryan172005/asap-ai-backend](https://hub.docker.com/r/aryan172005/asap-ai-backend) |
| Frontend | [aryan172005/asap-ai-frontend](https://hub.docker.com/r/aryan172005/asap-ai-frontend) |

The backend image is reused for the Express API and all three
BullMQ workers.

### Download Published Images

Select a published build or release tag from Docker Hub.

```bash
docker pull aryan172005/asap-ai-backend:<published-tag>
docker pull aryan172005/asap-ai-frontend:<published-tag>
```

The published frontend image is built with its configured
`VITE_API_URL`. Rebuild it with the correct backend URL when moving
to a different environment.

Registry image publication is automated through Jenkins after the
required verification and authorization steps.

---

## Project Structure

```text
ASAP-AI-INTERVIEWER/
│
├── backend/
│   ├── config/                 # MongoDB, Redis and Cloudinary configuration
│   ├── controllers/            # REST API request handlers
│   ├── middlewares/            # Authentication, uploads and rate limiting
│   ├── models/                 # Mongoose data models
│   ├── prompts/                # AI prompt templates
│   ├── queues/                 # BullMQ queue configuration
│   ├── routes/                 # Express API routes
│   ├── services/
│   │   ├── ai/                 # AI providers and routing
│   │   ├── assessment/         # Rubrics and report generation
│   │   ├── cache/              # Redis caching services
│   │   ├── interview/          # LangGraph interview orchestration
│   │   └── resume/             # Resume intelligence and retrieval
│   ├── validators/             # Structured schema validation
│   ├── workers/
│   │   ├── resumeWorker.js
│   │   ├── questionGenerationWorker.js
│   │   └── reportWorker.js
│   ├── tests/
│   │   ├── unit/
│   │   ├── integration/
│   │   ├── regression/
│   │   ├── live/
│   │   └── helpers/
│   ├── utils/
│   ├── Dockerfile
│   ├── .env.example
│   ├── package.json
│   └── server.js
│
├── frontend/
│   └── interview-prep-ai/
│       ├── public/
│       ├── src/
│       │   ├── assets/
│       │   ├── components/
│       │   ├── context/
│       │   ├── hooks/
│       │   ├── pages/
│       │   ├── services/
│       │   └── utils/
│       ├── Dockerfile
│       ├── .env.example
│       ├── package.json
│       ├── vite.config.js
│       └── vercel.json
│
├── e2e/                        # Playwright test suites and visual baselines
├── perf/                       # Local performance testing
│
├── jenkins/
│   ├── agent/                  # Custom Jenkins agent image
│   ├── docker-compose.yml      # Jenkins infrastructure
│   ├── security-allowlist.json # Security and release policy
│   ├── .trivyignore
│   ├── .env.example
│   └── README.md
│
├── scripts/                    # CI, security, coverage and migration scripts
│
├── docs/
│   ├── API_CONTRACTS.md
│   ├── ASSESSMENT_RUBRICS.md
│   ├── ATLAS_VECTOR_SEARCH.md
│   ├── CICD.md
│   ├── DOCKER_DEPLOYMENT.md
│   ├── IMPLEMENTATION_ROADMAP.md
│   ├── TESTING.md
│   ├── TEST_PLAN.md
│   ├── TEST_CASES.md
│   └── TEST_REPORT.md
│
├── docker-compose.yml
├── docker-compose.test.yml
├── Jenkinsfile
├── playwright.config.js
├── ARCHITECTURE.md
├── SETUP.md
├── package.json
├── LICENSE
└── README.md
```

---

## Deployment Status

| Component | Platform | Status |
|---|---|---|
| Frontend local environment | Docker / Nginx | Completed |
| Backend local environment | Docker / Express | Completed |
| Redis infrastructure | Docker | Completed |
| BullMQ workers | Docker | Completed |
| MongoDB database integration | MongoDB Atlas | Implemented |
| Automated testing | Playwright / Vitest / Node.js | Completed |
| CI/CD infrastructure | Jenkins | Completed |
| Container image publication | Docker Hub | Completed |
| Production frontend | Vercel | Planned |
| Production backend | Render | Planned |
| Hosted Redis and workers | To be finalized | Planned |
| Production deployment automation | Jenkins | Planned |
| Production monitoring | To be finalized | Planned |

The application is currently available as a locally executable,
containerized system with published Docker images.

Public production deployment is the next milestone and will require
final service configuration, hosted queue infrastructure, database migration
verification, and end-to-end production testing.

The deployment strategy prioritizes minimizing hosting costs without
depending on AWS.

---

## Documentation

| Document | Description |
|---|---|
| [Setup Guide](SETUP.md) | Credentials and application setup |
| [Architecture](ARCHITECTURE.md) | Architecture design and original implementation plan |
| [API Contracts](docs/API_CONTRACTS.md) | API contracts and data design |
| [Atlas Vector Search](docs/ATLAS_VECTOR_SEARCH.md) | Optional vector retrieval configuration |
| [Assessment Rubrics](docs/ASSESSMENT_RUBRICS.md) | Scoring and assessment rules |
| [Docker Deployment](docs/DOCKER_DEPLOYMENT.md) | Containerized application infrastructure |
| [Testing Guide](docs/TESTING.md) | Automated verification instructions |
| [Test Plan](docs/TEST_PLAN.md) | Testing objectives and scope |
| [Test Cases](docs/TEST_CASES.md) | Application test scenarios |
| [Test Report](docs/TEST_REPORT.md) | Verification results and known limitations |
| [CI/CD Guide](docs/CICD.md) | Jenkins automation and image publication |
| [Jenkins Setup](jenkins/README.md) | Jenkins controller and agent configuration |
| [Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md) | Project evolution and implementation phases |

---

## Future Roadmap

- [x] Domain and technology stack interview preparation.
- [x] Gemini and Groq multi-provider integration.
- [x] Redis response caching and distributed rate limiting.
- [x] Resume processing with LangChain.
- [x] BullMQ background job architecture.
- [x] Optional vector retrieval implementation.
- [x] LangGraph interactive mock interviews.
- [x] Browser-based voice and text interview modes.
- [x] Assessment reports and performance analytics.
- [x] Responsive UI and navigation improvements.
- [x] Docker containerization.
- [x] Automated QA and regression testing.
- [x] Playwright E2E and accessibility testing.
- [x] Jenkins CI/CD automation.
- [x] Trivy security scanning and release quality gates.
- [x] Docker Hub image publication.
- [ ] Complete approved production database index migration.
- [ ] Validate live Atlas Vector Search before enabling it in production.
- [ ] Complete production browser and microphone verification.
- [ ] Deploy frontend to Vercel.
- [ ] Deploy backend to Render.
- [ ] Configure production Redis and worker hosting.
- [ ] Automate production deployment and rollback.
- [ ] Implement production monitoring and alerts.

---

## Contributing

Contributions, suggestions, and bug reports are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement and test your changes.
4. Run the relevant automated quality checks.
5. Commit your changes with a descriptive message.
6. Open a pull request.

```bash
git checkout -b feature/your-feature

git add .
git commit -m "feat: add your feature"
git push origin feature/your-feature
```

Do not include API keys, database credentials, private resumes,
generated test reports, or other sensitive data in commits.

Report issues through
[GitHub Issues](https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER/issues).

---

## License & Attribution

This project is licensed under the **MIT License**.
See [LICENSE](LICENSE) for the complete license terms and copyright notices.

ASAP AI Interviewer is an independently maintained and substantially
extended version of the MIT-licensed
[Ai-Interviewer](https://github.com/SohamGhoshCode/Ai-Interviewer) project.

---

## Developer & Maintainer

**Aryan Kumar**

Computer Science Undergraduate | Full-Stack Development |
Generative AI | DevOps

- GitHub: [aryansingh0059](https://github.com/aryansingh0059)
- Portfolio: [Developer Portfolio](https://portfolio-cv-dg9a.vercel.app/)
- Docker Hub: [aryan172005](https://hub.docker.com/u/aryan172005)

---

<div align="center">

### Build. Practice. Evaluate. Improve.

**ASAP AI Interviewer**

Built with MERN Stack, Generative AI, Distributed Background Processing,
Automated Testing and DevSecOps practices.

If you find this project useful, consider giving the repository a star.

[![GitHub Stars](https://img.shields.io/github/stars/aryansingh0059/ASAP-AI-INTERVIEWER?style=social)](https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER)

</div>