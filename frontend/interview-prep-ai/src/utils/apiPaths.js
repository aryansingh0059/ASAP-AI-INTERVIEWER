export const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export const API_PATHS = {
    AUTH: {
        REGISTER: "/api/auth/register", // Signup
        LOGIN: "/api/auth/login", // Authenticate user & return JWT token
        GET_PROFILE: "/api/auth/profile", // Get logged-in user details
        UPDATE_PROFILE: "/api/auth/profile", // Update logged-in user profile details/avatar
    },

    IMAGE: {
        UPLOAD_IMAGE: "/api/auth/upload-image", // Upload profile picture
    },

    AI: {
        GENERATE_QUESTIONS: "/api/ai/generate-questions", // Generate interview questions and answers using Gemini
        GENERATE_EXPLANATION: "/api/ai/generate-explanation", // Generate concept explanation using Gemini
    },

    SESSION: {
        CREATE: "/api/sessions/create", // Create a new interview session with questions
        GET_ALL: "/api/sessions/my-sessions", // Get all user sessions
        GET_ONE: (id) => `/api/sessions/${id}`, // Get session details with questions
        DELETE: (id) => `/api/sessions/${id}`, // Delete a session
        GET_STATS: "/api/sessions/stats", // Get aggregated stats for the logged-in user
    },

    QUESTION: {
        ADD_TO_SESSION: "/api/questions/add", // Add more questions to a session
        PIN: (id) => `/api/questions/${id}/pin`, // Pin or Unpin a question
        UPDATE_NOTE: (id) => `/api/questions/${id}/note`, // Update/Add a note to a question
    },

    RESUME: {
        UPLOAD: "/api/resumes/upload", // Enqueue PDF resume for async BullMQ analysis (202)
        GET_ALL: "/api/resumes", // Get all user resumes
        GET_ONE: (id) => `/api/resumes/${id}`, // Get single resume analysis
        GET_STATUS: (id) => `/api/resumes/${id}/status`, // Poll background processing status
        RETRY: (id) => `/api/resumes/${id}/retry`, // Retry failed resume job
        UPDATE: (id) => `/api/resumes/${id}`, // Correct extracted resume details
        DELETE: (id) => `/api/resumes/${id}`, // Delete resume
    },

    RESUME_SESSION: {
        CREATE: "/api/resume-sessions", // Create & generate Mode 2 resume interview session
        GET_STATUS: (id) => `/api/resume-sessions/${id}/status`, // Poll session generation progress
        RETRY: (id) => `/api/resume-sessions/${id}/retry`, // Retry failed generation
        REGENERATE: (id) => `/api/resume-sessions/${id}/regenerate`, // Append or replace unpinned questions
    },

    MOCK_INTERVIEW: {
        CREATE: "/api/interviews", // Start stateful LangGraph interactive mock interview
        GET_ALL: "/api/interviews", // List user's mock interviews
        GET_ONE: (id) => `/api/interviews/${id}`, // Retrieve interview state & recover session
        SUBMIT_ANSWER: (id) => `/api/interviews/${id}/answer`, // Submit answer to current question
        SKIP: (id) => `/api/interviews/${id}/skip`, // Skip current question
        END: (id) => `/api/interviews/${id}/end`, // End & finalize interview early
    },

    REPORT: {
        ANALYTICS: "/api/reports/analytics", // Segmented dashboard analytics & rubric-grouped score trends
        GET_BY_INTERVIEW: (interviewId) => `/api/reports/${interviewId}`, // Get or enqueue assessment report
        GET_STATUS: (interviewId) => `/api/reports/${interviewId}/status`, // Lightweight report processing status poll
        RETRY: (interviewId) => `/api/reports/${interviewId}/retry`, // Retry failed assessment report generation
    },
};
