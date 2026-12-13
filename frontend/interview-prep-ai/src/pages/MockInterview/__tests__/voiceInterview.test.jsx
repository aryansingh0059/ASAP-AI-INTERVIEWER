import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import MockInterviewSession from "../MockInterviewSession";
import { UserContext } from "../../../context/userContext";
import { API_PATHS } from "../../../utils/apiPaths";

// Stub DashboardLayout to focus strictly on Interview Room voice & LangGraph behavior
vi.mock("../../../components/layouts/DashboardLayout", () => ({
  default: ({ children }) => <div data-testid="dashboard-layout">{children}</div>,
}));

const makeInterviewPayload = (overrides = {}) => ({
  _id: "int-100",
  targetRole: "Backend Engineer",
  difficulty: "Intermediate",
  interviewType: "Mixed",
  language: "English",
  interactionMode: "voice",
  durationMinutes: 20,
  maxQuestions: 5,
  status: "in_progress",
  startedAt: new Date(Date.now() - 10_000).toISOString(),
  deadlineAt: new Date(Date.now() + 19 * 60_000).toISOString(),
  serverTime: new Date().toISOString(),
  currentQuestion: {
    questionId: "q-1",
    index: 1,
    text: "Explain how Redis cache-aside prevents stale reads.",
    topic: "Redis Caching",
    isFollowUp: false,
  },
  turns: [],
  finalSummary: null,
  ...overrides,
});

const renderInterviewRoom = ({
  apiClient,
  transcriptionProvider = null,
  echoGuardMs = 0,
} = {}) =>
  render(
    <UserContext.Provider value={{ user: { _id: "u1", name: "Aryan" }, loading: false }}>
      <MemoryRouter initialEntries={["/mock-interview/int-100"]}>
        <Routes>
          <Route
            path="/mock-interview/:interviewId"
            element={
              <MockInterviewSession
                apiClient={apiClient}
                transcriptionProvider={transcriptionProvider}
                echoGuardMs={echoGuardMs}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    </UserContext.Provider>
  );

describe("Phase 6B Voice-Based Interactive AI Interview", () => {
  let originalSpeechRecognition;
  let originalWebkitSpeechRecognition;
  let originalSpeechSynthesis;
  let originalUtterance;
  let originalMediaDevices;

  beforeEach(() => {
    originalSpeechRecognition = window.SpeechRecognition;
    originalWebkitSpeechRecognition = window.webkitSpeechRecognition;
    originalSpeechSynthesis = window.speechSynthesis;
    originalUtterance = window.SpeechSynthesisUtterance;
    originalMediaDevices = navigator.mediaDevices;
  });

  afterEach(() => {
    cleanup();
    window.SpeechRecognition = originalSpeechRecognition;
    window.webkitSpeechRecognition = originalWebkitSpeechRecognition;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: originalSpeechSynthesis,
    });
    window.SpeechSynthesisUtterance = originalUtterance;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      writable: true,
      value: originalMediaDevices,
    });
    vi.restoreAllMocks();
  });

  it("handles unsupported browsers gracefully and submits via Text Mode alternative", async () => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const q1 = makeInterviewPayload();
    const q2 = makeInterviewPayload({
      currentQuestion: {
        questionId: "q-2",
        index: 2,
        text: "How do you handle cache invalidation on writes?",
        topic: "Cache Invalidation",
        isFollowUp: true,
      },
      turns: [
        {
          questionId: "q-1",
          index: 1,
          questionText: q1.currentQuestion.text,
          topic: "Redis Caching",
          answerText: "Use TTL plus explicit write invalidation.",
          skipped: false,
        },
      ],
    });

    const apiClient = {
      get: vi.fn().mockResolvedValue({ data: { interview: q1 } }),
      post: vi.fn().mockResolvedValue({ data: { interview: q2 } }),
    };

    renderInterviewRoom({ apiClient });

    await screen.findByText(q1.currentQuestion.text);
    expect(screen.getAllByText(/not supported in this browser/i).length).toBeGreaterThan(0);

    // Switch seamlessly to Text Mode and submit typed answer
    fireEvent.click(screen.getByRole("button", { name: /Switch to Text Mode/i }));
    const textarea = screen.getByLabelText(/Your Written Response/i);
    fireEvent.change(textarea, {
      target: { value: "Use TTL plus explicit write invalidation." },
    });

    fireEvent.click(screen.getByRole("button", { name: /Submit Answer/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        API_PATHS.MOCK_INTERVIEW.SUBMIT_ANSWER("int-100"),
        expect.objectContaining({
          answerText: "Use TTL plus explicit write invalidation.",
        }),
        expect.any(Object)
      );
    });

    await screen.findByText(q2.currentQuestion.text);
  });

  it("handles speech synthesis failure without blocking candidate interaction and prevents mic capture while speaking", async () => {
    let lastUtterance = null;
    const cancelSpy = vi.fn();

    window.SpeechSynthesisUtterance = function MockUtterance(text) {
      this.text = text;
      lastUtterance = this;
    };
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: {
        getVoices: () => [{ voiceURI: "v1", name: "English US", lang: "en-US" }],
        speak: vi.fn((utt) => {
          lastUtterance = utt;
          utt.onstart?.();
        }),
        cancel: cancelSpy,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    const startSpy = vi.fn(() => true);
    const provider = {
      isSupported: () => true,
      getPrivacyNotice: () => "Privacy notice",
      start: startSpy,
      stop: vi.fn(),
      abort: vi.fn(),
    };

    const q1 = makeInterviewPayload();
    const apiClient = {
      get: vi.fn().mockResolvedValue({ data: { interview: q1 } }),
      post: vi.fn(),
    };

    renderInterviewRoom({ apiClient, transcriptionProvider: provider });

    await screen.findByText(q1.currentQuestion.text);

    // While AI is speaking, mic start button must be disabled
    await waitFor(() => {
      expect(screen.getByTestId("interview-ui-state").textContent).toBe("AI Speaking");
    });
    const micBtn = screen.getByRole("button", { name: /Start Answering by Voice/i });
    expect(micBtn.disabled).toBe(true);
    expect(startSpy).not.toHaveBeenCalled();

    // Simulate TTS synthesis error -> must fall back cleanly to Waiting for Candidate
    act(() => {
      lastUtterance.onerror?.({ error: "synthesis-failed" });
    });

    await waitFor(() => {
      expect(screen.getByTestId("interview-ui-state").textContent).toBe(
        "Waiting for Candidate"
      );
    });
    expect(micBtn.disabled).toBe(false);
  });

  it("handles microphone permission denial cleanly", async () => {
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const err = new Error("Permission denied");
    err.name = "NotAllowedError";
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      writable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(err),
      },
    });

    const provider = {
      isSupported: () => true,
      getPrivacyNotice: () => "Remote speech notice",
      start: vi.fn(),
      stop: vi.fn(),
      abort: vi.fn(),
    };

    const q1 = makeInterviewPayload();
    const apiClient = {
      get: vi.fn().mockResolvedValue({ data: { interview: q1 } }),
      post: vi.fn(),
    };

    renderInterviewRoom({ apiClient, transcriptionProvider: provider });
    await screen.findByText(q1.currentQuestion.text);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Start Answering by Voice/i }));
    });

    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toMatch(/Microphone permission was denied/i);
    expect(provider.start).not.toHaveBeenCalled();
  });

  it("keeps interim transcripts unsubmitted, allows manual editing, prevents double submit, and cleans up on unmount", async () => {
    const cancelSpy = vi.fn();
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: {
        getVoices: () => [],
        speak: vi.fn((utt) => utt.onend?.()),
        cancel: cancelSpy,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    const trackStopSpy = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      writable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: trackStopSpy }],
        }),
      },
    });

    let capturedCallbacks = null;
    const abortSpy = vi.fn();
    const stopSpy = vi.fn(() => {
      capturedCallbacks?.onEnd?.();
    });
    const provider = {
      isSupported: () => true,
      getPrivacyNotice: () => "Remote speech notice",
      start: vi.fn((cbs) => {
        capturedCallbacks = cbs;
        cbs.onStart?.();
        return true;
      }),
      stop: stopSpy,
      abort: abortSpy,
    };

    let resolveSubmit;
    const submitPromise = new Promise((r) => {
      resolveSubmit = r;
    });

    const q1 = makeInterviewPayload();
    const q2 = makeInterviewPayload({
      currentQuestion: {
        questionId: "q-2",
        index: 2,
        text: "Follow up on Redis persistence?",
        topic: "Redis Persistence",
        isFollowUp: true,
      },
    });

    const apiClient = {
      get: vi.fn().mockResolvedValue({ data: { interview: q1 } }),
      post: vi.fn().mockReturnValue(submitPromise),
    };

    const { unmount } = renderInterviewRoom({ apiClient, transcriptionProvider: provider });
    await screen.findByText(q1.currentQuestion.text);

    // Start mic
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Start Answering by Voice/i }));
    });

    // Interim transcript updates live preview but does NOT auto-submit
    act(() => {
      capturedCallbacks.onInterim("Redis saves latency by");
    });
    expect(screen.getByText("Redis saves latency by")).toBeTruthy();
    expect(apiClient.post).not.toHaveBeenCalled();

    // Final transcript chunk appends into editable box; user edits it manually before confirming
    act(() => {
      capturedCallbacks.onFinal("Redis keeps hot keys in memory.");
    });
    fireEvent.click(screen.getByRole("button", { name: /Stop Microphone/i }));
    expect(trackStopSpy).toHaveBeenCalled();

    const editable = screen.getByLabelText(/Confirmed & Editable Answer Transcript/i);
    expect(editable.value).toBe("Redis keeps hot keys in memory.");
    fireEvent.change(editable, {
      target: { value: "Redis keeps hot keys in RAM with TTL eviction." },
    });

    // Rapid repeated clicks on Confirm & Submit -> strictly one API request!
    const submitBtn = screen.getByRole("button", { name: /Confirm & Submit Transcript/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    expect(apiClient.post).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSubmit({ data: { interview: q2 } });
    });
    await screen.findByText(q2.currentQuestion.text);

    // Unmount cleans up STT & TTS cleanly
    unmount();
    expect(abortSpy).toHaveBeenCalled();
    expect(cancelSpy).toHaveBeenCalled();
  });

  it("halts voice IO immediately and shows scorecard when interview expires", async () => {
    const cancelSpy = vi.fn();
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: {
        getVoices: () => [],
        speak: vi.fn((utt) => utt.onend?.()),
        cancel: cancelSpy,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    const abortSpy = vi.fn();
    const provider = {
      isSupported: () => true,
      getPrivacyNotice: () => "Notice",
      start: vi.fn((cbs) => {
        cbs.onStart?.();
        return true;
      }),
      stop: vi.fn(),
      abort: abortSpy,
    };

    const activePayload = makeInterviewPayload();
    const expiredPayload = {
      ...activePayload,
      status: "expired",
      currentQuestion: null,
      finalSummary: {
        overallScore: 76,
        rubricAverages: {
          technicalAccuracy: 78,
          conceptualUnderstanding: 80,
          relevance: 75,
          completeness: 70,
          problemSolving: 76,
          communicationClarity: 77,
        },
        strengths: ["Clear structure"],
        improvements: ["Add concrete metrics"],
        summary: "Time expired after strong start.",
        answeredCount: 1,
        skippedCount: 0,
      },
    };

    const apiClient = {
      get: vi.fn().mockResolvedValue({ data: { interview: activePayload } }),
      post: vi.fn().mockRejectedValue({
        response: {
          status: 409,
          data: {
            code: "INTERVIEW_EXPIRED",
            message: "Interview time has expired.",
            interview: expiredPayload,
          },
        },
      }),
    };

    renderInterviewRoom({ apiClient, transcriptionProvider: provider });
    await screen.findByText(activePayload.currentQuestion.text);

    fireEvent.change(
      screen.getByLabelText(/Confirmed & Editable Answer Transcript/i),
      { target: { value: "Final response just at cutoff" } }
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Confirm & Submit Transcript/i }));
    });

    await screen.findByText(/Time Expired — Final Summary/i);
    expect(screen.getAllByText(/76/).length).toBeGreaterThan(0);
    expect(abortSpy).toHaveBeenCalled();
    expect(cancelSpy).toHaveBeenCalled();
  });
});
