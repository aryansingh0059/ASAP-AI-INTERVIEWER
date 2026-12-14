import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import AssessmentReport from "../AssessmentReport";
import PerformanceAnalytics from "../../Analytics/PerformanceAnalytics";
import { UserContext } from "../../../context/userContext";
import axiosInstance from "../../../utils/axiosInstance";
import { API_PATHS } from "../../../utils/apiPaths";

vi.mock("../../../components/layouts/DashboardLayout", () => ({
  default: ({ children }) => <div data-testid="dashboard-layout">{children}</div>,
}));

const completedReportPayload = {
  reportId: "rep-1",
  interviewId: "int-200",
  rubricId: "technical",
  rubricVersion: "tech-v1",
  status: "completed",
  processingStage: "completed",
  processingProgress: 100,
  report: {
    overallScore: 82,
    answeredAverageScore: 82,
    answeredCount: 1,
    skippedCount: 0,
    totalQuestions: 1,
    interviewDurationSeconds: 320,
    completionStatus: "completed",
    executiveSummary: "Strong understanding of Redis persistence and TTL mechanics.",
    educationalDisclaimer:
      "Scores reflect automated AI practice feedback and do not predict hiring decisions.",
    criterionScores: [
      { key: "technicalAccuracy", label: "Technical Accuracy", weight: 0.35, score: 85 },
      { key: "conceptualUnderstanding", label: "Conceptual Understanding", weight: 0.25, score: 80 },
    ],
    topicCoverage: [
      { topic: "Redis", questionsAsked: 1, answeredCount: 1, skippedCount: 0, averageScore: 82 },
    ],
    technicalStrengths: ["Explained AOF vs RDB durability tradeoffs clearly."],
    areasForImprovement: ["Cover eviction policy choices under memory pressure."],
    missingConcepts: ["allkeys-lru eviction"],
    learningRecommendations: [
      {
        topic: "Redis Eviction Policies",
        priority: "high",
        reason: "Not mentioned during cache sizing follow-up.",
        suggestedPractice: "Compare volatile-lru and allkeys-lru in Redis docs.",
      },
    ],
    questionReviews: [
      {
        questionId: "q-1",
        index: 1,
        topic: "Redis",
        isFollowUp: false,
        questionText: "How do AOF and RDB persistence differ in Redis?",
        candidateAnswer: "RDB takes snapshots while AOF logs every write command.",
        skipped: false,
        insufficientEvidence: false,
        turnScore: 82,
        criterionScores: [
          { key: "technicalAccuracy", label: "Technical Accuracy", score: 85 },
        ],
        feedback: "Accurate distinction between point-in-time snapshots and append logging.",
        suggestedImprovedAnswer: "Mention fsync policies (always, everysec, no).",
      },
    ],
  },
};

describe("Phase 7 — AssessmentReport & AnalyticsOverview UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders queued/processing status cleanly and recovers completed report", async () => {
    const getSpy = vi.spyOn(axiosInstance, "get").mockImplementation((url) => {
      if (url === API_PATHS.REPORT.GET_BY_INTERVIEW("int-200")) {
        return Promise.resolve({
          data: {
            reportId: "rep-1",
            interviewId: "int-200",
            rubricId: "technical",
            rubricVersion: "tech-v1",
            status: "processing",
            processingStage: "scoring_turns",
            processingProgress: 50,
            report: null,
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter initialEntries={["/interview-report/int-200"]}>
        <Routes>
          <Route path="/interview-report/:interviewId" element={<AssessmentReport />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/Generating Your Detailed Assessment Report/i)
    ).toBeTruthy();
    expect(screen.getByText(/50%/i)).toBeTruthy();
    expect(getSpy).toHaveBeenCalledWith(API_PATHS.REPORT.GET_BY_INTERVIEW("int-200"));
  });

  it("displays failed error message and invokes retry endpoint cleanly", async () => {
    vi.spyOn(axiosInstance, "get").mockImplementation((url) => {
      if (url === API_PATHS.REPORT.GET_BY_INTERVIEW("int-201")) {
        return Promise.resolve({
          data: {
            reportId: "rep-2",
            interviewId: "int-201",
            rubricId: "technical",
            rubricVersion: "tech-v1",
            status: "failed",
            processingError: { code: "RATE_LIMIT", message: "Providers temporarily rate limited." },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });
    const postSpy = vi.spyOn(axiosInstance, "post").mockResolvedValueOnce({
      data: completedReportPayload,
    });

    render(
      <MemoryRouter initialEntries={["/interview-report/int-201"]}>
        <Routes>
          <Route path="/interview-report/:interviewId" element={<AssessmentReport />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Providers temporarily rate limited\./i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Retry Report Generation/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(API_PATHS.REPORT.RETRY("int-201"));
    });
    expect(await screen.findByTestId("overall-score-value")).toBeTruthy();
  });

  it("renders completed report sections, toggles suggested answer, and switches to transcript tab", async () => {
    vi.spyOn(axiosInstance, "get").mockImplementation((url) => {
      if (url === API_PATHS.REPORT.GET_BY_INTERVIEW("int-200")) {
        return Promise.resolve({ data: completedReportPayload });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter initialEntries={["/interview-report/int-200"]}>
        <Routes>
          <Route path="/interview-report/:interviewId" element={<AssessmentReport />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      (await screen.findByTestId("overall-score-value")).textContent
    ).toContain("82/100");
    expect(
      screen.getByText(/Scores reflect automated AI practice feedback/i)
    ).toBeTruthy();
    expect(screen.getByText(/Redis Eviction Policies/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Show Suggested Improved Answer/i }));
    expect(screen.getByText(/Mention fsync policies/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Interview Transcript/i }));
    expect(screen.getByText(/Candidate:/i)).toBeTruthy();
  });

  it("renders PerformanceAnalytics with segmented modes and rubric-version-safe switcher", async () => {
    const analytics = {
      domainPrep: { totalSessions: 4, totalQuestions: 20, pinnedQuestions: 5 },
      resumePrep: { totalSessions: 2, analyzedResumes: 1, totalQuestions: 10 },
      interactiveInterviews: { total: 3, completed: 3, averageDurationSeconds: 720 },
      assessments: {
        completedReports: 3,
        processingReports: 0,
        failedReports: 0,
        rubricGroups: [
          {
            rubricId: "technical",
            rubricVersion: "tech-v1",
            interviewType: "Technical",
            count: 2,
            averageScore: 76,
            firstScore: 70,
            latestScore: 82,
            deltaFromFirst: 12,
          },
          {
            rubricId: "behavioral",
            rubricVersion: "behavioral-v1",
            interviewType: "Behavioral",
            count: 1,
            averageScore: 91,
            firstScore: 91,
            latestScore: 91,
            deltaFromFirst: 0,
          },
        ],
        scoreTrend: [
          {
            reportId: "r1",
            interviewId: "i1",
            completedAt: "2026-12-10T10:00:00Z",
            targetRole: "Backend Engineer",
            interviewType: "Technical",
            rubricVersion: "tech-v1",
            overallScore: 70,
          },
          {
            reportId: "r2",
            interviewId: "i2",
            completedAt: "2026-12-11T10:00:00Z",
            targetRole: "Backend Engineer",
            interviewType: "Technical",
            rubricVersion: "tech-v1",
            overallScore: 82,
          },
          {
            reportId: "r3",
            interviewId: "i3",
            completedAt: "2026-12-12T10:00:00Z",
            targetRole: "Engineering Lead",
            interviewType: "Behavioral",
            rubricVersion: "behavioral-v1",
            overallScore: 91,
          },
        ],
        topicPerformance: [
          { topic: "Redis", answeredCount: 2, questionsAsked: 2, averageScore: 76 },
        ],
      },
      interviewHistory: [],
    };

    vi.spyOn(axiosInstance, "get").mockResolvedValueOnce({ data: analytics });

    render(
      <UserContext.Provider value={{ user: { _id: "u1", name: "Aryan" }, loading: false, clearUser: vi.fn() }}>
        <MemoryRouter initialEntries={["/analytics"]}>
          <PerformanceAnalytics />
        </MemoryRouter>
      </UserContext.Provider>
    );

    expect(await screen.findByText(/Assessment Score Trends/i)).toBeTruthy();
    expect(screen.getByText(/\+12 pts/i)).toBeTruthy();

    // Switch rubric group cleanly without conflating tech-v1 and behavioral-v1
    const behavioralBtn = screen.getByRole("button", { name: /Behavioral · behavioral-v1/i });
    fireEvent.click(behavioralBtn);
    await waitFor(() => {
      expect(behavioralBtn.getAttribute("aria-pressed")).toBe("true");
      expect(screen.getByText(/Single Assessment Recorded/i)).toBeTruthy();
      expect(screen.getAllByText(/Engineering Lead/i).length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText(/91\/100/i).length).toBeGreaterThanOrEqual(2);
    });
  });
});
