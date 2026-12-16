# System Architecture — ASAP AI Interviewer

## 1. Architecture Overview

ASAP AI Interviewer is a full-stack generative AI interview preparation
platform built using a modular MERN architecture, stateful AI workflows,
distributed caching, asynchronous background processing, and automated
software delivery infrastructure.

The application supports three independent interview preparation modes:

1. Domain and Technology Stack Preparation.
2. Resume-Based Personalized Preparation.
3. Interactive AI Mock Interviews with Voice and Text.

The system uses a unified Express backend with modular services and
independently running BullMQ background workers.

### Architecture Classification

| Architectural Aspect | Implementation |
|---|---|
| Application Architecture | Modular monolith |
| Background Processing | Distributed worker architecture |
| Client-Server Communication | REST APIs |
| Conversational AI | Stateful LangGraph workflows |
| Data Persistence | MongoDB |
| Caching | Redis |
| Asynchronous Communication | BullMQ job queues |
| Infrastructure | Docker containers |
| Software Delivery | Jenkins CI/CD |
| Container Distribution | Docker Hub |

The backend is not a fully independent microservices architecture.
It consists of a modular API application with separate background
worker processes that share the backend codebase.

---

## 2. High-Level System Architecture

```mermaid
flowchart TD
    User["Candidate"]

    subgraph Client["Client Layer"]
        React["React 19 + Vite"]
        Voice["Browser Speech Recognition and Synthesis"]
    end

    subgraph Backend["Application Layer"]
        API["Express 5 REST API"]
        Auth["JWT Authentication"]
        Validation["Request Validation and Ownership Checks"]

        Domain["Mode 1: Domain Practice"]
        Resume["Mode 2: Resume Practice"]
        Interview["Mode 3: Mock Interview"]
        Analytics["Reports and Analytics"]
    end

    subgraph AI["Generative AI Layer"]
        LangChain["LangChain.js"]
        LangGraph["LangGraph.js"]
        Router["AI Provider Router"]
        Gemini["Google Gemini"]
        Groq["Groq"]
    end

    subgraph Processing["Background Processing"]
        BullMQ["BullMQ Queues"]
        W1["Resume Worker"]
        W2["Question Worker"]
        W3["Report Worker"]
    end

    subgraph Storage["Data and Infrastructure"]
        Mongo[("MongoDB Atlas")]
        Cache[("Application Redis")]
        QueueRedis[("Dedicated Queue Redis")]
        Cloudinary["Cloudinary"]
    end

    User --> React
    React <--> Voice
    React <-->|REST and JWT| API

    API --> Auth
    Auth --> Validation

    Validation --> Domain
    Validation --> Resume
    Validation --> Interview
    Validation --> Analytics

    Domain --> Router
    Resume --> LangChain
    Interview --> LangGraph

    LangChain --> Router
    LangGraph --> Router

    Router --> Gemini
    Router --> Groq

    API --> Mongo
    API --> Cache
    API --> Cloudinary

    Resume --> BullMQ
    Interview --> BullMQ

    BullMQ --> QueueRedis
    QueueRedis --> W1
    QueueRedis --> W2
    QueueRedis --> W3

    W1 --> LangChain
    W2 --> Router
    W3 --> Router

    W1 --> Mongo
    W2 --> Mongo
    W3 --> Mongo

    LangGraph --> Mongo
    Analytics --> Mongo
```

---

## 3. Application Layers

### 3.1 Presentation Layer

Location:

```text
frontend/interview-prep-ai/
```

Responsibilities:

- Authentication and profile management.
- Domain practice configuration.
- Resume management.
- Interview configuration.
- Voice and text interview interfaces.
- Assessment report visualization.
- Session history and performance analytics.
- Responsive navigation and accessibility.

Core technologies:

- React 19.
- Vite 6.
- Tailwind CSS 4.
- React Router.
- Axios.
- React Markdown.
- Browser Web Speech APIs.

### 3.2 API Layer

Location:

```text
backend/server.js
backend/routes/
backend/controllers/
backend/middlewares/
```

Responsibilities:

- Expose REST API endpoints.
- Authenticate requests.
- Validate input.
- Enforce user resource ownership.
- Apply rate limiting.
- Coordinate application services.
- Return structured responses.
- Manage application health endpoints.

### 3.3 Service Layer

Location:

```text
backend/services/
├── ai/
├── assessment/
├── cache/
├── interview/
└── resume/
```

Responsibilities:

- Business logic.
- AI provider orchestration.
- Resume intelligence.
- Interview state management.
- Assessment evaluation.
- Response caching.
- Background job coordination.

### 3.4 Persistence Layer

Location:

```text
backend/models/
backend/config/
```

Responsibilities:

- MongoDB connectivity.
- Mongoose data modeling.
- Durable application state.
- Interview checkpoint persistence.
- Redis connection management.
- External media storage configuration.

### 3.5 Background Execution Layer

Location:

```text
backend/queues/
backend/workers/
```

Responsibilities:

- Asynchronous processing.
- Queue scheduling.
- Job retry and recovery.
- Worker concurrency.
- Background AI operations.
- Processing status management.

---

## 4. Interview Mode Architecture

| Mode | Core Engine | Processing Strategy | Primary Storage |
|---|---|---|---|
| Domain Practice | Shared AI service | Synchronous requests | Session and Question |
| Resume Practice | LangChain, PDF parsing and Zod | Background resume processing, configurable question queue | Resume, Session and Question |
| Interactive Interview | LangGraph and Web Speech APIs | Synchronous conversational turns, asynchronous reports | MockInterview, checkpoints and AssessmentReport |

### 4.1 Mode 1 — Domain and Technology Stack Preparation

The candidate configures a preparation session using a target role,
experience level, and focus topics.

```mermaid
sequenceDiagram
    participant U as Candidate
    participant F as React
    participant A as Express API
    participant C as Redis Cache
    participant AI as AI Service
    participant DB as MongoDB

    U->>F: Configure preparation
    F->>A: Request interview questions
    A->>C: Check cached response

    alt Cache hit
        C-->>A: Cached questions
    else Cache miss
        A->>AI: Generate structured questions
        AI-->>A: Validated response
        A->>C: Cache result
    end

    A-->>F: Return generated questions
    F->>A: Create preparation session
    A->>DB: Persist session and questions
    A-->>F: Saved preparation session
```

Supported functionality:

- Role-based question generation.
- Technology-focused questions.
- Concept explanations.
- Additional question generation.
- Notes and pinned questions.
- Persistent practice history.

Core API namespaces:

```text
/api/ai
/api/sessions
/api/questions
```

---

### 4.2 Mode 2 — Resume-Based Personalized Preparation

The resume preparation layer converts uploaded documents into
structured candidate context for personalized question generation.

```mermaid
flowchart TD
    A["Resume PDF Upload"] --> B["Upload Validation"]
    B --> C["Create Resume Processing Record"]
    C --> D["BullMQ Resume Queue"]

    D --> E["Resume Worker"]
    E --> F["PDF Text Extraction"]
    F --> G["Text Sanitization"]
    G --> H["LangChain Structured Analysis"]
    H --> I["Zod Validation"]
    I --> J[("MongoDB Resume Record")]

    J --> K["Resume Context Retrieval"]
    K --> L["Question Generation"]
    L --> M[("MongoDB Preparation Session")]
```

Relevant services:

```text
backend/services/resume/
├── pdfExtractor.js
├── pdfValidator.js
├── resumeAnalyzer.js
├── resumeErrors.js
├── resumeProcessingService.js
├── resumeQuestionService.js
├── resumeSanitizer.js
├── resumeStorage.js
├── resumeVectorService.js
└── retrievalExtension.js
```

Processing responsibilities:

1. Validate PDF size, format, and supported document structure.
2. Create a user-owned resume record.
3. Stage the document for processing.
4. Enqueue the resume processing job.
5. Extract and sanitize document text.
6. Generate structured resume analysis using AI.
7. Validate the structured output.
8. Persist the analysis.
9. Remove staged binary data after successful processing.
10. Generate personalized questions using candidate context.

The default resume size limit is 5 MB and the extracted text limit
is configurable.

Resume processing status is persisted in MongoDB.

```text
queued → processing → completed
                   ↘ failed
```

Failed processing operations can be retried when the required resume
source data remains available.

Core API namespaces:

```text
/api/resumes
/api/resume-sessions
```

---

### 4.3 Mode 3 — Interactive AI Mock Interviews

The interactive interview system uses LangGraph to execute a
stateful conversational workflow.

Unlike conventional independent question generation, LangGraph
retains interview context and adapts the next action according
to the candidate's previous answer.

Relevant services:

```text
backend/services/interview/
├── interviewGraph.js
├── interviewCheckpointer.js
└── mockInterviewService.js
```

#### Interview Workflow

```mermaid
flowchart TD
    Start["Start Interview"] --> Init["Initialize Interview"]
    Init --> Context["Load Candidate Context"]
    Context --> Initial["Generate Initial Question"]
    Initial --> Wait["Wait for Candidate Input"]

    Wait --> Validate["Validate Submitted Answer"]

    Validate -->|Valid Answer| Evaluate["Evaluate Answer"]
    Validate -->|Skip| Decision["Decide Next Action"]
    Validate -->|End or Expiry| Finalize["Finalize Interview"]

    Evaluate --> Decision

    Decision -->|Follow-Up| Follow["Generate Adaptive Follow-Up"]
    Decision -->|Next Topic| Next["Generate Next Topic Question"]
    Decision -->|Complete| Finalize

    Follow --> Wait
    Next --> Wait

    Finalize --> Persist["Persist Final Interview State"]
    Persist --> Report["Assessment Report Processing"]
```

#### Conversational State

Interview state includes:

- Candidate configuration.
- Target role.
- Interview category.
- Difficulty.
- Session duration and deadline.
- Candidate profile where available.
- Current question.
- Covered topics.
- Previous questions.
- Candidate answers.
- Evaluations.
- Follow-up counters.
- Final interview status.

#### Checkpoint Persistence

LangGraph uses MongoDB-backed checkpoint persistence through
`@langchain/langgraph-checkpoint-mongodb`.

Checkpoint collections:

```text
langgraph_checkpoints
langgraph_checkpoint_writes
```

The application reuses the active Mongoose MongoDB client.

LangGraph interrupts the workflow while waiting for candidate input
and resumes the workflow when an answer or supported action is submitted.

#### Concurrency and State Consistency

The interactive interview service combines:

- Redis distributed locking.
- Atomic MongoDB in-flight request guards.
- Idempotency keys.
- Duplicate submission detection.
- Active interview state caching.
- Server-side deadline checks.
- Persistent final interview state.

MongoDB remains the durable source of truth.

Individual conversational turns do not depend on BullMQ scheduling.
The assessment report is processed separately after interview finalization.

Core API namespace:

```text
/api/interviews
```

---

## 5. Voice Interaction Architecture

Voice interaction runs within the browser using Web Speech APIs.

```mermaid
flowchart LR
    A["AI Generated Question"] --> B["Browser Text-to-Speech"]
    B --> C["Candidate Listens"]
    C --> D["Microphone Input"]
    D --> E["Browser Speech Recognition"]
    E --> F["Editable Transcript"]
    F --> G["Express Interview API"]
    G --> H["LangGraph Evaluation"]
    H --> A
```

Voice functionality includes:

- Reading interview questions aloud.
- Browser speech recognition.
- Editable answer transcripts.
- Question replay.
- Speech controls.
- Text-mode alternative.
- Candidate input state management.
- Speech synthesis startup watchdog.

The backend receives text answers rather than requiring a separate
audio-streaming microservice.

Browser speech recognition availability and processing behavior depend
on the browser implementation.

The application does not claim offline speech recognition or equivalent
support across every browser.

Physical microphone and speaker verification remains a manual
production-readiness task.

---

## 6. Generative AI Service Architecture

Location:

```text
backend/services/ai/
├── aiService.js
├── providerRouter.js
├── errorClassifier.js
├── responseValidator.js
└── providers/
```

The shared AI layer separates business logic from specific
LLM providers.

```mermaid
flowchart TD
    A["Application Service"] --> B["AI Service"]
    B --> C["Provider Router"]

    C --> D["Primary Provider"]
    D --> E{"Request Successful?"}

    E -->|Yes| F["Structured Output Validation"]
    E -->|Retryable Failure| G["Bounded Retry"]
    G --> D

    E -->|Available Fallback| H["Fallback Provider"]
    H --> F

    F --> I{"Valid Output?"}
    I -->|Yes| J["Return Structured Result"]
    I -->|No| K["Controlled AI Error"]

    H -->|Failure| K
```

### Provider Reliability Mechanisms

- Configurable provider priority.
- Gemini and Groq integration.
- Model rotation.
- Error classification.
- Overall request deadlines.
- Per-attempt timeouts.
- Bounded retries.
- Exponential backoff with jitter.
- Automatic provider fallback where applicable.
- Structured response validation.
- Operation-level logging.

The provider router enforces request time budgets.

The response validation layer ensures that AI-generated data
conforms to the required application schemas.

### Configuration

```env
AI_PRIMARY_PROVIDER=gemini
AI_FALLBACK_PROVIDER=groq

AI_REQUEST_TIMEOUT_MS=45000
AI_ATTEMPT_TIMEOUT_MS=20000
AI_MAX_RETRIES=2
```

Model names and provider credentials are configurable through
environment variables.

The application does not embed provider secrets within
frontend code or Docker images.

---

## 7. Resume Retrieval and Optional RAG

The retrieval architecture supports two contextualization strategies.

### 7.1 Direct Context

Direct context is the default retrieval approach for resume preparation.

```text
Sanitized Resume Text
        ↓
Bounded Resume Context
        ↓
Interview Question Prompt
        ↓
Structured AI Response
```

Benefits:

- Lower infrastructure requirements.
- Reduced embedding overhead.
- Suitable for short documents.
- Simpler context preparation.
- Compatible with the default development environment.

### 7.2 Semantic Vector Retrieval

Optional semantic retrieval is implemented using:

- LangChain recursive character text splitting.
- Gemini embeddings.
- MongoDB ResumeChunk documents.
- Native MongoDB `$vectorSearch`.
- User and resume-specific retrieval filters.

```mermaid
flowchart TD
    A["Sanitized Resume Text"] --> B["Text Chunking"]
    B --> C["Embedding Generation"]
    C --> D[("MongoDB ResumeChunk Collection")]

    E["Question Generation Query"] --> F["Query Embedding"]
    F --> G["Native Atlas Vector Search"]
    D --> G

    G --> H["User and Resume Filtered Results"]
    H --> I["Relevant Context"]
    I --> J["LLM Question Generation"]
```

### Retrieval Isolation

Vector searches are restricted using:

```text
user = authenticated user ID
resume = selected resume ID
```

The retrieval pipeline excludes stored embedding vectors from
returned application context.

### Configuration

```env
RESUME_VECTOR_RETRIEVAL_ENABLED=false
RESUME_DIRECT_CONTEXT_MAX_CHARS=15000

RESUME_CHUNK_SIZE=1000
RESUME_CHUNK_OVERLAP=150

GEMINI_EMBEDDING_MODEL=text-embedding-004
ATLAS_VECTOR_INDEX_NAME=resume_chunks_vector_index
```

Vector retrieval is disabled by default.

If optional retrieval is unavailable, the application can fall
back to bounded direct context.

### Verification Limitation

Automated tests verify vector pipeline construction, filtering,
embedding normalization, and fallback behavior.

Mocked tests do not establish compatibility with a live Atlas
vector index.

Live Atlas Vector Search must be configured and verified before
enabling semantic retrieval in production.

Reference:

[Atlas Vector Search Guide](docs/ATLAS_VECTOR_SEARCH.md)

---

## 8. Redis Infrastructure

The application uses separate Redis instances for caching
and background job coordination.

```mermaid
flowchart LR
    API["Express API"] --> AppRedis["Application Redis"]
    API --> QueueRedis["Dedicated Queue Redis"]

    AppRedis --> Cache["AI Response Cache"]
    AppRedis --> Limits["Distributed Rate Limits"]
    AppRedis --> State["Interview State Cache and Locks"]

    QueueRedis --> Q1["Resume Queue"]
    QueueRedis --> Q2["Question Queue"]
    QueueRedis --> Q3["Report Queue"]
```

### Application Redis

Responsibilities:

- Cache AI-generated questions.
- Cache concept explanations.
- Distributed authentication rate limits.
- Distributed AI request rate limits.
- Active interview caching.
- Distributed lock management.

### Queue Redis

Responsibilities:

- BullMQ job persistence.
- Job state tracking.
- Worker coordination.
- Retry scheduling.
- Queue recovery.

The dedicated queue Redis instance is configured with:

```text
maxmemory-policy noeviction
```

Redis connection management provides separate profiles for:

- Application cache clients.
- Queue producers.
- Queue workers.

Queue producers use bounded connection behavior.
Workers use BullMQ-compatible reconnection behavior.

### Failure Handling

Supported degradation mechanisms include:

- Cache misses falling back to AI generation.
- Configurable in-memory rate-limit fallback.
- MongoDB-backed interview concurrency protection.
- Controlled errors for unavailable required queues.
- Synchronous question and report processing where supported.

Resume processing still requires functioning queue infrastructure
and a resume worker.

---

## 9. Background Job Architecture

The system runs three independent worker processes.

| Worker | Default Queue | Responsibility |
|---|---|---|
| resumeWorker.js | resume-processing | Resume extraction and analysis |
| questionGenerationWorker.js | question-generation | Resume question generation |
| reportWorker.js | interview-report | Interview assessment reports |

Each worker uses the shared backend image but runs its own
Node.js entry point.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant DB as MongoDB
    participant Q as BullMQ
    participant W as Worker
    participant AI as AI Provider

    C->>A: Request background operation
    A->>DB: Create processing record
    A->>Q: Add job
    A-->>C: Return processing status

    Q->>W: Deliver job
    W->>DB: Mark processing
    W->>AI: Execute AI operation
    AI-->>W: Validated result
    W->>DB: Save result and status

    C->>A: Request status
    A->>DB: Read persisted result
    A-->>C: Return report or preparation data
```

### Reliability Controls

- Configurable worker concurrency.
- Bounded job attempts.
- Retry backoff.
- Job deduplication and idempotency.
- Stale processing reconciliation.
- Explicit queue status.
- Failed job recovery.
- Worker heartbeat monitoring.
- Graceful shutdown.

Large resume documents and complete interview transcripts are not
required in queue payloads where database identifiers can be used.

The durable application record remains in MongoDB.

---

## 10. Assessment Architecture

Location:

```text
backend/services/assessment/
├── assessmentEngineService.js
├── reportProcessingService.js
└── rubricRegistry.js
```

The assessment system separates AI-generated observations
from deterministic score calculation.

```mermaid
flowchart TD
    A["Completed Interview"] --> B["Select Versioned Rubric"]
    B --> C["Retrieve Candidate Answers"]
    C --> D["AI Criterion Evaluation"]
    D --> E["Structured Output Validation"]
    E --> F["Deterministic Weighted Scoring"]
    F --> G["Aggregate Interview Metrics"]
    G --> H[("AssessmentReport")]
    H --> I["Performance Analytics"]
```

### Supported Rubrics

- Technical.
- Project-Based.
- Mixed.
- Behavioral.
- HR.

Technical rubric example:

| Criterion | Weight |
|---|---:|
| Technical Accuracy | 35% |
| Conceptual Understanding | 25% |
| Answer Relevance | 15% |
| Problem-Solving Ability | 15% |
| Communication Clarity | 10% |

### Scoring Principles

The LLM provides raw criterion scores and supporting feedback.

The backend calculates weighted scores.

```text
Turn Score = Round(Sum(Criterion Score × Criterion Weight))

Overall Score = Round(Sum(Turn Scores) / Total Questions)
```

Skipped questions contribute zero.

Zero-answer interviews are handled deterministically without
fabricating observations.

The application separates:

- Overall interview score.
- Average answered-question score.
- Criterion-level performance.
- Topic performance.
- Answered and skipped question counts.

Reports include rubric identifiers and versions so performance
trends do not incorrectly combine incompatible assessment criteria.

Assessment results are intended for educational practice and
are not validated hiring recommendations.

Reference:

[Assessment Rubrics](docs/ASSESSMENT_RUBRICS.md)

---

## 11. Data Architecture

MongoDB is the primary durable data store.

The current backend uses Mongoose 9 with MongoDB Node.js
driver 7 dependencies.

### Application Models

| Model | Responsibility |
|---|---|
| User | Account and profile data |
| Session | Domain and resume preparation sessions |
| Question | Questions, answers, notes and pin status |
| Resume | Resume metadata and structured analysis |
| ResumeChunk | Optional semantic retrieval data |
| MockInterview | Interview configuration, state and answers |
| AssessmentReport | Structured assessment results |

### Conceptual Entity Relationships

```mermaid
erDiagram
    USER ||--o{ SESSION : owns
    SESSION ||--o{ QUESTION : contains
    USER ||--o{ RESUME : uploads
    RESUME ||--o{ RESUME_CHUNK : contains
    RESUME o|--o{ SESSION : contextualizes
    USER ||--o{ MOCK_INTERVIEW : starts
    RESUME o|--o{ MOCK_INTERVIEW : contextualizes
    MOCK_INTERVIEW ||--o| ASSESSMENT_REPORT : generates
```

This diagram represents logical application relationships,
not a relational database schema.

Additional MongoDB collections support persistent LangGraph
checkpoints and checkpoint writes.

### Idempotency Indexes

Session creation and interactive interview creation use unique
partial index definitions for string idempotency keys.

The migration tooling supports inspection and migration of
legacy sparse indexes in existing databases.

Production index migration must be reviewed and explicitly
approved before execution.

---

## 12. Docker Container Architecture

The local application runs seven containers.

```mermaid
flowchart TD
    Browser["User Browser"]

    subgraph Edge["Application Edge Network"]
        Frontend["Nginx Frontend :3000"]
        Backend["Express Backend :8000"]
    end

    subgraph Internal["Internal Application Network"]
        Cache["Redis Cache"]
        QueueRedis["Queue Redis"]
        ResumeWorker["Resume Worker"]
        QuestionWorker["Question Worker"]
        ReportWorker["Report Worker"]
    end

    Mongo["External MongoDB"]
    Providers["Gemini and Groq"]

    Browser --> Frontend
    Browser --> Backend

    Backend --> Cache
    Backend --> QueueRedis

    QueueRedis --> ResumeWorker
    QueueRedis --> QuestionWorker
    QueueRedis --> ReportWorker

    Backend --> Mongo
    Backend --> Providers

    ResumeWorker --> Mongo
    QuestionWorker --> Mongo
    ReportWorker --> Mongo

    ResumeWorker --> Providers
    QuestionWorker --> Providers
    ReportWorker --> Providers
```

### Container Responsibilities

| Container | Network Role | Host Port |
|---|---|---|
| asap-ai-frontend | Application edge | 3000 |
| asap-ai-backend | Edge and internal | 8000 |
| asap-ai-redis | Internal | Not published |
| asap-ai-redis-queue | Internal | Not published |
| asap-ai-resume-worker | Internal | Not published |
| asap-ai-question-worker | Internal | Not published |
| asap-ai-report-worker | Internal | Not published |

The backend and all worker containers reuse a common
backend Docker image.

### Health Monitoring

| Component | Health Verification |
|---|---|
| Backend | `/health` |
| Frontend | `/healthz` |
| Redis | `redis-cli ping` |
| Workers | `/tmp/worker-heartbeat` freshness |

The backend health endpoint reports MongoDB and Redis status.
Redis degradation must be reviewed separately from the overall
HTTP health response.

Docker Compose uses health-based startup dependencies.

### Persistent Volumes

```text
redis_data
redis_queue_data
backend_uploads
```

MongoDB remains external to the standard application Compose stack.

Reference:

[Docker Deployment Guide](docs/DOCKER_DEPLOYMENT.md)

---

## 13. Security Architecture

### Application-Level Controls

- JWT-based authentication.
- Password hashing with bcrypt.
- Resource-level ownership checks.
- Request payload validation.
- NoSQL injection protection through strict input validation.
- Authentication and AI rate limiting.
- Resume file size and format validation.
- Image signature validation.
- Private resume storage options.
- Untrusted content boundaries in AI prompts.
- Provider response schema validation.

### Infrastructure-Level Controls

- Non-root backend and worker containers.
- Non-root Nginx frontend container.
- Multi-stage Docker image builds.
- Internal Redis and worker networking.
- Dedicated queue Redis memory policy.
- Runtime injection of private credentials.
- Exclusion of secrets from Docker build contexts.

### CI/CD Security Controls

- npm dependency vulnerability scanning.
- Trivy filesystem scanning.
- Trivy container image scanning.
- Secret detection.
- Time-bounded security policy review.
- Explicit Docker Hub publication authorization.
- Trusted main-branch and revision verification.
- Scoped registry credentials.
- Isolated test infrastructure.

### Security Limitations

Security scanning represents a point-in-time verification.

Known unfixed operating-system vulnerabilities and moderate
dependency advisories require continued monitoring.

Production deployment should also review:

- Allowed frontend origins.
- Hosted database and Redis access controls.
- Production secret management.
- Worker availability.
- Resume retention and deletion behavior.

---

## 14. Testing Architecture

The testing system separates application behavior verification
from external production resources.

```mermaid
flowchart TD
    Tests["Automated Test Suite"]

    Tests --> Unit["Unit Tests"]
    Tests --> Integration["API Integration Tests"]
    Tests --> Regression["Regression Tests"]
    Tests --> Frontend["Frontend Component Tests"]
    Tests --> Browser["Playwright Browser Tests"]
    Tests --> Security["Security Scans"]
    Tests --> Container["Container Smoke Tests"]

    Integration --> MemoryMongo["MongoDB Memory Server"]
    Integration --> TestRedis["Isolated Redis Containers"]

    Browser --> MockAPI["Deterministic Test API"]
    Browser --> Chromium["Playwright Chromium"]

    Container --> IsolatedStack["Isolated Docker Smoke Stack"]
```

### Testing Principles

- Standard tests avoid production MongoDB Atlas data.
- AI responses are mocked for deterministic verification.
- Cloudinary interactions are isolated during standard integration tests.
- Test Redis infrastructure is separate from application Redis.
- Strict CI fails when required integration tests are skipped.
- Browser E2E tests cover application journeys.
- Accessibility and responsive visual checks are automated.
- Live AI and real-stack smoke tests are opt-in.

Physical microphone and speaker functionality is verified
separately through manual hardware testing.

Reference:

[Testing Guide](docs/TESTING.md)

---

## 15. Jenkins CI/CD Architecture

```mermaid
flowchart TD
    Developer["Developer Git Push"] --> GitHub["GitHub Repository"]
    GitHub --> Polling["SCM Polling"]
    Polling --> Controller["Jenkins Controller"]
    Controller --> Agent["Dedicated Docker Build Agent"]

    Agent --> Install["Install Dependencies"]
    Install --> TestInfra["Start Isolated Test Infrastructure"]
    TestInfra --> Tests["Strict CI Quality Gate"]
    Tests --> Browser["E2E and Accessibility"]
    Browser --> Coverage["Coverage and Filesystem Scan"]
    Coverage --> Build["Build Docker Images"]
    Build --> Scan["Trivy Image Scan"]
    Scan --> Smoke["Isolated Container Smoke Tests"]

    Smoke --> Gate{"Release Authorized?"}
    Gate -->|No| Archive["Archive Test Reports"]
    Gate -->|Yes| Verify["Verify Trusted Main Revision"]
    Verify --> Publish["Publish Images"]
    Publish --> Registry["Docker Hub"]
    Registry --> Archive

    Archive --> Cleanup["Cleanup Temporary Resources"]
```

### Jenkins Controller

Responsibilities:

- Pipeline orchestration.
- Build scheduling.
- SCM polling.
- Credential management.
- Build reports and artifacts.

### Dedicated Build Agent

Responsibilities:

- Node.js execution.
- Dependency installation.
- Automated testing.
- Playwright browser execution.
- Docker image builds.
- Trivy scans.
- Isolated smoke test execution.
- Authorized Docker Hub publication.

The Docker daemon socket is mounted on the dedicated build agent,
not on the Jenkins controller.

Docker daemon access is a privileged capability and should remain
restricted to trusted build workloads.

### Release Controls

Routine source control changes trigger verification builds.

Image publication requires:

```text
PUBLISH_IMAGES=true
```

The standalone publishing guard verifies:

- Trusted repository origin.
- Main branch metadata.
- Checked-out Git revision.
- Current remote main revision.
- Absence of pull request publishing context.

Security policy checks and explicit publication approval
must also pass.

### Verified Milestone

Jenkins ASAP-CICD Build #19 successfully completed all ten
pipeline stages, including Docker Hub publication.

Published repositories:

- `aryan172005/asap-ai-backend`
- `aryan172005/asap-ai-frontend`

Reference:

[Jenkins CI/CD Guide](docs/CICD.md)

---

## 16. Production Deployment Architecture

Production deployment is planned separately from the completed
container publication pipeline.

```mermaid
flowchart TD
    User["Internet User"] --> Vercel["Vercel Frontend - Planned"]
    Vercel --> Render["Render Backend API - Planned"]

    Render --> Mongo["MongoDB Atlas"]
    Render --> Cache["Hosted Application Redis - Planned"]
    Render --> Queue["Hosted Queue Redis - Planned"]

    Queue --> Workers["Persistent BullMQ Workers - Planned"]

    Workers --> Mongo
    Workers --> AI["Gemini and Groq"]
    Render --> AI
    Render --> Cloudinary["Cloudinary"]

    Jenkins["Local Jenkins"] --> DockerHub["Docker Hub"]
    DockerHub -.Future Deployment.-> Render
    DockerHub -.Future Deployment.-> Workers
```

### Deployment Responsibilities

| Component | Target Platform | Status |
|---|---|---|
| Frontend | Vercel | Planned |
| Backend API | Render | Planned |
| MongoDB | MongoDB Atlas | Integrated |
| Media Storage | Cloudinary | Integrated |
| Application Redis | Managed compatible Redis | Hosting pending |
| Queue Redis | BullMQ-compatible Redis | Hosting pending |
| Background Workers | Persistent process hosting | Hosting pending |
| Build Automation | Jenkins | Completed |
| Container Registry | Docker Hub | Completed |
| Production Deployment Automation | To be configured | Pending |

### Hosting Constraints

The infrastructure strategy prioritizes minimizing hosting costs
and avoiding unnecessary additional services.

Background workers require persistent execution.

Idle-sleeping web services and short-lived serverless functions
cannot be assumed to provide reliable continuous BullMQ processing.

Managed queue Redis must provide the commands, connection behavior,
and memory policy required by BullMQ.

The final production topology must be evaluated against actual
provider capabilities and hosting costs before deployment.

---

## 17. Key Architectural Decisions

| Decision | Reason |
|---|---|
| Unified modular backend | Reduces complexity and deployment overhead |
| Separate background workers | Keeps expensive processing outside the immediate request path |
| Two Redis instances | Isolates cache behavior from queue persistence |
| MongoDB as durable source of truth | Preserves application data across process restarts |
| LangChain for structured AI operations | Supports reusable contextual AI workflows |
| LangGraph for interactive interviews | Supports persistent conversational state |
| Optional RAG | Avoids unnecessary vector infrastructure for shorter resumes |
| Deterministic scoring | Separates numerical calculation from AI-generated observations |
| Browser-based speech interaction | Avoids requiring a dedicated audio-processing backend |
| Shared worker Docker image | Reuses backend dependencies and application services |
| Jenkins quality gates | Prevents publishing images before mandatory checks pass |
| Explicit release authorization | Separates continuous verification from publication |
| Managed external infrastructure | Reduces operational and hosting requirements |

---

## 18. Current Architecture Status

### Implemented

- Three interview preparation modes.
- Multi-provider generative AI service.
- Redis caching and rate limiting.
- BullMQ background processing.
- Stateful LangGraph interviews.
- Voice and text interview modes.
- Resume intelligence.
- Optional vector retrieval implementation.
- Deterministic assessment scoring.
- Performance analytics.
- Docker Compose infrastructure.
- Automated QA and regression testing.
- Jenkins build and security quality gates.
- Docker Hub image publication.

### Production Readiness Items

- Approved MongoDB legacy index migration.
- Live Atlas Vector Search verification before enabling retrieval.
- Production browser speech verification.
- Hosted Redis configuration.
- Persistent worker hosting.
- Production frontend and backend configuration.
- Production smoke testing.
- Deployment automation and rollback.
- Ongoing vulnerability monitoring.
- Production observability.

---

## 19. Related Documentation

- [Project Overview](README.md)
- [Setup Guide](SETUP.md)
- [API Contracts](docs/API_CONTRACTS.md)
- [Atlas Vector Search](docs/ATLAS_VECTOR_SEARCH.md)
- [Assessment Rubrics](docs/ASSESSMENT_RUBRICS.md)
- [Docker Deployment](docs/DOCKER_DEPLOYMENT.md)
- [Testing Guide](docs/TESTING.md)
- [CI/CD Guide](docs/CICD.md)
- [Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md)

---

**Project:** ASAP AI Interviewer

**Maintainer:** Aryan Kumar

**Architecture Status:** Implemented application and container publication
pipeline; public production deployment pending.