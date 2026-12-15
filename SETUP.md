# Local Setup & Configuration Guide

This guide explains how to configure, install, and run **ASAP AI Interviewer** independently using your own credentials, database, authentication secrets, and external service accounts.

---

## 1. Architecture & External Services Overview

| Layer | Technology / Service | Source Location |
| :--- | :--- | :--- |
| **Backend API** | Node.js, Express 5 (CommonJS), Vercel-ready | `backend/server.js` |
| **Database** | MongoDB + Mongoose 8 | `backend/config/db.js` |
| **Authentication** | Email/Password + `bcryptjs` + JWT (7-day expiry) | `backend/controllers/authController.js`, `backend/middlewares/authMiddleware.js` |
| **AI Providers** | LangChain.js (`@langchain/google-genai`, `@langchain/groq`) with model rotation & fallback | `backend/services/ai/aiService.js`, `backend/services/ai/providerRouter.js` |
| **Image Storage** | Cloudinary + Multer (memory storage → base64 upload) | `backend/config/cloudinary.js`, `backend/routes/authRoutes.js` |
| **Frontend UI** | React 19, Vite 6, Tailwind CSS 4, Axios | `frontend/interview-prep-ai/` |
| **Contact Form** | EmailJS (`@emailjs/browser`) | `frontend/interview-prep-ai/src/pages/ContactUs.jsx` |

> **Note on Original `README.md` Discrepancies:**
> - The source code uses `MONGO_URI` (not `MONGODB_URI`).
> - The backend defaults to port `8000` (not `5000`).
> - The frontend lives in `frontend/interview-prep-ai` and runs with `npm run dev` on Vite port `5173` (not `frontend` / `npm start` on `3000`).

---

## 2. Prerequisites

- **Node.js** v18 or higher (tested with Node v24.10.0 / npm 11.6.1)
- **MongoDB** account ([MongoDB Atlas](https://www.mongodb.com/atlas) free M0 tier) or a local MongoDB Community Server
- **Google AI Studio** account for a Gemini API key
- **Cloudinary** account (for user profile picture uploads during sign-up)
- **EmailJS** account *(optional — only required if you want the `/contact` page form to send emails)*

---

## 3. Obtaining Credentials & Configuring External Services

The files `backend/.env` and `frontend/interview-prep-ai/.env` have already been generated with a secure random `JWT_SECRET` and local development defaults. Fill in the placeholders for your own external service accounts:

### A. MongoDB (`MONGO_URI`)
1. Go to [MongoDB Atlas](https://www.mongodb.com/atlas) and sign in or create a free account.
2. Create a cluster (e.g., an **M0 Free** shared cluster).
3. Under **Database Access**, create a database user with read/write permissions and save the username and password.
4. Under **Network Access**, add your current IP address (or `0.0.0.0/0` for development/Vercel serverless access).
5. Click **Connect → Drivers → Node.js** and copy the connection string:
   ```text
   mongodb+srv://<db_username>:<db_password>@<cluster>.mongodb.net/ai-interviewer?retryWrites=true&w=majority
   ```
6. Paste this into `backend/.env` as `MONGO_URI`.
   - *Local MongoDB alternative:* `mongodb://127.0.0.1:27017/ai-interviewer`

### B. Authentication Secret (`JWT_SECRET`)
- A cryptographically strong 512-bit random `JWT_SECRET` has already been generated for you in `backend/.env`.
- If you ever need to rotate it, run:
  ```bash
  node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
  ```

### C. AI Providers — Google Gemini & Groq (`GEMINI_*`, `GROQ_*`, `AI_*`)
1. **Google Gemini:** Visit [Google AI Studio](https://aistudio.google.com/apikey), click **Create API key**, and paste it into `backend/.env` as `GEMINI_API_KEY`.
   - `GEMINI_MODEL_LIST` accepts a comma-separated list of Gemini models (e.g., `gemini-2.5-flash-lite,gemini-2.5-flash`) for round-robin rotation.
   - `GEMINI_MODEL` acts as a single-model fallback if `GEMINI_MODEL_LIST` is not set (default: `gemini-2.5-flash-lite`).
2. **Groq *(Fallback or Primary Provider)*:** Create a free API key at [Groq Console](https://console.groq.com/keys) and add `GROQ_API_KEY` to `backend/.env` (optional if using Gemini only, recommended for automatic fallback).
   - `GROQ_MODEL_LIST` / `GROQ_MODEL` configure Groq models (default: `llama-3.3-70b-versatile`).
3. **Provider Routing & Resilience (`backend/.env`):**
   - `AI_PRIMARY_PROVIDER` (`gemini` or `groq`, default: `gemini`)
   - `AI_FALLBACK_PROVIDER` (`groq`, `gemini`, or `none`, default: `groq`)
   - `AI_REQUEST_TIMEOUT_MS` (overall deadline in ms, default: `25000`)
   - `AI_ATTEMPT_TIMEOUT_MS` (per-attempt timeout in ms, default: `10000`)
   - `AI_MAX_RETRIES` (bounded retries per provider, default: `2`)

### D. Cloudinary (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`)
1. Sign up or log in at [Cloudinary](https://cloudinary.com/).
2. Open your **Programmable Media Dashboard** (or **Settings → Access Keys**).
3. Copy your **Cloud Name**, **API Key**, and **API Secret**.
4. Update `backend/.env`:
   ```env
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   ```
5. *(Optional verification)* After installing backend dependencies, test your Cloudinary credentials with:
   ```bash
   cd backend
   node test-cloudinary.js
   ```

### E. Redis *(Optional — Caching & Distributed Rate Limiting)*
1. **Local Development (Docker Compose):**
   ```bash
   docker compose up -d
   ```
   This starts `redis:7-alpine` bound to `127.0.0.1:6379` with persistent AOF storage (`redis_data` volume).
2. **Remote Free Hosted Redis (TLS):** Set `REDIS_URL=rediss://default:<password>@<host>:<port>` (TLS is auto-enabled for `rediss://`, or set `REDIS_TLS=true`).
3. **Graceful Degradation:** If Redis is stopped or `REDIS_ENABLED=false`, AI generation continues working (cache-aside fails open), while rate limiting defaults to `memory-fallback` (`RATE_LIMIT_AUTH_FAILURE_POLICY=memory-fallback` or `fail-closed`; `RATE_LIMIT_AI_FAILURE_POLICY=memory-fallback` or `fail-open`).

### F. EmailJS *(Optional — Contact Us Page)*
1. Create a free account at [EmailJS](https://www.emailjs.com/).
2. Add an **Email Service** (e.g., Gmail) and note the **Service ID**.
3. Create an **Email Template** containing variables matching the contact form field names: `name`, `email`, `subject`, `message`. Note the **Template ID**.
4. Copy your **Public Key** from **Account → General**.
5. Set `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, and `VITE_EMAILJS_PUBLIC_KEY` in `frontend/interview-prep-ai/.env`.
6. Optionally customize `VITE_CONTACT_EMAIL`, `VITE_CONTACT_GITHUB_URL`, `VITE_CONTACT_GITHUB_USERNAME`, `VITE_CONTACT_LINKEDIN_URL`, and `VITE_CONTACT_PROJECT_URL` in `frontend/interview-prep-ai/.env` to display your own contact links.

### G. Resume Processing & Privacy (`RESUME_*`)
- `RESUME_MAX_FILE_SIZE_BYTES` defaults to `5242880` (5 MB).
- `RESUME_MAX_TEXT_CHARS` caps extracted text length before AI analysis (default `24000`).
- `RESUME_STORE_PRIVATE_ASSET` defaults to `false` (stores only metadata, sanitized text, and structured analysis in MongoDB—never public asset URLs). Setting `true` uses Cloudinary `type: "authenticated"` raw assets without exposing public URLs.
- `RESUME_RETENTION_DAYS` sets MongoDB TTL retention (default `90` days).

---

## 4. Installing Dependencies

Install dependencies separately for both the backend and frontend packages:

```bash
# 1. Install backend dependencies
cd backend
npm install

# 2. Install frontend dependencies
cd ../frontend/interview-prep-ai
npm install
```

> **Note:** `backend/package.json` includes `@google/genai` alongside `@google/generative-ai`; the active codebase only imports `@google/generative-ai`. No packages are missing from either `package.json`.

---

## 5. Running the Application Locally

Ensure `PORT=8000` is configured in `backend/.env` (when `VERCEL=1`, Express exports `app` directly without binding a port; otherwise `node server.js` binds `PORT` cleanly in both `development` and `production`).

### Terminal 0 — Start Local Redis *(Cache + Dedicated `noeviction` Queue Redis)*
```bash
docker compose up -d
```
This starts:
- `redis` (`127.0.0.1:6379`) for caching & distributed rate limiting
- `redis-queue` (`127.0.0.1:6380`, `--maxmemory-policy noeviction`) for BullMQ background queues

### Terminal 1 — Start Backend Express API (`http://localhost:8000`)
```bash
cd backend
npm run dev
```
You should see:
- `Cloudinary Initialized for Cloud: ...`
- `Server running on port 8000`

Visit `http://localhost:8000/` to verify the JSON health check response.

### Terminal 2 — Start Independent Resume Worker *(Required for Async PDF Analysis)*
```bash
cd backend
npm run worker:resume:dev   # or `npm run worker:resume` in production
```
> **Important:** Persistent BullMQ workers run only in this standalone process and are never started inside Express/Vercel HTTP functions.

### Optional Terminal 2B — Start Question Generation Worker *(Only if `QUEUE_QUESTIONS_ENABLED=true`)*
```bash
cd backend
npm run worker:questions:dev   # or `npm run worker:questions`
```
When `QUEUE_QUESTIONS_ENABLED=false` (the default), Mode 2 resume-based question generation executes synchronously within the Express API without needing a separate worker.

### Terminal 2C — Start Assessment Report Worker *(Phase 7 — when using queue Redis)*
```bash
cd backend
npm run worker:reports:dev   # or `npm run worker:reports` in production
```
> When `QUEUE_REPORTS_ENABLED=false` or queue Redis is offline, assessment report generation falls back cleanly to synchronous evaluation inside the Express API. See [docs/ASSESSMENT_RUBRICS.md](docs/ASSESSMENT_RUBRICS.md) for rubric weights and scoring rules.

For optional large-resume MongoDB Atlas Vector Search configuration, see [docs/ATLAS_VECTOR_SEARCH.md](docs/ATLAS_VECTOR_SEARCH.md).

### Terminal 3 — Start Frontend (`http://localhost:5173`)
```bash
cd frontend/interview-prep-ai
npm run dev
```
Open the URL printed by Vite (typically `http://localhost:5173`) in your browser.

---

## 6. Local Communication & CORS Summary

- **Frontend → Backend:** `frontend/interview-prep-ai/src/utils/apiPaths.js` reads `import.meta.env.VITE_API_URL` (set to `http://localhost:8000` in `frontend/interview-prep-ai/.env`).
- **Backend CORS:** `backend/server.js` allows `http://localhost:<port>`, `http://127.0.0.1:<port>`, `*.vercel.app`, and any comma-separated origins listed in `FRONTEND_URL` (set to `http://localhost:5173` locally).

---

## 7. Interactive Voice Interview Compatibility & Privacy Notes (Phase 6B)

- **Browser Support:**
  - **Chrome / Microsoft Edge (Desktop & Android):** Full Text-to-Speech (`speechSynthesis`) + Speech-to-Text (`SpeechRecognition` / `webkitSpeechRecognition`) + Web Audio microphone metering.
  - **Safari:** Supports `speechSynthesis` and partial `SpeechRecognition`; confirm microphone permission prompts.
  - **Firefox / Headless / Restricted Browsers:** `SpeechRecognition` is typically unsupported; the Interview Room automatically detects this and provides an instant **Text Mode** fallback with zero loss of session state.
- **Privacy & Remote Speech Notice:**
  - ASAP AI Interviewer **never** records or stores raw microphone audio on disk, MongoDB, or Cloudinary.
  - Browser Web Speech API (`SpeechRecognition`) may stream microphone audio to your browser vendor's remote speech recognition service for transcription; users are informed in-app and can switch to **Text Mode** at any time.

---

## 8. Security & Production Deployment Notes

- Never commit `.env` files — `.gitignore` rules in the root, `backend/`, and `frontend/interview-prep-ai/` exclude `.env` and `.env.*` while keeping `.env.example` tracked.
- For **Docker Compose full-stack execution**, see [docs/DOCKER_DEPLOYMENT.md](docs/DOCKER_DEPLOYMENT.md).
- For **Vercel** deployments:
  - Set `VERCEL=1`, `NODE_ENV=production`, and `FRONTEND_URL=https://your-frontend-domain.com` in your backend project environment variables.
  - Set `VITE_API_URL=https://your-backend-domain.com` (and EmailJS/contact variables if used) in your frontend project environment variables.
