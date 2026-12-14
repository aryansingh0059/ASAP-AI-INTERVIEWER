import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Dashboard from "../Home/Dashboard";
import PracticeSessions from "../Sessions/PracticeSessions";
import InterviewHistory from "../History/InterviewHistory";
import QuestionCard from "../../components/Cards/QuestionCard";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const wrapWithAuth = (ui, route = "/dashboard") =>
  render(
    <UserContext.Provider
      value={{
        user: { _id: "u1", name: "Aryan Singh", email: "aryan@example.com" },
        loading: false,
        clearUser: vi.fn(),
        updateUser: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </UserContext.Provider>
  );

describe("Phase 7B — UI/UX Architecture, Zero Duplication & Dedicated Pages", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("Overview Dashboard renders AppShell groups once, shows no video hero or duplicate analytics, and makes 3 single API calls", async () => {
    const getSpy = vi.spyOn(axiosInstance, "get").mockImplementation((url) => {
      if (url === API_PATHS.SESSION.GET_ALL) {
        return Promise.resolve({
          data: [
            {
              _id: "s1",
              role: "Backend Engineer",
              mode: "domain",
              topicsToFocus: "Node.js, Redis",
              generationStatus: "completed",
              questions: [{ _id: "q1" }],
              updatedAt: "2026-12-14T10:00:00Z",
            },
          ],
        });
      }
      if (url === API_PATHS.SESSION.GET_STATS) {
        return Promise.resolve({
          data: {
            success: true,
            stats: {
              totalSessions: 5,
              totalQuestions: 42,
              totalPinnedQuestions: 6,
              rolesPracticed: ["Backend Engineer"],
            },
          },
        });
      }
      if (url === API_PATHS.REPORT.ANALYTICS) {
        return Promise.resolve({
          data: {
            interactiveInterviews: { total: 2, completed: 1 },
            assessments: {
              completedReports: 1,
              processingReports: 0,
              scoreTrend: [
                {
                  reportId: "r1",
                  interviewId: "iv1",
                  targetRole: "Backend Engineer",
                  interviewType: "Technical",
                  overallScore: 84,
                  completedAt: "2026-12-14T09:00:00Z",
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    wrapWithAuth(<Dashboard />, "/dashboard");

    expect(await screen.findByText(/Welcome back, Aryan/i)).toBeTruthy();

    // Sidebar navigation groups & items present cleanly
    expect(screen.getByText("WORKSPACE")).toBeTruthy();
    expect(screen.getByText("MY ACTIVITY")).toBeTruthy();
    expect(screen.getByText("ACCOUNT")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Practice Sessions/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Interview History/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Performance Analytics/i })).toBeTruthy();

    // All three modes in student-friendly wording (zero LangChain/LangGraph/Ai.mp4 promo video)
    expect(screen.getByRole("heading", { name: /Domain & Stack Practice/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Resume-Based Practice/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Interactive AI Mock Interview/i })).toBeTruthy();
    expect(screen.queryByText(/LangGraph/i)).toBeNull();
    expect(screen.queryByText(/LangChain/i)).toBeNull();
    expect(screen.queryByText(/Assessment Score Trends/i)).toBeNull();

    // Exactly 3 API calls (zero duplicate mounts)
    expect(getSpy).toHaveBeenCalledTimes(3);
  });

  it("PracticeSessions filters by mode/status and surfaces failed sessions clearly with retry", async () => {
    vi.spyOn(axiosInstance, "get").mockResolvedValueOnce({
      data: [
        {
          _id: "s-domain",
          role: "Frontend React Dev",
          mode: "domain",
          topicsToFocus: "React, Hooks",
          experience: "2",
          generationStatus: "completed",
          questions: [{ _id: "q1" }, { _id: "q2" }],
          updatedAt: "2026-12-14T10:00:00Z",
        },
        {
          _id: "s-resume-fail",
          role: "Staff Platform Engineer",
          mode: "resume",
          topicsToFocus: "Kubernetes, Go",
          experience: "6",
          generationStatus: "failed",
          generationError: { message: "Provider rate limit exceeded." },
          questions: [],
          updatedAt: "2026-12-14T08:00:00Z",
        },
      ],
    });

    wrapWithAuth(<PracticeSessions />, "/sessions");

    expect(await screen.findByText(/Frontend React Dev/i)).toBeTruthy();
    expect(screen.getByText(/Staff Platform Engineer/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Retry Generation/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^Domain Practice$/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Staff Platform Engineer/i)).toBeNull();
    });
    expect(screen.getByText(/Frontend React Dev/i)).toBeTruthy();
  });

  it("InterviewHistory distinguishes Preliminary vs Final scores and preserves valid 0/100 scores", async () => {
    vi.spyOn(axiosInstance, "get").mockImplementation((url) => {
      if (url === API_PATHS.MOCK_INTERVIEW.GET_ALL) {
        return Promise.resolve({
          data: {
            interviews: [
              {
                _id: "iv-zero",
                targetRole: "Junior QA Engineer",
                interviewType: "Technical",
                difficulty: "Beginner",
                durationMinutes: 15,
                status: "ended_early",
                turns: [{ questionId: "q1", skipped: true }],
                createdAt: "2026-12-14T09:00:00Z",
              },
              {
                _id: "iv-prelim",
                targetRole: "Backend Engineer",
                interviewType: "Mixed",
                difficulty: "Intermediate",
                durationMinutes: 20,
                status: "completed",
                turns: [{ questionId: "q1", skipped: false }],
                finalSummary: { overallScore: 72 },
                createdAt: "2026-12-13T09:00:00Z",
              },
            ],
          },
        });
      }
      if (url === API_PATHS.REPORT.ANALYTICS) {
        return Promise.resolve({
          data: {
            interviewHistory: [
              { interviewId: "iv-zero", reportStatus: "completed", overallScore: 0 },
              { interviewId: "iv-prelim", reportStatus: "processing" },
            ],
            assessments: {
              scoreTrend: [
                {
                  interviewId: "iv-zero",
                  overallScore: 0,
                  rubricVersion: "tech-v1",
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    wrapWithAuth(<InterviewHistory />, "/interviews");

    expect((await screen.findAllByText(/Junior QA Engineer/i)).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("0/100").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Final Assessment/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("72/100").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Preliminary/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("button", { name: /View Report/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("button", { name: /Check Report Status/i }).length).toBeGreaterThanOrEqual(1);
  });

  it("QuestionCard exposes accessible chevron toggle and non-hover action buttons", () => {
    const onTogglePin = vi.fn();
    const onLearnMore = vi.fn();

    render(
      <QuestionCard
        question="What is event delegation in the DOM?"
        answer="Attaching a single listener to a parent element."
        isPinned={false}
        onTogglePin={onTogglePin}
        onLearnMore={onLearnMore}
      />
    );

    // Non-hover buttons immediately present in DOM
    expect(screen.getByRole("button", { name: /Pin question/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Open AI concept explanation/i })).toBeTruthy();

    const expandChevron = screen.getByRole("button", { name: /Expand answer/i });
    expect(expandChevron.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(expandChevron);
    expect(
      screen.getByRole("button", { name: /Collapse answer/i }).getAttribute("aria-expanded")
    ).toBe("true");
  });
});
