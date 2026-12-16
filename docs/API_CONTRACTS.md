# API Contracts and Data Schemas

## 1. Overview

This document describes the implemented REST API contracts for
ASAP AI Interviewer, including authentication, domain preparation,
resume management, personalized question generation, interactive
mock interviews, assessment reports, and analytics.

The application uses a unified Express 5 backend with REST APIs.

### Base URL

Local development and Docker:

```text
http://localhost:8000
```

Production:

```text
https://your-backend-domain
```

### API Conventions

- JSON is used for most request and response bodies.
- File uploads use `multipart/form-data`.
- Protected endpoints require a Bearer JWT.
- MongoDB document identifiers are represented as strings.
- Timestamps are generally serialized in ISO 8601 format.
- Long-running operations expose processing status endpoints.
- Existing Mode 1 response formats are preserved for compatibility.

Response examples in this document are illustrative.
Additional model fields and timestamps may be returned.

---

## 2. Authentication and Authorization

Protected requests must include:

```http
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

File upload requests should use multipart form data instead
of the JSON content type.

JWT tokens are issued after successful registration or login.

Current token expiration:

```text
7 days
```

### Authentication Mechanism

```mermaid
sequenceDiagram
    participant C as Client
    participant API as Express API
    participant Auth as Authentication Middleware
    participant DB as MongoDB

    C->>API: Register or Login
    API->>DB: Create or Verify User
    DB-->>API: User Record
    API-->>C: User Data and JWT

    C->>Auth: Request with Bearer JWT
    Auth->>Auth: Verify Token
    Auth->>DB: Retrieve Authenticated User
    Auth->>API: Continue Authorized Request
    API-->>C: Protected Response
```

Authentication failures normally return HTTP `401`.

Resource ownership checks additionally prevent authenticated
users from accessing or modifying another user's resources.

Depending on the endpoint, ownership failures return
HTTP `403`, `404`, or a legacy `401` response.

---

## 3. Health Endpoints

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Public | API status |
| GET | `/health` | Public | MongoDB and Redis health information |

### GET /health

Example successful response:

```json
{
  "status": "ok",
  "mongodb": "connected",
  "redis": {
    "status": "healthy"
  },
  "uptimeSeconds": 120
}
```

The Redis object may contain additional diagnostic fields.

A database connection failure can return HTTP `503`.

Redis degradation is reported through the Redis health information
and does not necessarily cause the HTTP endpoint to return `503`.

---

## 4. Authentication APIs

Base namespace:

```text
/api/auth
```

| Method | Endpoint | Access | Success Status |
|---|---|---|---|
| POST | `/api/auth/register` | Public | 201 |
| POST | `/api/auth/login` | Public | 200 |
| POST | `/api/auth/upload-image` | Public | 200 |
| GET | `/api/auth/profile` | Private | 200 |
| PATCH | `/api/auth/profile` | Private | 200 |
| PUT | `/api/auth/profile` | Private | 200 |

### 4.1 Register User

```http
POST /api/auth/register
```

Request:

```json
{
  "name": "Example Candidate",
  "email": "candidate@example.com",
  "password": "example-password",
  "profileImageUrl": ""
}
```

Required fields:

- `name`
- `email`
- `password`

Optional field:

- `profileImageUrl`

Success response:

```json
{
  "_id": "<user-id>",
  "name": "Example Candidate",
  "email": "candidate@example.com",
  "profileImageUrl": "",
  "token": "<jwt-token>"
}
```

Typical errors:

| HTTP Status | Description |
|---|---|
| 400 | Missing or invalid required fields |
| 400 | User already exists |
| 429 | Authentication rate limit exceeded |
| 500 | Server error |

Passwords are hashed using bcrypt before storage.

### 4.2 Login

```http
POST /api/auth/login
```

Request:

```json
{
  "email": "candidate@example.com",
  "password": "example-password"
}
```

Success response uses the same user and token fields returned
by registration.

Invalid credentials return HTTP `401`.

Malformed required fields return HTTP `400`.

### 4.3 Get Profile

```http
GET /api/auth/profile
Authorization: Bearer <JWT_TOKEN>
```

Returns the authenticated user document with the password
field excluded.

### 4.4 Update Profile

```http
PATCH /api/auth/profile
```

`PUT /api/auth/profile` is also supported.

Example request:

```json
{
  "name": "Updated Candidate",
  "profileImageUrl": "https://example.com/profile.png"
}
```

Supported fields:

| Field | Validation |
|---|---|
| name | 1–100 characters |
| profileImageUrl | Supported HTTP, HTTPS, or application upload URL; up to 2048 characters |

An empty image URL can be used to clear the profile image.

At least one supported field must be provided.

The endpoint returns the updated user document without
the password field.

### 4.5 Upload Profile Image

```http
POST /api/auth/upload-image
Content-Type: multipart/form-data
```

Multipart field:

```text
image
```

Supported formats:

- JPG / JPEG.
- PNG.
- WebP.
- GIF.

Maximum file size:

```text
5 MB
```

The endpoint validates image MIME type and file signature.

Example response:

```json
{
  "imageUrl": "https://res.cloudinary.com/example/image/upload/profile.png",
  "storage": "cloudinary"
}
```

On supported writable non-Vercel environments, Cloudinary
upload failures may use local storage fallback.

In that case:

```json
{
  "imageUrl": "http://localhost:8000/uploads/profiles/example.png",
  "storage": "local_fallback"
}
```

Invalid files and oversized profile images return HTTP `400`.

This public upload endpoint is rate-limited.

---

## 5. Mode 1 — Domain and Technology Stack Preparation

### 5.1 AI Generation Endpoints

| Method | Endpoint | Access | Success Status |
|---|---|---|---|
| POST | `/api/ai/generate-questions` | Private | 200 |
| POST | `/api/ai/generate-explanation` | Private | 200 |

### Generate Questions

```http
POST /api/ai/generate-questions
```

Request:

```json
{
  "role": "Backend Developer",
  "experience": "Fresher",
  "topicsToFocus": "Node.js, Express, MongoDB, Redis",
  "numberOfQuestions": 10,
  "difficulty": "Intermediate",
  "language": "English"
}
```

Validation:

| Field | Type | Requirement |
|---|---|---|
| role | string | Required; 1–150 characters |
| experience | string or number | Required; normalized to string |
| topicsToFocus | string | Required; 1–500 characters |
| numberOfQuestions | integer | Required; 1–30 |
| difficulty | string | Optional; maximum 50 characters |
| language | string | Optional; maximum 30 characters |
| fresh | boolean | Optional |
| bypassCache | boolean | Optional |

`fresh` and `bypassCache` support cache-control behavior
within the AI generation layer.

Success response:

```json
[
  {
    "question": "What is middleware in Express.js?",
    "answer": "Middleware is a function that participates in the request-response lifecycle."
  },
  {
    "question": "Why is Redis used for caching?",
    "answer": "Redis provides low-latency access to frequently requested data."
  }
]
```

The response is an array, not a wrapped `questions` object.

AI output is validated before being returned.

### Generate Concept Explanation

```http
POST /api/ai/generate-explanation
```

Request:

```json
{
  "question": "Explain the Node.js event loop.",
  "language": "English"
}
```

Validation:

- Question is required.
- Question length must not exceed 2000 characters.
- Language is optional.
- Optional `fresh` and `bypassCache` flags are supported.

Response:

```json
{
  "title": "Node.js Event Loop",
  "explanation": "The event loop coordinates asynchronous callbacks and non-blocking operations."
}
```

Typical AI generation errors:

| HTTP Status | Description |
|---|---|
| 400 | Invalid input |
| 401 | Invalid or missing authentication |
| 429 | Application or provider rate limit |
| 504 | AI request timeout |
| 500 | Other AI generation failure |

---

## 6. Preparation Session APIs

Base namespace:

```text
/api/sessions
```

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/sessions/create` | Create domain preparation session |
| GET | `/api/sessions/my-sessions` | List authenticated user's sessions |
| GET | `/api/sessions/stats` | Retrieve preparation statistics |
| GET | `/api/sessions/:id` | Retrieve session and questions |
| DELETE | `/api/sessions/:id` | Delete session and linked questions |

All endpoints require authentication.

### 6.1 Create Domain Preparation Session

```http
POST /api/sessions/create
```

Request:

```json
{
  "role": "Full Stack Developer",
  "experience": "Fresher",
  "topicsToFocus": "React, Node.js and MongoDB",
  "description": "Full stack interview preparation",
  "questions": [
    {
      "question": "What is a REST API?",
      "answer": "A REST API exposes resources through HTTP-based operations."
    }
  ]
}
```

Provide the role, experience, focus topics, and a non-empty
question array.

The controller creates the session and associated question
documents.

Success status:

```text
201 Created
```

Response shape:

```json
{
  "success": true,
  "session": {
    "_id": "<session-id>",
    "mode": "domain",
    "role": "Full Stack Developer",
    "questions": [
      "<question-id>"
    ]
  }
}
```

### 6.2 List Preparation Sessions

```http
GET /api/sessions/my-sessions
```

Optional query parameter:

```text
mode=domain
mode=resume
```

Examples:

```http
GET /api/sessions/my-sessions?mode=domain
GET /api/sessions/my-sessions?mode=resume
```

Returns a JSON array of user-owned sessions with populated
questions.

Sessions are sorted by creation time in descending order.

### 6.3 Retrieve Session Details

```http
GET /api/sessions/:id
```

Response:

```json
{
  "success": true,
  "session": {
    "_id": "<session-id>",
    "mode": "domain",
    "role": "Backend Developer",
    "questions": [
      {
        "_id": "<question-id>",
        "question": "Explain database indexing.",
        "answer": "Indexes improve query access efficiency.",
        "note": "",
        "isPinned": false
      }
    ]
  }
}
```

Pinned questions are displayed before unpinned questions,
with creation order used as the secondary sort.

### 6.4 Delete Session

```http
DELETE /api/sessions/:id
```

Success response:

```json
{
  "message": "Session deleted successfully"
}
```

Associated question documents are also deleted.

Only the session owner is authorized to delete it.

The existing controller returns HTTP `401` for unauthorized
session deletion.

### 6.5 Session Statistics

```http
GET /api/sessions/stats
```

Example response:

```json
{
  "success": true,
  "stats": {
    "totalSessions": 8,
    "totalQuestions": 80,
    "totalPinnedQuestions": 12,
    "rolesPracticed": [
      "Backend Developer",
      "Full Stack Developer"
    ]
  }
}
```

Statistics are calculated through MongoDB aggregation.

An account with no sessions receives zero counts and an empty
roles array.

---

## 7. Question Management APIs

| Method | Endpoint | Description | Success Status |
|---|---|---|---|
| POST | `/api/questions/add` | Append questions | 201 |
| POST | `/api/questions/:id/pin` | Toggle pin status | 200 |
| POST | `/api/questions/:id/note` | Update question note | 200 |

### 7.1 Append Questions

```http
POST /api/questions/add
```

Request:

```json
{
  "sessionId": "<session-id>",
  "questions": [
    {
      "question": "What is BullMQ?",
      "answer": "A Node.js job queue library backed by Redis."
    }
  ]
}
```

Returns the array of created question documents.

The user must own the target session.

### 7.2 Toggle Question Pin

```http
POST /api/questions/:id/pin
```

No request body is required.

Response shape:

```json
{
  "success": true,
  "question": {
    "_id": "<question-id>",
    "isPinned": true
  }
}
```

The operation toggles the existing pin state.

It is not idempotent; repeating the request changes the state again.

### 7.3 Update Question Note

```http
POST /api/questions/:id/note
```

Request:

```json
{
  "note": "Revise Redis persistence and eviction policies."
}
```

Returns the updated question document within a success wrapper.

An empty note clears the saved note.

Question ownership is verified through the parent session.

---

## 8. Resume Management APIs

Base namespace:

```text
/api/resumes
```

| Method | Endpoint | Description | Success Status |
|---|---|---|---|
| POST | `/api/resumes/upload` | Upload and queue resume | 202 |
| GET | `/api/resumes` | List resumes | 200 |
| GET | `/api/resumes/:id` | Retrieve resume | 200 |
| GET | `/api/resumes/:id/status` | Retrieve processing status | 200 |
| PATCH | `/api/resumes/:id` | Update structured analysis | 200 |
| POST | `/api/resumes/:id/retry` | Retry processing | 202 |
| DELETE | `/api/resumes/:id` | Delete resume | 200 |

All resume operations require authentication.

### 8.1 Upload Resume

```http
POST /api/resumes/upload
Content-Type: multipart/form-data
```

Multipart fields:

| Field | Type | Requirement |
|---|---|---|
| resume | PDF file | Required |
| targetRole | string | Optional |
| experienceLevel | string | Optional |

Default maximum file size:

```text
5 MB
```

Only supported PDF documents are accepted.

Example response:

```json
{
  "success": true,
  "deduplicated": false,
  "resumeId": "<resume-id>",
  "jobId": "<job-id>",
  "queueName": "resume-processing",
  "processingStatus": "queued",
  "processingStage": "queued",
  "processingProgress": 0,
  "attemptsMade": 0,
  "retryCount": 0,
  "processingError": {
    "code": null,
    "message": null
  }
}
```

The real response can additionally include a safe resume
document and processing timestamps.

The `202 Accepted` response indicates that processing was
accepted, not that analysis has completed.

### 8.2 Resume Processing Status

```http
GET /api/resumes/:id/status
```

Supported status values:

```text
queued
processing
completed
failed
```

Example processing response:

```json
{
  "success": true,
  "resumeId": "<resume-id>",
  "processingStatus": "processing",
  "processingStage": "<current-stage>",
  "processingProgress": 50,
  "processingError": {
    "code": null,
    "message": null
  }
}
```

When processing completes, the response includes the
available safe resume data.

Clients should poll this endpoint until the processing
operation completes or fails.

### 8.3 Retrieve Resumes

```http
GET /api/resumes
```

Response shape:

```json
{
  "success": true,
  "resumes": []
}
```

Retrieve an individual resume:

```http
GET /api/resumes/:id
```

Response shape:

```json
{
  "success": true,
  "resume": {
    "_id": "<resume-id>",
    "processingStatus": "completed",
    "structuredAnalysis": {
      "candidateSummary": "Full stack development candidate.",
      "experienceLevel": "Fresher",
      "technicalSkills": [
        "React",
        "Node.js"
      ],
      "suggestedFocusTopics": [
        "REST APIs",
        "Database design"
      ]
    }
  }
}
```

Raw extracted text, staged PDF buffers, and private asset
identifiers are excluded from safe resume responses.

### 8.4 Update Structured Resume Analysis

```http
PATCH /api/resumes/:id
```

Example:

```json
{
  "technicalSkills": [
    "JavaScript",
    "React",
    "Node.js",
    "Docker"
  ],
  "experienceLevel": "Fresher"
}
```

Supported fields:

- candidateSummary
- experienceLevel
- estimatedExperienceYears
- technicalSkills
- programmingLanguages
- frameworksAndLibraries
- databases
- projects
- workExperience
- internships
- education
- certifications
- achievements
- suggestedFocusTopics

At least one supported field must be supplied.

Structured nested fields are validated using the resume
analysis schemas.

Success response:

```json
{
  "success": true,
  "resume": {
    "_id": "<resume-id>",
    "processingStatus": "completed"
  }
}
```

The response includes the full updated safe resume document.

### 8.5 Retry Resume Processing

```http
POST /api/resumes/:id/retry
```

No additional request body is required.

The original PDF source must still be available for failed
operations that need to be retried.

Already completed or active processing requests can return
a deduplicated response.

If the original PDF is unavailable, the user may need to
upload the resume again.

### 8.6 Delete Resume

```http
DELETE /api/resumes/:id
```

Success response:

```json
{
  "success": true,
  "message": "Resume deleted successfully."
}
```

The application manages owned resume records and associated
resume storage or vector data through the resume service.

### Resume Error Examples

| Status | Description |
|---|---|
| 400 | Invalid identifier or malformed upload |
| 401 | Authentication required |
| 403 | Resource ownership failure |
| 404 | Resume not found |
| 413 | Resume file exceeds configured size limit |
| 415 | Unsupported media type |
| 422 | Document cannot be processed or retried |
| 429 | Rate limit exceeded |
| 502 | Invalid AI-generated resume structure |
| 503 | Required processing infrastructure unavailable |
| 504 | Processing or AI timeout |

Actual error codes are determined by the resume validator
and processing service.

---

## 9. Mode 2 — Resume-Based Preparation APIs

Base namespace:

```text
/api/resume-sessions
```

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/resume-sessions` | Create personalized session |
| GET | `/api/resume-sessions/:id/status` | Retrieve generation status |
| POST | `/api/resume-sessions/:id/retry` | Retry failed generation |
| POST | `/api/resume-sessions/:id/regenerate` | Append or replace questions |

### 9.1 Create Resume-Based Session

```http
POST /api/resume-sessions
```

Request:

```json
{
  "resumeId": "<completed-resume-id>",
  "targetRole": "Backend Developer",
  "experienceLevel": "Fresher",
  "difficulty": "Intermediate",
  "interviewType": "Technical",
  "preferredDurationMinutes": 20,
  "questionCount": 10,
  "focusAreas": "Express, MongoDB, Redis",
  "language": "English",
  "jobDescription": "Develop scalable REST APIs.",
  "idempotencyKey": "resume-session-example-001"
}
```

Required configuration:

| Field | Validation |
|---|---|
| resumeId | Valid MongoDB ObjectId of analyzed, owned resume |
| targetRole | 1–150 characters |
| experienceLevel | String or number; normalized to string |
| difficulty | Beginner, Intermediate, or Advanced |
| interviewType | Technical, HR, Behavioral, Project-Based, or Mixed |
| preferredDurationMinutes | 10, 20, 30, 45, or 60 |
| questionCount | 5, 10, 15, 20, or 25 |

Optional configuration:

| Field | Validation |
|---|---|
| focusAreas | Maximum 500 characters |
| language | Maximum 30 characters; defaults to English |
| jobDescription | Maximum 6000 characters |
| idempotencyKey | Maximum 128 characters |

The selected resume must have completed analysis before
personalized generation starts.

### Synchronous and Asynchronous Responses

| Scenario | HTTP Status |
|---|---|
| New asynchronous queue operation | 202 |
| New synchronous session completed | 201 |
| Existing completed idempotent request | 200 |
| Deduplicated request not yet completed | 202 |

Example asynchronous response:

```json
{
  "deduplicated": false,
  "sessionId": "<session-id>",
  "mode": "resume",
  "jobId": "<job-id>",
  "generationStatus": "queued",
  "generationStage": "queued",
  "generationProgress": 0,
  "attemptsMade": 0,
  "generationError": {
    "code": null,
    "message": null
  },
  "retrievalMode": "none",
  "retrievalChunkCount": 0
}
```

### 9.2 Generation Status

```http
GET /api/resume-sessions/:id/status
```

Status values:

```text
queued
processing
completed
failed
```

Available retrieval mode values:

```text
none
direct
retrieval
```

A completed response includes the session and generated questions.

Clients should use `generationStatus`, not merely the HTTP
status code, to determine whether questions are available.

### Personalized Question Structure

Resume-generated questions support the following information:

```json
{
  "question": "How did you implement authentication in your project?",
  "category": "Project-Based",
  "difficulty": "Intermediate",
  "resumeSection": "Projects",
  "evidence": "Resume project description",
  "isResumeGrounded": true,
  "answer": "Suggested technical answer.",
  "explanation": "Related concept explanation.",
  "followUpQuestions": [
    "How did you protect authentication tokens?"
  ]
}
```

Fields such as evidence and grounded status describe the context
used by the AI and should not be interpreted as independent
verification of candidate claims.

### 9.3 Retry Question Generation

```http
POST /api/resume-sessions/:id/retry
```

Returns:

- `202` when queued or still processing.
- `200` when already completed or completed synchronously.

Only resume-based sessions support this operation.

### 9.4 Regenerate Questions

```http
POST /api/resume-sessions/:id/regenerate
```

Request:

```json
{
  "mode": "append",
  "questionCount": 5,
  "focusAreas": "Caching and distributed job processing"
}
```

Supported modes:

| Mode | Behavior |
|---|---|
| append | Add generated questions to the existing session |
| replace | Replace the session's question set |

Default mode is `append`.

Question count is optional and must match the supported
resume question counts when provided.

The endpoint returns HTTP `202` for queued processing or
HTTP `200` for synchronous completion.

If generation is already running, the endpoint returns
HTTP `409` with a generation-in-progress error.

---

## 10. Mode 3 — Interactive Mock Interview APIs

Base namespace:

```text
/api/interviews
```

| Method | Endpoint | Description | Success Status |
|---|---|---|---|
| POST | `/api/interviews` | Start interview | 201 or 200 |
| GET | `/api/interviews` | List interviews | 200 |
| GET | `/api/interviews/:id` | Retrieve state | 200 |
| POST | `/api/interviews/:id/answer` | Submit answer | 200 |
| POST | `/api/interviews/:id/skip` | Skip question | 200 |
| POST | `/api/interviews/:id/end` | End interview | 200 |

### 10.1 Create Interactive Interview

```http
POST /api/interviews
```

Request:

```json
{
  "resumeId": null,
  "targetRole": "Backend Developer",
  "difficulty": "Intermediate",
  "interviewType": "Technical",
  "durationMinutes": 20,
  "focusAreas": [
    "Node.js",
    "MongoDB",
    "Redis"
  ],
  "language": "English",
  "interactionMode": "voice",
  "maxQuestions": 6,
  "idempotencyKey": "mock-interview-example-001"
}
```

Validation:

| Field | Requirement |
|---|---|
| targetRole | Required; 1–150 characters |
| difficulty | Beginner, Intermediate, or Advanced |
| interviewType | Technical, HR, Behavioral, Project-Based, or Mixed |
| durationMinutes | 10, 15, 20, 30, 45, or 60 |
| resumeId | Optional owned analyzed resume; may be null |
| focusAreas | Optional array or comma-separated string |
| language | Optional; defaults to English |
| interactionMode | text or voice; defaults to text |
| maxQuestions | Optional integer; 2–20 |
| idempotencyKey | Optional string; maximum 128 characters |

When a resume is selected, the service verifies ownership
and completed analysis.

When `maxQuestions` is omitted, the service derives a question
limit from the selected duration.

Example abbreviated response:

```json
{
  "deduplicated": false,
  "interview": {
    "_id": "<interview-id>",
    "targetRole": "Backend Developer",
    "difficulty": "Intermediate",
    "interviewType": "Technical",
    "interactionMode": "voice",
    "durationMinutes": 20,
    "maxQuestions": 6,
    "status": "in_progress",
    "currentQuestion": {
      "questionId": "<question-id>",
      "index": 1,
      "text": "Explain the Node.js event loop.",
      "topic": "Node.js",
      "category": "Technical",
      "isFollowUp": false
    },
    "turns": [],
    "finalSummary": null,
    "serverTime": "<iso-timestamp>"
  }
}
```

An idempotent replay of interview creation can return
HTTP `200` instead of `201`.

### 10.2 Retrieve Interview State

```http
GET /api/interviews/:id
```

Response shape:

```json
{
  "interview": {
    "_id": "<interview-id>",
    "status": "in_progress",
    "currentQuestion": {},
    "turns": [],
    "serverTime": "<iso-timestamp>"
  }
}
```

The current interview DTO contains server-authoritative
timing and state information.

During an active interview:

- Turn evaluation fields are withheld.
- Final summary is null.
- Internal concurrency and idempotency tracking fields
  are excluded from the public DTO.

### 10.3 Submit Candidate Answer

```http
POST /api/interviews/:id/answer
```

Request:

```json
{
  "answerText": "The event loop coordinates asynchronous callbacks.",
  "idempotencyKey": "answer-example-001"
}
```

Validation:

- Answer text is required.
- Maximum answer length is 8000 characters.
- Idempotency key is optional and limited to 128 characters.

Voice answers are transcribed in the browser and submitted
as text using the same endpoint.

The response contains the updated interview state.

The next question may be:

- An adaptive follow-up.
- A question about another topic.
- No further question if the interview has ended.

Example response shape:

```json
{
  "deduplicated": false,
  "interview": {
    "_id": "<interview-id>",
    "status": "in_progress",
    "currentQuestion": {
      "text": "How are microtasks scheduled?",
      "isFollowUp": true
    }
  }
}
```

### 10.4 Skip Question

```http
POST /api/interviews/:id/skip
```

Example request:

```json
{
  "idempotencyKey": "skip-example-001"
}
```

The service records the skipped question and progresses
the interview.

Skipped questions contribute zero to the overall assessment
score according to the configured rubric rules.

### 10.5 End Interview

```http
POST /api/interviews/:id/end
```

Optional request:

```json
{
  "idempotencyKey": "end-example-001"
}
```

Response shape:

```json
{
  "alreadyEnded": false,
  "interview": {
    "_id": "<interview-id>",
    "status": "ended_early"
  }
}
```

When available, the response may also include report processing
status.

Ending an already finalized interview returns the existing
finalized state rather than restarting finalization.

### Interview Lifecycle

```mermaid
stateDiagram-v2
    [*] --> in_progress
    in_progress --> completed
    in_progress --> expired
    in_progress --> ended_early
    in_progress --> failed

    completed --> [*]
    expired --> [*]
    ended_early --> [*]
    failed --> [*]
```

The lifecycle diagram represents the supported interview status
values. Exact transitions depend on the application workflow.

Late or duplicate submissions are handled through server-side
deadline checks, idempotency tracking, and concurrency protection.

---

## 11. Idempotency Contracts

The application supports idempotency on selected
resume-session and interview operations.

Supported locations:

```http
Idempotency-Key: <unique-operation-key>
```

Or:

```json
{
  "idempotencyKey": "<unique-operation-key>"
}
```

The non-empty body value takes precedence when both are supplied.

Applicable endpoints include:

- Create resume preparation session.
- Create interactive interview.
- Submit interview answer.
- Skip interview question.
- End interview.

### Client Guidelines

- Generate a unique key for each intended operation.
- Preserve the key when retrying the same request.
- Do not reuse a key for an unrelated operation.
- Handle deduplicated responses without creating duplicate UI records.

Example:

```http
POST /api/interviews
Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000
```

The session and interactive interview models use partial unique
index definitions for their respective creation idempotency keys.

Existing databases with legacy sparse indexes require the
approved migration procedure before production rollout.

---

## 12. Assessment Report APIs

Base namespace:

```text
/api/reports
```

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/reports/:interviewId` | Retrieve full assessment report |
| GET | `/api/reports/:interviewId/status` | Retrieve report processing status |
| POST | `/api/reports/:interviewId/retry` | Retry report generation |
| GET | `/api/reports/analytics` | Retrieve dashboard analytics |

All report operations require authentication.

Reports are associated with completed or otherwise finalized
interactive interviews.

The report endpoints use the interview ID, not the report
document ID, in their URL parameters.

### 12.1 Report Processing Status

```http
GET /api/reports/:interviewId/status
```

Example:

```json
{
  "reportId": "<report-id>",
  "interviewId": "<interview-id>",
  "rubricId": "technical",
  "rubricVersion": "tech-v1",
  "status": "processing",
  "processingStage": "<current-stage>",
  "processingProgress": 50,
  "jobId": "<job-id>",
  "attemptsMade": 0,
  "processingError": {
    "code": null,
    "message": null
  }
}
```

Supported report statuses:

```text
queued
processing
completed
failed
```

The status endpoint excludes the full report body.

A successful HTTP response does not automatically mean that
report generation has finished.

### 12.2 Retrieve Completed Report

```http
GET /api/reports/:interviewId
```

Example abbreviated response:

```json
{
  "reportId": "<report-id>",
  "interviewId": "<interview-id>",
  "rubricId": "technical",
  "rubricVersion": "tech-v1",
  "status": "completed",
  "processingProgress": 100,
  "report": {
    "overallScore": 78,
    "answeredAverageScore": 78,
    "answeredCount": 5,
    "skippedCount": 0,
    "totalQuestions": 5,
    "completionStatus": "completed",
    "technicalStrengths": [
      "Understands asynchronous programming"
    ],
    "areasForImprovement": [
      "Improve database indexing knowledge"
    ],
    "missingConcepts": [
      "Compound indexes"
    ],
    "executiveSummary": "Good foundational backend knowledge."
  }
}
```

The detailed report supports:

- overallScore
- answeredAverageScore
- criterionScores
- questionReviews
- technicalStrengths
- areasForImprovement
- missingConcepts
- learningRecommendations
- topicCoverage
- interviewDurationSeconds
- completionStatus
- answeredCount
- skippedCount
- totalQuestions
- executiveSummary
- educationalDisclaimer

If the report is not completed, the report body may be null.

### Criterion Score Example

```json
{
  "key": "technicalAccuracy",
  "label": "Technical Accuracy",
  "weight": 0.35,
  "score": 80,
  "weightedContribution": 28,
  "summary": "Demonstrates sound technical knowledge."
}
```

Scores are calculated deterministically from AI-provided
criterion evaluations.

The AI does not independently determine the final
weighted assessment totals.

### 12.3 Retry Report Generation

```http
POST /api/reports/:interviewId/retry
```

Success statuses:

| HTTP Status | Meaning |
|---|---|
| 202 | Report queued or processing |
| 200 | Report available or operation completed synchronously |

Only one assessment report document is maintained per
interactive interview.

The retry operation uses job deduplication and existing
report state to prevent unnecessary duplicate reports.

---

## 13. Performance Analytics API

```http
GET /api/reports/analytics
```

Returns the authenticated user's preparation and assessment
statistics.

Example response structure:

```json
{
  "domainPrep": {
    "totalSessions": 5,
    "totalQuestions": 50,
    "pinnedQuestions": 8
  },
  "resumePrep": {
    "totalSessions": 3,
    "totalQuestions": 30,
    "pinnedQuestions": 4,
    "analyzedResumes": 2
  },
  "interactiveInterviews": {
    "total": 4,
    "completed": 2,
    "expired": 0,
    "endedEarly": 1,
    "inProgress": 1,
    "averageDurationSeconds": 760
  },
  "assessments": {
    "completedReports": 3,
    "processingReports": 0,
    "failedReports": 0,
    "rubricGroups": [],
    "scoreTrend": [],
    "topicPerformance": []
  },
  "interviewHistory": []
}
```

### Assessment Rubric Group

```json
{
  "rubricId": "technical",
  "rubricVersion": "tech-v1",
  "interviewType": "Technical",
  "count": 3,
  "averageScore": 75,
  "firstScore": 65,
  "latestScore": 85,
  "deltaFromFirst": 20
}
```

### Analytics Principles

- Domain sessions and resume sessions are summarized separately.
- Interactive interviews retain their individual lifecycle status.
- Formal assessment trends use completed report records.
- Rubric groups are calculated by rubric version.
- Genuine zero scores are preserved.
- Missing or failed formal assessments are not treated as
  completed assessment scores.
- Interview history can display an available interview final
  summary when a formal completed report is not available.
- Topic performance aggregates available topic review data.

Assessment scores are educational practice feedback,
not validated predictions of employment outcomes.

---

## 14. Asynchronous Processing Contracts

Resume analysis, optional resume question generation,
and assessment report generation use BullMQ.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant DB as MongoDB
    participant Q as BullMQ
    participant W as Worker

    C->>A: Submit processing request
    A->>DB: Create processing record
    A->>Q: Enqueue job
    A-->>C: Accepted and Resource Identifier

    Q->>W: Deliver Job
    W->>DB: Mark Processing
    W->>W: Execute Operation
    W->>DB: Save Result

    loop Until terminal state
        C->>A: GET Status Endpoint
        A->>DB: Retrieve Status
        A-->>C: Current Progress and Status
    end
```

The client should distinguish HTTP acceptance from
application processing completion.

### Status Field Mapping

| Operation | Status Field | Progress Field |
|---|---|---|
| Resume processing | processingStatus | processingProgress |
| Question generation | generationStatus | generationProgress |
| Assessment report | status | processingProgress |

Common queue lifecycle:

```text
queued → processing → completed

queued / processing → failed
```

Client behavior:

1. Store the returned resource identifier.
2. Display the generation or processing state.
3. Poll the appropriate status endpoint with a bounded interval.
4. Stop polling when processing completes or fails.
5. Retrieve or render the completed result.
6. Offer retry functionality for eligible failures.

The frontend should not send repeated creation requests simply
because a background job has not yet completed.

---

## 15. HTTP Error Handling

The application retains legacy response structures while newer
services expose additional machine-readable error codes.

### Common Error Response

```json
{
  "message": "Description of the error"
}
```

### Structured Error Response

```json
{
  "message": "AI interviewer response timed out. Please retry.",
  "code": "TIMEOUT"
}
```

### Legacy Failure Response

```json
{
  "success": false,
  "message": "Session not found"
}
```

### Status Code Reference

| HTTP Status | Meaning |
|---|---|
| 200 | Successful operation |
| 201 | Resource created |
| 202 | Operation accepted for processing |
| 400 | Invalid request or identifier |
| 401 | Authentication or legacy authorization failure |
| 403 | Forbidden resource access |
| 404 | Resource not found |
| 409 | Resource state or concurrent operation conflict |
| 413 | Payload or resume exceeds permitted size |
| 415 | Unsupported media type |
| 422 | Processing requirements cannot be satisfied |
| 429 | Application or provider rate limit |
| 500 | Internal server error |
| 502 | Invalid upstream AI response where explicitly mapped |
| 503 | Unavailable dependency or processing infrastructure |
| 504 | AI or operation timeout where explicitly mapped |

Representative machine-readable error codes:

```text
INVALID_ID
VALIDATION_ERROR
UNSUPPORTED_MEDIA_TYPE
FILE_TOO_LARGE
UPLOAD_ERROR
MISSING_PDF_SOURCE
GENERATION_IN_PROGRESS
INTERVIEW_EXPIRED
INTERVIEW_ALREADY_ENDED
RATE_LIMIT
TIMEOUT
AI_RATE_LIMIT
AI_TIMEOUT
INVALID_AI_RESPONSE
REPORT_SERVER_ERROR
```

Not every endpoint uses every status code.

Some legacy controllers map unexpected validation or database
errors to HTTP `500`. Consumers should not assume a completely
uniform error envelope across all API namespaces.

---

## 16. Data Model Reference

| Model | Main Fields | Responsibility |
|---|---|---|
| User | name, email, password, profileImageUrl | Account management |
| Session | user, mode, resume, role, experience, questions, generationStatus | Preparation sessions |
| Question | session, question, answer, note, isPinned | Saved questions |
| Resume | user, fileMetadata, structuredAnalysis, processingStatus | Resume intelligence |
| ResumeChunk | user, resume, text, embedding | Optional semantic retrieval |
| MockInterview | user, resume, threadId, status, currentQuestion, turns | Interactive interviews |
| AssessmentReport | user, interview, rubricVersion, status, report | Assessment and analytics |

### Data Relationships

```mermaid
erDiagram
    USER ||--o{ SESSION : owns
    SESSION ||--o{ QUESTION : contains
    USER ||--o{ RESUME : uploads
    RESUME ||--o{ RESUME_CHUNK : contains
    RESUME o|--o{ SESSION : informs
    USER ||--o{ MOCK_INTERVIEW : starts
    RESUME o|--o{ MOCK_INTERVIEW : informs
    MOCK_INTERVIEW ||--o| ASSESSMENT_REPORT : produces
```

The diagram represents conceptual document relationships
within MongoDB.

For complete persisted schemas, refer to:

```text
backend/models/
```

---

## 17. API Verification Examples

### Check Backend Health

```bash
curl http://localhost:8000/health
```

On Windows PowerShell:

```powershell
Invoke-RestMethod -Uri "http://localhost:8000/health"
```

### Authenticate Using PowerShell

Use a dedicated development test account.

```powershell
$body = @{
    email = "candidate@example.com"
    password = "example-password"
} | ConvertTo-Json

$response = Invoke-RestMethod `
    -Method Post `
    -Uri "http://localhost:8000/api/auth/login" `
    -ContentType "application/json" `
    -Body $body

$token = $response.token
```

### Retrieve Session Statistics

```powershell
Invoke-RestMethod `
    -Method Get `
    -Uri "http://localhost:8000/api/sessions/stats" `
    -Headers @{ Authorization = "Bearer $token" }
```

### Retrieve Performance Analytics

```powershell
Invoke-RestMethod `
    -Method Get `
    -Uri "http://localhost:8000/api/reports/analytics" `
    -Headers @{ Authorization = "Bearer $token" }
```

Do not use example passwords or hardcoded authentication
tokens in production.

---

## 18. Contract Compatibility and Maintenance

The implementation maintains existing Mode 1 responses while
introducing additional namespaces for the newer interview modes.

API contract changes should be coordinated across:

```text
backend/routes/
backend/controllers/
backend/validators/
backend/models/
backend/services/

frontend/interview-prep-ai/src/
```

Public client response contracts must not be changed without
updating the relevant frontend consumers and regression tests.

### Related Automated Tests

```bash
npm run test:unit
npm run test:integration
npm run test:regression
npm run test:e2e
```

Strict integration verification should run against isolated
MongoDB and Redis infrastructure.

The actual routes, controllers, validators, models, and
response serializers remain the authoritative source for
runtime behavior.

---

## 19. Related Documentation

- [Project Overview](../README.md)
- [Architecture](../ARCHITECTURE.md)
- [Setup Guide](../SETUP.md)
- [Assessment Rubrics](ASSESSMENT_RUBRICS.md)
- [Atlas Vector Search](ATLAS_VECTOR_SEARCH.md)
- [Testing Guide](TESTING.md)
- [Test Report](TEST_REPORT.md)

---

**Project:** ASAP AI Interviewer

**Maintainer:** Aryan Kumar

**API Style:** REST with synchronous and asynchronous processing contracts.

**Documentation Scope:** Implemented application endpoints;
public production deployment is pending.