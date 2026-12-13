# API Contracts & Data Schemas

This document catalogs all **existing Phase 0 REST endpoints**, **Mongoose models**, **environment variable contracts**, and **planned endpoint namespaces** for Modes 2 and 3.

> All existing routes and response formats listed in Sections 1–2 **must remain backward compatible** across all upcoming phases.

---

## 1. Existing REST Endpoints (`backend/server.js`)

Base URL (local): `http://localhost:8000` (configured via `PORT` in `backend/.env` and `VITE_API_URL` in `frontend/interview-prep-ai/.env`).

### Health Check
| Method | Path | Auth | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | `200` `{ message: "ASAP AI Interviewer API is running ✅", env: string }` |

### Authentication (`/api/auth` — `backend/routes/authRoutes.js`)
| Method | Path | Auth | Request Payload | Success Response | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `{ name, email, password, profileImageUrl? }` | `201` `{ _id, name, email, profileImageUrl, token }` | `400` User already exists · `500` Server error |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200` `{ _id, name, email, profileImageUrl, token }` | `401` Invalid credentials · `500` Server error |
| `GET` | `/api/auth/profile` | Bearer JWT (`protect`) | — | `200` User document without `password` | `401` No/invalid token · `404` User not found · `500` Server error |
| `POST` | `/api/auth/upload-image` | Public | `multipart/form-data` (`image` file) | `200` `{ imageUrl: string }` (Cloudinary `secure_url`) | `400` No file uploaded · `500` Upload failed |

### Sessions (`/api/sessions` — `backend/routes/sessionRoutes.js`)
| Method | Path | Auth | Request Payload | Success Response | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/sessions/create` | Bearer JWT | `{ role, experience, topicsToFocus, description?, questions: [{ question, answer }] }` | `201` `{ success: true, session }` | `401` Auth · `500` Server Error |
| `GET` | `/api/sessions/my-sessions` | Bearer JWT | — | `200` `Session[]` (sorted `createdAt: -1`, populated `questions`) | `401` Auth · `500` Server Error |
| `GET` | `/api/sessions/stats` | Bearer JWT | — | `200` `{ success: true, stats: { totalSessions, totalQuestions, totalPinnedQuestions, rolesPracticed } }` | `401` Auth · `500` Server Error |
| `GET` | `/api/sessions/:id` | Bearer JWT | URL param `id` | `200` `{ success: true, session }` (`questions` sorted `isPinned: -1, createdAt: 1`) | `401` Auth · `404` Not found · `500` Server Error |
| `DELETE` | `/api/sessions/:id` | Bearer JWT + Owner | URL param `id` | `200` `{ message: "Session deleted successfully" }` | `401` Auth / Not authorized · `404` Not found · `500` Server Error |

### Questions (`/api/questions` — `backend/routes/questionRoutes.js`)
| Method | Path | Auth | Request Payload | Success Response | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/questions/add` | Bearer JWT | `{ sessionId, questions: [{ question, answer }] }` | `201` `Question[]` | `400` Invalid input · `401` Auth · `404` Session not found · `500` Server Error |
| `POST` | `/api/questions/:id/pin` | Bearer JWT | URL param `id` | `200` `{ success: true, question }` | `401` Auth · `404` Question not found · `500` Server Error |
| `POST` | `/api/questions/:id/note` | Bearer JWT | URL param `id`, `{ note }` | `200` `{ success: true, question }` | `401` Auth · `404` Question not found · `500` Server Error |

### AI Generation (`/api/ai/*` — `backend/server.js`)
| Method | Path | Auth | Request Payload | Success Response | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST`* | `/api/ai/generate-questions` | Bearer JWT | `{ role, experience, topicsToFocus, numberOfQuestions }` | `200` `[{ question: string, answer: string }]` | `400` Missing fields · `401` Auth · `429` Quota/rate limit · `500` Generation failed |
| `POST`* | `/api/ai/generate-explanation` | Bearer JWT | `{ question }` | `200` `{ title: string, explanation: string }` | `400` Missing fields · `401` Auth · `429` Quota/rate limit · `500` Generation failed |

*\*Currently mounted with `app.use(...)` in `backend/server.js`; planned hardening will tighten these to `app.post(...)`.*

---

## 2. Existing Mongoose Schemas (`backend/models/`)

### `User` (`models/User.js`)
| Field | Type | Constraints / Default |
| :--- | :--- | :--- |
| `name` | `String` | `required: true` |
| `email` | `String` | `required: true, unique: true` |
| `password` | `String` | `required: true` (bcrypt hash) |
| `profileImageUrl` | `String` | `default: null` |
| `timestamps` | `Date` | `createdAt`, `updatedAt` |

### `Session` (`models/Session.js`)
| Field | Type | Constraints / Default |
| :--- | :--- | :--- |
| `user` | `ObjectId` (`ref: "User"`) | Session owner |
| `role` | `String` | `required: true` |
| `experience` | `String` | `required: true` |
| `topicsToFocus` | `String` | `required: true` |
| `description` | `String` | Optional |
| `questions` | `[ObjectId]` (`ref: "Question"`) | Ordered question references |
| `timestamps` | `Date` | `createdAt`, `updatedAt` |

### `Question` (`models/Question.js`)
| Field | Type | Constraints / Default |
| :--- | :--- | :--- |
| `session` | `ObjectId` (`ref: "Session"`) | Parent session |
| `question` | `String` | Prompt text |
| `answer` | `String` | Markdown answer |
| `note` | `String` | User note (API-ready; UI pending) |
| `isPinned` | `Boolean` | `default: false` |
| `timestamps` | `Date` | `createdAt`, `updatedAt` |

---

## 3. Environment Variable Contracts (Names Only)

### Backend (`backend/.env`)
- **Required:** `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `NODE_ENV` (`development` locally; `production` serverless)
- **Required for uploads:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **Optional:** `GEMINI_MODEL`, `GEMINI_MODEL_LIST`, `FRONTEND_URL`, `PORT`

### Frontend (`frontend/interview-prep-ai/.env`)
- **Required / Defaulted:** `VITE_API_URL` (falls back to `http://localhost:8000`)
- **Optional (Contact page & EmailJS):** `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY`, `VITE_CONTACT_EMAIL`, `VITE_CONTACT_GITHUB_URL`, `VITE_CONTACT_GITHUB_USERNAME`, `VITE_CONTACT_LINKEDIN_URL`, `VITE_CONTACT_PROJECT_URL`

---

## 4. Planned API Namespaces (Modes 2 & 3 — Draft Contracts)

| Mode | Planned Prefix | Responsibilities |
| :--- | :--- | :--- |
| **Mode 2 (Resume Prep)** | `/api/resumes/*`, `/api/sessions/from-resume` | Authenticated PDF upload, validation, LangChain.js structured extraction (`Resume` model), async job status polling (`GET /api/resumes/:id/status`), personalized Q&A session generation |
| **Mode 3 (Voice Interview)** | `/api/voice-interviews/*` | Start stateful LangGraph.js session, submit audio/transcript turn (`POST /api/voice-interviews/:id/turn`), STT/TTS handling, timer enforcement, final evaluation report retrieval (`GET /api/voice-interviews/:id/evaluation`) |
