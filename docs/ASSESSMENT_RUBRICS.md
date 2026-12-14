# ASAP AI Interviewer — Assessment Rubrics & Scoring Architecture (Phase 7)

This document defines the versioned evaluation rubrics, deterministic scoring formulas, BullMQ `interview-report` pipeline, and rubric-version-safe analytics aggregations implemented in Phase 7.

---

## 1. Versioned Evaluation Rubrics (`backend/services/assessment/rubricRegistry.js`)

Weights in every rubric sum strictly to **1.00 (100%)**. Scoring rubrics vary appropriately by interview type and carry immutable `rubricVersion` tags so scores across different rubric versions are never conflated on trend charts.

### Technical (`rubricId: "technical"`, `rubricVersion: "tech-v1"`)
| Criterion Key | Label | Weight |
|---|---|---|
| `technicalAccuracy` | Technical Accuracy | 35% |
| `conceptualUnderstanding` | Conceptual Understanding | 25% |
| `answerRelevance` | Answer Relevance | 15% |
| `problemSolvingAbility` | Problem-Solving Ability | 15% |
| `communicationClarity` | Communication Clarity | 10% |

### Project-Based (`rubricId: "project-based"`, `rubricVersion: "project-v1"`)
| Criterion Key | Label | Weight |
|---|---|---|
| `technicalAccuracy` | Technical Accuracy | 30% |
| `problemSolvingAbility` | Problem-Solving & Trade-Offs | 25% |
| `conceptualUnderstanding` | System & Conceptual Depth | 20% |
| `answerRelevance` | Ownership & Relevance | 15% |
| `communicationClarity` | Communication Clarity | 10% |

### Mixed (`rubricId: "mixed"`, `rubricVersion: "mixed-v1"`)
| Criterion Key | Label | Weight |
|---|---|---|
| `technicalAccuracy` | Technical Accuracy | 30% |
| `conceptualUnderstanding` | Conceptual Understanding | 20% |
| `answerRelevance` | Answer Relevance | 20% |
| `problemSolvingAbility` | Problem-Solving Ability | 15% |
| `communicationClarity` | Communication Clarity | 15% |

### Behavioral (`rubricId: "behavioral"`, `rubricVersion: "behavioral-v1"`)
| Criterion Key | Label | Weight |
|---|---|---|
| `actionOwnership` | Individual Action & Ownership | 30% |
| `situationTaskClarity` | Situation & Context Framing | 20% |
| `problemSolvingDecisionMaking` | Decision Rationale & Trade-Offs | 20% |
| `impactOutcomeReflection` | Impact & Reflection | 15% |
| `communicationClarity` | Communication Clarity | 15% |

### HR (`rubricId: "hr"`, `rubricVersion: "hr-v1"`)
| Criterion Key | Label | Weight |
|---|---|---|
| `answerRelevance` | Directness & Relevance | 25% |
| `motivationRoleFit` | Role Motivation & Growth Mindset | 25% |
| `selfAwarenessReflection` | Self-Awareness & Ownership | 25% |
| `collaborationValues` | Collaboration & Constructiveness | 15% |
| `communicationClarity` | Communication Clarity | 10% |

---

## 2. Deterministic Scoring Engine (`backend/services/assessment/assessmentEngineService.js`)

The LLM never calculates final turn scores, weighted sums, criterion averages, or session totals.

1. **LLM Boundary (`assessmentReportAIOutputSchema`):**
   - For each answered turn, the model outputs raw integer/numeric scores (`0..100`) keyed strictly to the active rubric's criterion keys, plus observable evidence-based feedback, missing concepts, and suggested improved answers.
   - Prompts wrap candidate text inside `<untrusted_candidate_answer>` delimiters and prohibit inferring unstated facts or judging demographic/personal characteristics (appearance, accent, speech fluency variance, age, gender, ethnicity).
2. **Backend Weighted Turn Formula (`computeWeightedTurnScore`):**
   - Each raw criterion score is clamped to integer `[0, 100]`.
   - `weightedContribution = round2(score * weight)`
   - `turnScore = round(sum(score_i * weight_i))` clamped to `[0, 100]`.
3. **Skipped & Insufficient Answers:**
   - **Skipped questions:** Assigned `0` across all criteria (`turnScore = 0`, `skipped = true`, `insufficientEvidence = true`, feedback `"Question skipped by candidate."`).
   - **Zero answered turns (e.g., immediate early exit or instant expiry):** Handled deterministically in JavaScript **without invoking the LLM**, setting `overallScore = 0`, `answeredAverageScore = 0`, zeroed criterion bars, and no fabricated observations.
   - **Insufficent non-skipped answers:** Flagged transparently (`insufficientEvidence: true`) with low scores and concrete missing concepts rather than hallucinated praise.
4. **Session Aggregation Rules (`aggregateReportMetrics`):**
   - `answeredAverageScore`: Arithmetic mean of `turnScore` across answered turns (`0` if `answeredCount === 0`).
   - `overallScore`: Penalized arithmetic mean across **all** `totalQuestions` (answered + skipped, where each skipped question contributes `0`). Ending early or skipping questions transparently lowers `overallScore` relative to `answeredAverageScore`.
   - `criterionScores[k]`: Mean of criterion `k` across answered turns (0 if `answeredCount === 0`), preserving `weightedContribution = round2(avg * weight)`.
   - `topicCoverage`: Per-topic counts (`questionsAsked`, `answeredCount`, `skippedCount`) and average score over answered turns in that topic.
   - **Educational Practice Disclaimer:** Every stored report includes `AssessmentReport.EDUCATIONAL_PRACTICE_DISCLAIMER` stating that scores reflect automated AI practice feedback against this rubric and do not constitute a validated hiring decision or employment prediction.

---

## 3. BullMQ `interview-report` Pipeline

- **Queue:** `interview-report` (`QUEUE_REPORTS_NAME`, default enabled `QUEUE_REPORTS_ENABLED=true`).
- **Job Payload:** Minimal identifiers only — `{ reportId, interviewId, userId }` (never full transcripts or secrets).
- **Idempotency:** One `AssessmentReport` document per interview (`interview` unique index) with deterministic BullMQ job IDs (`report-<interviewId>`). Stale `queued`/`processing` jobs whose BullMQ job is missing or past `RESUME_STALE_JOB_GRACE_MS` reconcile cleanly.
- **Sync Fallback:** When queue Redis is offline or `QUEUE_REPORTS_ENABLED=false`, `reportProcessingService.createAndEnqueueReport` executes synchronously inside bounded timeouts so interactive reports never fail solely due to Redis unavailability.

---

## 4. Rubric-Version-Safe Dashboard Analytics (`GET /api/reports/analytics`)

- Preserves `GET /api/sessions/stats` (`totalSessions`, `totalQuestions`, `totalPinnedQuestions`, `rolesPracticed`) completely unchanged for backward compatibility.
- Separates platform metrics into:
  - `domainPrep` (`Session.mode === "domain"` or unset)
  - `resumePrep` (`Session.mode === "resume"` + analyzed `Resume` count)
  - `interactiveInterviews` (`MockInterview` status breakdown & mean duration)
  - `assessments` (`rubricGroups`, chronological `scoreTrend`, and `topicPerformance`)
- **No Cross-Rubric Conflation:** `rubricGroups` groups `AssessmentReport` records strictly by `rubricVersion` (`tech-v1`, `behavioral-v1`, etc.), computing `firstScore`, `latestScore`, `averageScore`, and `deltaFromFirst` per version.
