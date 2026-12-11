<div align="center">

# ASAP AI Interviewer

### Smart, Personalized Technical Interview Preparation — Powered by Gemini AI & MERN Stack

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Express_5-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_8-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Gemini](https://img.shields.io/badge/Google_Gemini-API-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)

> **Generate role-specific interview questions, explore deep AI concept explanations, capture notes, and track your prep sessions in one place.**

[Setup Guide](SETUP.md) · [Report Bug](https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER/issues) · [Request Feature](https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER/issues)

</div>

---

## Overview

**ASAP AI Interviewer** is a full-stack MERN + Vite application that generates tailored technical interview Q&A sets and on-demand concept breakdowns using Google's Gemini API.

This repository (`aryansingh0059/ASAP-AI-INTERVIEWER`) is an independently maintained version of the MIT-licensed upstream [Ai-Interviewer](https://github.com/SohamGhoshCode/Ai-Interviewer) project, updated for standalone configuration, independent service credentials, and clean local/cloud deployment.

---

## Key Features

- **JWT Authentication & Profile Avatars:** Email/password registration and login with `bcryptjs` password hashing, 7-day JWT sessions, and Cloudinary-backed profile image uploads.
- **Role-Based Interview Sessions:** Generate technical Q&A sets tailored to target job role, years of experience, and focus topics.
- **Gemini Model Rotation:** Round-robin rotation and automatic fallback across configured Gemini models (`GEMINI_MODEL_LIST` / `GEMINI_MODEL`) to handle rate limits gracefully.
- **Deep Concept Explanations:** On-demand AI explanations rendered with Markdown and syntax-highlighted code blocks.
- **Session Organization & Analytics:** Pin key questions, save personal notes, append more generated questions, and view aggregated dashboard stats via MongoDB `$lookup` pipelines.
- **Configurable Contact Page:** Client-side contact form powered by EmailJS with environment-driven social/project links (`VITE_CONTACT_*`).

---

## Architecture & Tech Stack

### Frontend (`frontend/interview-prep-ai`)
- **React 19 + Vite 6** with React Router v7
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Axios** client with JWT bearer interceptor (`VITE_API_URL`)
- **React Markdown + `remark-gfm` + `react-syntax-highlighter`** for formatted AI responses
- **EmailJS** (`@emailjs/browser`) for the `/contact` form

### Backend (`backend`)
- **Node.js + Express 5** (CommonJS, Vercel serverless compatible via `vercel.json`)
- **MongoDB + Mongoose 8** with serverless-safe global connection caching (`MONGO_URI`)
- **Google Gemini SDK** (`@google/generative-ai`) with multi-model fallback (`backend/utils/geminiClient.js`)
- **Cloudinary + Multer** (memory storage → base64 upload to `ai_interviewer_profiles`)

---

## Quick Start

For complete credential setup instructions (MongoDB Atlas, Google AI Studio, Cloudinary, EmailJS), see **[SETUP.md](SETUP.md)**.

### 1. Clone the repository
```bash
git clone https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git
cd ASAP-AI-INTERVIEWER
```

### 2. Install dependencies
```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend/interview-prep-ai
npm install
```

### 3. Configure environment variables
Copy both templates and fill in your credentials:
```bash
cp backend/.env.example backend/.env
cp frontend/interview-prep-ai/.env.example frontend/interview-prep-ai/.env
```
Ensure `NODE_ENV=development` is set in `backend/.env` for local runs (`backend/server.js` skips `app.listen()` when `NODE_ENV=production`).

### 4. Run locally
```bash
# Terminal 1 — Backend (http://localhost:8000)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend/interview-prep-ai
npm run dev
```

---

## API Endpoints

### Auth (`/api/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new user and return JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT |
| `GET` | `/api/auth/profile` | Private | Fetch authenticated user profile |
| `POST` | `/api/auth/upload-image` | Public | Upload profile picture to Cloudinary |

### Sessions (`/api/sessions`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/sessions/create` | Private | Create an interview session and linked questions |
| `GET` | `/api/sessions/my-sessions` | Private | List all sessions for the logged-in user |
| `GET` | `/api/sessions/stats` | Private | Get aggregated session & question statistics |
| `GET` | `/api/sessions/:id` | Private | Fetch session details with sorted questions |
| `DELETE` | `/api/sessions/:id` | Private | Delete a session and its questions |

### Questions (`/api/questions`) & AI (`/api/ai`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/ai/generate-questions` | Private | Generate interview Q&A JSON via Gemini |
| `POST` | `/api/ai/generate-explanation` | Private | Generate a concept explanation via Gemini |
| `POST` | `/api/questions/add` | Private | Append generated questions to a session |
| `POST` | `/api/questions/:id/pin` | Private | Toggle pin status on a question |
| `POST` | `/api/questions/:id/note` | Private | Update personal notes on a question |

---

## Project Structure

```text
ASAP-AI-INTERVIEWER/
├── backend/
│   ├── config/          # MongoDB connection cache & Cloudinary config
│   ├── controllers/     # Auth, AI, session, and question handlers
│   ├── middlewares/     # JWT protection & Multer memory upload
│   ├── models/          # Mongoose schemas (User, Session, Question)
│   ├── routes/          # Express route definitions
│   ├── utils/           # Gemini rotation client & prompt templates
│   ├── .env.example     # Backend environment template
│   ├── server.js        # Express app entry point
│   └── vercel.json      # Vercel serverless routing config
├── frontend/
│   └── interview-prep-ai/
│       ├── public/      # Static assets (Ai.mp4, logo.svg)
│       ├── src/
│       │   ├── components/  # Cards, Inputs, Layouts, Loaders, Modal/Drawer
│       │   ├── context/     # UserContext auth state
│       │   ├── pages/       # LandingPage, Auth, Home, InterviewPrep, ContactUs
│       │   └── utils/       # apiPaths, axiosInstance, uploadImage, helpers
│       ├── .env.example # Frontend environment template
│       ├── index.html
│       ├── vercel.json  # SPA rewrite config
│       └── vite.config.js
├── LICENSE              # MIT License & upstream attribution
├── README.md
└── SETUP.md             # Detailed credential & local setup guide
```

---

## License & Attribution

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for full terms.

- **Original Project & Author:** [Soham Ghosh (`SohamGhoshCode/Ai-Interviewer`)](https://github.com/SohamGhoshCode/Ai-Interviewer)
- **Independent Maintainer:** [Aryan Singh (`aryansingh0059/ASAP-AI-INTERVIEWER`)](https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER)
