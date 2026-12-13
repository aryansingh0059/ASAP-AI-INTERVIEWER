# Current System Analysis (Baseline — Mode 1)

This document records the exact state of the **ASAP AI Interviewer** codebase as of Phase 0 (before introducing LangChain.js, LangGraph.js, Redis, or BullMQ).

---

## 1. Repository Structure & Dependencies

```text
ASAP-AI-INTERVIEWER/
├── AGENTS.md                        # Permanent project & workflow rules
├── LICENSE                          # MIT License (Soham Ghosh & Aryan Singh)
├── README.md                        # Project overview & setup links
├── SETUP.md                         # Credential & local setup guide
├── backend/
│   ├── config/
│   │   ├── cloudinary.js            # Cloudinary v2 SDK + unused Multer CloudinaryStorage
│   │   └── db.js                    # Serverless-safe global Mongoose cache
│   ├── controllers/
│   │   ├── aiController.js          # Question & concept explanation handlers
│   │   ├── authController.js        # Register, login, profile handlers
│   │   ├── questionController.js    # Add, pin, note handlers
│   │   └── sessionController.js     # Create, list, get, delete, stats aggregation
│   ├── middlewares/
│   │   ├── authMiddleware.js        # JWT Bearer verification (`protect`)
│   │   └── uploadMiddleware.js      # Multer `memoryStorage()`
│   ├── models/
│   │   ├── Question.js
│   │   ├── Session.js
│   │   └── User.js
│   ├── routes/
│   │   ├── authRoutes.js            # Auth routes + `/upload-image`
│   │   ├── questionRoutes.js
│   │   └── sessionRoutes.js
│   ├── utils/
│   │   ├── geminiClient.js          # Round-robin Gemini model rotation
│   │   └── prompts.js               # Prompt builders for Q&A and explanations
│   ├── .env.example
│   ├── package.json                 # Express 5.1.0, Mongoose 8.16.0, CommonJS
│   ├── server.js                    # Express entrypoint (`PORT=8000`)
│   ├── showLookupResult.js          # Standalone `$lookup` demo script
│   ├── test-cloudinary.js           # Standalone Cloudinary upload test
│   └── vercel.json                  # `@vercel/node` rewrite config (`maxDuration: 30`)
└── frontend/interview-prep-ai/
    ├── index.html
    ├── eslint.config.js             # ESLint 9 flat config
    ├── package.json                 # React 19.1.0, Vite 6.3.5, Tailwind CSS 4.1.10
    ├── vite.config.js               # `@vitejs/plugin-react` + `@tailwindcss/vite`
    ├── vercel.json                  # SPA catch-all rewrite to `/index.html`
    └── src/
        ├── App.jsx                  # BrowserRouter routes
        ├── main.jsx                 # React StrictMode mount
        ├── index.css                # Tailwind v4 theme tokens & utility classes
        ├── context/userContext.jsx  # Auth state & token hydration
        ├── pages/
        │   ├── LandingPage.jsx
        │   ├── ContactUs.jsx
        │   ├── Auth/{Login,SignUp}.jsx
        │   ├── Home/{Dashboard,CreateSessionForm}.jsx
        │   └── InterviewPrep/{InterviewPrep,components/*}.jsx
        ├── components/              # Cards, Inputs, Layouts, Loaders, Modal, Drawer
        └── utils/                   # apiPaths, axiosInstance, uploadImage, data, helper
```

### Dependency & Lockfile Audit
- **Backend (`backend/package.json`):** `express` (`^5.1.0`), `mongoose` (`^8.16.0`), `@google/generative-ai` (`^0.24.1`), `@google/genai` (`^1.5.1` — **unused** in source), `bcryptjs` (`^3.0.2`), `jsonwebtoken` (`^9.0.2`), `cloudinary` (`^1.41.3`), `multer` (`^1.4.5-lts.1`), `multer-storage-cloudinary` (`^4.0.0` — imported in `config/cloudinary.js` but **unused** by routes), `cors` (`^2.8.5`), `dotenv` (`^16.5.0`), `nodemon` (`^3.1.10` dev).
- **Frontend (`frontend/interview-prep-ai/package.json`):** `react` (`^19.1.0`), `react-dom` (`^19.1.0`), `react-router-dom` (`^7.6.2`), `axios` (`^1.10.0`), `tailwindcss` (`^4.1.10`), `@tailwindcss/vite` (`^4.1.10`), `@emailjs/browser` (`^4.4.1`), `framer-motion` (`^12.18.1`), `moment` (`^2.30.1`), `react-hot-toast` (`^2.5.2`), `react-icons` (`^5.5.0`), `react-markdown` (`^10.1.0`), `react-syntax-highlighter` (`^15.6.1`), `remark-gfm` (`^4.0.1`).
- **Testing:** Neither `package.json` defines a `"test"` script or test dependencies.

---

## 2. Backend Analysis

### Initialization, Middleware & Database Connection
- `backend/server.js` loads `dotenv` at line 1, configures dynamic `cors` allowing `http://localhost:<port>`, `http://127.0.0.1:<port>`, `*.vercel.app`, and comma-separated `FRONTEND_URL` entries (`credentials: true`).
- Registers `express.json({ limit: "10mb" })` and `express.urlencoded({ extended: true, limit: "10mb" })`.
- Registers a global middleware (`app.use(async (req, res, next) => await connectDB())`) before routes so every request ensures a MongoDB connection via `global.mongooseCache` (`bufferCommands: false` in `backend/config/db.js`).
- Mounts:
  - `/api/auth` → `authRoutes`
  - `/api/sessions` → `sessionRoutes`
  - `/api/questions` → `questionRoutes`
  - `app.use("/api/ai/generate-questions", protect, generateInterviewQuestions)`
  - `app.use("/api/ai/generate-explanation", protect, generateConceptExplanation)`
  - `/uploads` → static directory (`backend/uploads/`)
  - `GET /` → health JSON `{ message, env }`
- Calls `app.listen(PORT || 8000)` **only** when `process.env.NODE_ENV !== "production"` (Vercel exports `app`).

### Authentication & Authorization
- **Password Hashing:** `bcryptjs` (`genSalt(10)` + `hash`) in `authController.js`.
- **JWT Issuance:** `jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "7d" })`, throwing if `JWT_SECRET` is unset.
- **Verification (`protect` in `authMiddleware.js`):** Checks `req.headers.authorization` for `Bearer`, verifies JWT with `process.env.JWT_SECRET`, queries `User.findById(decoded.id).select("-password")`, assigns `req.user`, and calls `next()`.

### Gemini AI Client & Prompts (`utils/geminiClient.js`, `utils/prompts.js`)
- Initializes `new GoogleGenerativeAI(process.env.GEMINI_API_KEY)` at module load.
- Builds `MODELS` from `GEMINI_MODEL_LIST` (comma-separated), falling back to `GEMINI_MODEL` or `"gemini-2.5-flash-lite"`.
- Maintains process-local `currentModelIndex = 0` for round-robin rotation.
- On `callGemini(prompt)`:
  1. Tries `MODELS[currentModelIndex]`.
  2. Rejects empty/whitespace responses.
  3. On success: advances `currentModelIndex` to distribute load evenly and returns raw text.
  4. On any error: detects quota/429 via `isQuotaError(err)`, advances `currentModelIndex`, waits `1000ms` (quota) or `500ms` (other error), and retries across `MODELS.length` attempts before throwing `"Failed to generate questions. Please check your API key and try again."`.
- `aiController.js` strips leading/trailing Markdown code fences via `cleanJSON(raw)` and parses with `JSON.parse()`.

### Session, Question, Stats & Cloudinary Flows
- **Session CRUD (`sessionController.js`):**
  - `createSession`: Creates `Session` for `req.user._id`, creates `Question` docs via `Promise.all`, stores IDs in `session.questions`, saves, and returns `201`.
  - `getMySessions`: Queries `Session.find({ user: req.user.id }).sort({ createdAt: -1 }).populate("questions")`.
  - `getSessionById`: Queries `Session.findById(req.params.id).populate({ path: "questions", options: { sort: { isPinned: -1, createdAt: 1 } } })`.
  - `deleteSession`: Verifies `session.user.toString() === req.user.id`, deletes child `Question` docs, then deletes the `Session`.
  - `getSessionStats`: Runs a 5-stage MongoDB aggregation on `Session` (`$match` user → `$lookup` `questions` → `$addFields` counts → `$group` totals + `$addToSet` `rolesPracticed` → `$project`).
- **Question Operations (`questionController.js`):**
  - `addQuestionsToSession`: `Question.insertMany(...)` and pushes IDs onto `session.questions`.
  - `togglePinQuestion`: Flips `question.isPinned` and saves.
  - `updateQuestionNote`: Updates `question.note = note || ""` and saves.
- **Cloudinary (`authRoutes.js`):** `/api/auth/upload-image` uses `upload.single("image")` (`multer.memoryStorage()`), converts `req.file.buffer` to a base64 data URI, and calls `cloudinary.uploader.upload(base64Image, { folder: "ai_interviewer_profiles" })`.

### Mode 1 Request Lifecycle (Domain Interview Session Creation)

```mermaid
sequenceDiagram
    participant U as User (React)
    participant AX as Axios Interceptor
    participant API as Express + protect
    participant AI as aiController + geminiClient
    participant GM as Google Gemini API
    participant SC as sessionController
    participant DB as MongoDB Atlas

    U->>AX: Submit CreateSessionForm (role, experience, topics, description)
    AX->>API: POST /api/ai/generate-questions (Authorization: Bearer JWT)
    API->>DB: Verify User via decoded JWT id
    API->>AI: generateInterviewQuestions()
    AI->>GM: generateContent(questionAnswerPrompt) [model rotation]
    GM-->>AI: JSON array [{question, answer}, ...]
    AI-->>U: 200 OK JSON array
    U->>AX: POST /api/sessions/create (metadata + questions[])
    AX->>API: Forward request with Bearer JWT
    API->>SC: createSession()
    SC->>DB: Session.create() + Question.create() + session.save()
    DB-->>SC: Saved Session + Question IDs
    SC-->>U: 201 { success: true, session }
    U->>U: Navigate to /interview-prep/:sessionId
```

---

## 3. Frontend Analysis

### Routing, Auth Context & Axios
- **`App.jsx`:** Wraps routes in `<UserProvider>` and `<Router>`: `/` (`LandingPage`), `/dashboard` (`Dashboard`), `/interview-prep/:sessionId` (`InterviewPrep`), `/contact` (`ContactUs`), plus `<Toaster />`.
- **`UserContext` (`context/userContext.jsx`):** On mount, checks `localStorage.getItem("token")`. If present, fetches `GET /api/auth/profile`; on failure, calls `clearUser()`.
- **`axiosInstance.js`:** Configured with `baseURL: BASE_URL` (`import.meta.env.VITE_API_URL || "http://localhost:8000"`), `timeout: 80000` (80s), Bearer token request interceptor, and a response interceptor that sets `window.location.href = "/"` on HTTP `401`.

### Pages, Reusable Components & Design System
- **Pages:** `LandingPage` (hero, features, auth modal), `Login` / `SignUp` (optional avatar upload via `uploadImage.js`), `Dashboard` (video hero `/Ai.mp4`, 4-card stats bar, session cards grid, create/delete modals), `CreateSessionForm` (generates 10 questions then creates session), `InterviewPrep` (session header, animated `QuestionCard` accordion, `Learn More` concept drawer with `SkeletonLoader` + `AIResponsePreview`, `Load More Questions`), and `ContactUs` (EmailJS form + `VITE_CONTACT_*` links).
- **Reusable Components:** `Navbar`, `DashboardLayout`, `Modal`, `Drawer`, `SummaryCard`, `QuestionCard`, `ProfileInfoCard`, `AIResponsePreview` (`react-markdown`, `remark-gfm`, `SyntaxHighlighter` `oneLight`), `RoleInfoHeader`, `Input`, `ProfilePhotoSelector`, `SkeletonLoader`, `SpinnerLoader`, `DeleteAlertContent`.
- **Design System (`index.css`):** Tailwind CSS v4 with `--font-display: "Urbanist", sans-serif`, `--color-primary: #0A0D12`, monochrome black/white/gray palette, rounded-2xl cards, ambient animated blobs, `.input-box`, `.btn-primary`, `.btn-small`, `.glass-card`, and `.card-hover`.

---

## 4. Security, Reliability & Quality Findings (Observed in Code)

### Critical / High Findings
1. **IDOR / Missing Ownership Checks:**
   - `GET /api/sessions/:id` (`sessionController.js:61-78`) does **not** verify `session.user.toString() === req.user.id`.
   - `POST /api/questions/add` (`questionController.js:7-38`) does **not** verify `session.user.toString() === req.user.id`.
   - `POST /api/questions/:id/pin` (`questionController.js:44-59`) and `POST /api/questions/:id/note` (`questionController.js:65-81`) do **not** check ownership against the parent `Session`.
2. **Deleted-User Null Crash in `protect` (`authMiddleware.js:12-13`):** `req.user = await User.findById(decoded.id).select("-password")` calls `next()` without verifying `req.user` exists, risking `TypeError` on `req.user._id` downstream.
3. **Unrestricted Public Image Upload (`authRoutes.js:14-37`, `uploadMiddleware.js`):** `POST /api/auth/upload-image` has no authentication, no MIME/magic-byte filter, no file size cap, and no rate limit.
4. **Missing Request Validation & Rate Limiting:** Controllers trust `req.body` directly (e.g., no Zod validation on auth passwords, session fields, or `questions` arrays; `createSession` crashes with 500 if `questions` is missing/non-array). No rate limiting exists on auth, upload, or AI endpoints.

### Medium / Reliability & UX Bugs
5. **`InterviewPrep.jsx` `ReferenceError` (`InterviewPrep.jsx:123,125`):** `uploadMoreQuestions` `catch` block calls `setError(...)`, which is undefined (state setter is `setErrorMsg`).
6. **Stale Dashboard Stats on Delete (`Dashboard.jsx:55-64`):** `deleteSession` refreshes `fetchAllSessions()` but does not call `fetchStats()`.
7. **Unprotected Frontend Routes (`App.jsx`, `DashboardLayout.jsx`):** No `<ProtectedRoute>` redirect; unauthenticated visits to `/dashboard` render an empty frame below `Navbar` and still fire `fetchAllSessions()` / `fetchStats()`.
8. **Disconnected Notes UI:** `POST /api/questions/:id/note` and `Question.note` exist on backend + `apiPaths.js`, but no UI renders or edits notes.
9. **LLM Boundary Resilience (`aiController.js`, `geminiClient.js`):** `JSON.parse(cleanJSON(rawText))` lacks Zod schema validation and repair; `callGemini` lacks explicit request timeouts; `currentModelIndex` is non-shared process memory.
10. **401 Token Cleanup (`axiosInstance.js:36-39`):** Redirects to `/` on `401` without clearing `localStorage.removeItem("token")` immediately.
11. **Dead/Unused Code & Config:** Unused `@google/genai` dependency (`backend/package.json`), unused `CloudinaryStorage` export (`backend/config/cloudinary.js`), `app.use` instead of `app.post` for `/api/ai/*` (`server.js:55-56`), no centralized Express 404/error middleware, and legacy files in `backend/uploads/`.

---

## 5. Phase 0 Baseline Verification Results

| Check | Command | Result | Notes |
| :--- | :--- | :--- | :--- |
| **Backend JS Syntax** | `node --check` on all `.js` files in `backend/` | **PASS** (exit `0`) | All backend files parse cleanly |
| **Frontend Build** | `npm run build` (`vite build`) | **PASS** (exit `0`, `12.84s`) | `1861` modules transformed; chunk size warning (>500 kB) on main JS bundle |
| **Frontend Lint** | `npm run lint` (`eslint .`) | **FAIL** (exit `1`) | **11 pre-existing issues** (8 errors, 3 warnings): `InterviewPrep.jsx` (`setError` undefined, unused `motion`, `useEffect` deps), `ContactUs.jsx` (unused `subject`, `Icon`), `AIResponsePreview.jsx` (unused `node`), `RoleInfoHeader.jsx` (unused `description`), `LandingPage.jsx` (unused `i`), `userContext.jsx` (fast-refresh + `useEffect` deps) |
| **Automated Tests** | — | **Not Present** | Zero unit/integration tests exist in either package |
| **Browser Verification** | `browser` subagent on `http://localhost:5173` | **UNAVAILABLE** | `BROWSER_CONNECTION_FAILED`: Chrome remote debugging (`DevToolsActivePort`) not active on host |
