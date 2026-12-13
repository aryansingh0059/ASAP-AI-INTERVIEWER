# Architecture Overview — ASAP AI Interviewer

This document outlines the **current production baseline (Mode 1)** and the **target three-mode GenAI architecture** for **ASAP AI Interviewer**, operating under a **zero-dollar ($0) infrastructure budget** within a unified Node.js/Express backend and React/Vite frontend.

> **Detailed Reference Documents:**
> - [docs/CURRENT_SYSTEM.md](docs/CURRENT_SYSTEM.md) — Line-by-line analysis of the existing Mode 1 system, security findings, and baseline checks.
> - [docs/API_CONTRACTS.md](docs/API_CONTRACTS.md) — Inventory of existing REST endpoints, Mongoose schemas, and planned API namespaces.
> - [docs/IMPLEMENTATION_ROADMAP.md](docs/IMPLEMENTATION_ROADMAP.md) — Phased implementation order, integration boundaries, and regression test strategy.

---

## 1. Current System Architecture (Baseline — Mode 1)

Currently, **ASAP AI Interviewer** is a synchronous MERN + Vite application supporting **Mode 1 (Domain & Technology-Stack Preparation)**:

```mermaid
flowchart LR
    User["User Browser"] --> FE["React 19 + Vite 6 SPA (Vercel)"]
    FE -- "Axios + Bearer JWT" --> BE["Express 5 CommonJS API (Render / Vercel)"]
    FE -- "Contact Form" --> EmailJS["EmailJS API"]
    BE -- "Mongoose 8 (cached)" --> Mongo["MongoDB Atlas"]
    BE -- "Round-Robin SDK" --> Gemini["Google Gemini API"]
    BE -- "Base64 Upload" --> Cloudinary["Cloudinary Storage"]
```

### Current Architectural Characteristics
- **Unified Entry Point:** `backend/server.js` mounts CORS, JSON/URL-encoded parsers (`10mb`), per-request `connectDB()` middleware, REST routes (`/api/auth`, `/api/sessions`, `/api/questions`, `/api/ai/*`), and static `/uploads` serving.
- **Stateless Auth:** Email/password with `bcryptjs` and 7-day JWTs verified by `protect` (`backend/middlewares/authMiddleware.js`).
- **Synchronous AI Calls:** `backend/utils/geminiClient.js` rotates across models in `GEMINI_MODEL_LIST` / `GEMINI_MODEL` in process memory and blocks the HTTP request until Gemini returns JSON.
- **No Cache / Queue / Automated Tests:** No Redis, BullMQ, Zod schema validation, or automated test runner exists yet.

---

## 2. Target Three-Mode Architecture (Proposed)

The platform will evolve into three independent, cohesive preparation modes sharing authentication, user ownership, MongoDB persistence, and the monochrome Tailwind v4 design system:

```mermaid
flowchart TD
    Client["React 19 + Vite SPA (Vercel)"]
    API["Express 5 Unified API (Render)"]
    Auth["JWT Auth + Ownership Guards + Zod"]
    Mongo["MongoDB Atlas (Source of Truth + Optional Vector Search)"]
    Redis["Redis / ioredis (Cache, Rate Limits, Ephemeral Session State)"]
    Queue["BullMQ Workers (Async PDF Indexing & Post-Interview Reports)"]

    Client -- "REST / SSE / Audio" --> API
    API --> Auth
    Auth --> M1["Mode 1: Domain Q&A Service (Existing)"]
    Auth --> M2["Mode 2: Resume Prep Service (LangChain.js + PDF Parser + Zod)"]
    Auth --> M3["Mode 3: Voice Interview Orchestrator (LangGraph.js + STT/TTS)"]

    M1 --> LLM["LLM Gateway (Gemini + Groq, Timeouts & Retries)"]
    M2 --> LLM
    M3 --> LLM

    M1 --> Mongo
    M2 --> Mongo
    M3 --> Mongo

    API --> Redis
    M3 -- "Turn State / Timers (Low Latency)" --> Redis
    M2 -- "Heavy Async Jobs" --> Queue
    M3 -- "Post-Session Evaluation" --> Queue
    Queue --> Redis
    Queue --> Mongo
```

### Mode Independence & Responsibilities

| Mode | Core Engine | Sync vs. Async Boundary | Primary Store |
| :--- | :--- | :--- | :--- |
| **Mode 1: Domain & Stack Prep** *(Existing)* | `@google/generative-ai` / Gemini client | Synchronous HTTP Q&A and concept explanation | MongoDB (`Session`, `Question`) |
| **Mode 2: Resume-Based Prep** *(Planned)* | `LangChain.js` + `Zod` + PDF parser | Sync upload validation & immediate structured extraction or queued heavy indexing via `BullMQ` | MongoDB (`Resume`, `Session`, `Question`) + Redis cache |
| **Mode 3: Interactive Voice Interview** *(Planned)* | `LangGraph.js` + STT/TTS + `Zod` | **Strictly synchronous/streaming** per conversational turn (no BullMQ in turn path); async `BullMQ` only for post-interview analytics/reports | Redis (ephemeral turn/timer state) + MongoDB (durable transcripts & evaluations) |

---

## 3. Infrastructure & Zero-Budget Deployment Topology

All target services obey the **$0 infrastructure constraint** defined in [AGENTS.md](AGENTS.md):

| Component | Local Development | Production Target ($0 Tier) | Notes / Constraints |
| :--- | :--- | :--- | :--- |
| **Frontend** | Vite Dev Server (`localhost:5173`) | **Vercel** | Static SPA with `vercel.json` rewrites |
| **Backend API** | Node.js / Nodemon (`localhost:8000`) | **Render** (Free Web Service) | Express 5 unified backend; no separate Python backend |
| **Database** | MongoDB Atlas (M0) / Local MongoDB | **MongoDB Atlas (M0 Free Tier)** | Permanent source of truth; Atlas Vector Search only if justified |
| **Redis** | **Local Docker** (`redis:alpine`) | Free hosted Redis tier when required | Ephemeral cache, rate-limiting, BullMQ backing only |
| **BullMQ Workers** | **Local Docker** container | Evaluated separately under $0 constraints | Background jobs only (PDF indexing, heavy evaluation) |
| **CI/CD & Registry** | **Local Docker Jenkins** | **Docker Hub** (free public/single private) | Automated lint, test, build, and image publish pipeline |
| **Prohibited** | — | **None** | No AWS, RabbitMQ, Kafka, Kubernetes, or paid SaaS |

---

## 4. Core Architectural Boundaries & Invariants

1. **Backward Compatibility:** Existing `/api/auth/*`, `/api/sessions/*`, `/api/questions/*`, and `/api/ai/*` endpoints remain functional with unchanged response contracts for Mode 1 clients.
2. **Untrusted Document Isolation:** Uploaded PDFs are validated (MIME type, magic bytes/structure, file size), sanitized, and wrapped against prompt injection before any LangChain.js prompt execution.
3. **Strict Ownership Enforcement:** Every read, write, update, and delete operation on sessions, questions, resumes, and voice transcripts verifies `resource.user === req.user._id`.
4. **Resilience at Boundaries:** All external LLM (Gemini, Groq), STT/TTS, Cloudinary, and parser calls must enforce bounded timeouts, bounded retries, and `Zod` schema validation.
