import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";

import { useSpeechSynthesis } from "../useSpeechSynthesis";
import { useSpeechRecognition } from "../useSpeechRecognition";
import { useVoiceInterviewMachine, INTERVIEW_STATES } from "../useVoiceInterviewMachine";

describe("Voice & Speech Synthesis Regression Suite", () => {
  let origSynth;
  let origUtterance;
  let origMediaDevices;

  beforeEach(() => {
    origSynth = window.speechSynthesis;
    origUtterance = window.SpeechSynthesisUtterance;
    origMediaDevices = navigator.mediaDevices;
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: origSynth,
    });
    window.SpeechSynthesisUtterance = origUtterance;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      writable: true,
      value: origMediaDevices,
    });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("recovers from silent SpeechSynthesis drop instead of remaining stuck in AI_SPEAKING", async () => {
    vi.useFakeTimers();
    const cancelSpy = vi.fn();
    const speakSpy = vi.fn(); // Deliberately never triggers onstart/onend/onerror

    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: {
        speaking: false,
        getVoices: () => [],
        speak: speakSpy,
        cancel: cancelSpy,
      },
    });

    window.SpeechSynthesisUtterance = class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = "";
        this.rate = 1;
        this.onstart = null;
        this.onend = null;
        this.onerror = null;
      }
    };

    const { result } = renderHook(() =>
      useVoiceInterviewMachine({
        interview: {
          _id: "iv-silent",
          status: "in_progress",
          interactionMode: "voice",
          language: "English",
          currentQuestion: { questionId: "q1", text: "Explain database connection pooling." },
        },
        ttsStartupTimeoutMs: 120,
        echoGuardMs: 0,
      })
    );

    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(result.current.uiState).toBe(INTERVIEW_STATES.AI_SPEAKING);

    // Advance past startup watchdog: UI must exit AI_SPEAKING cleanly
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });

    expect(cancelSpy).toHaveBeenCalled();
    expect(result.current.uiState).toBe(INTERVIEW_STATES.WAITING_FOR_CANDIDATE);
    expect(result.current.tts.isSpeaking).toBe(false);
    expect(result.current.tts.error?.code).toBe("TTS_SILENT_TIMEOUT");
  });

  it("clamps TTS rate to [0.75, 1.5], supports replay/stop, and handles canceled safely", () => {
    const utterances = [];
    const cancelSpy = vi.fn();
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: {
        speaking: true,
        getVoices: () => [{ voiceURI: "v1", lang: "en-US", name: "US Voice" }],
        speak: (u) => utterances.push(u),
        cancel: cancelSpy,
      },
    });
    window.SpeechSynthesisUtterance = class {
      constructor(t) {
        this.text = t;
      }
    };

    const onEnd = vi.fn();
    const { result, unmount } = renderHook(() =>
      useSpeechSynthesis({ language: "English", initialRate: 3.0, startupTimeoutMs: 0 })
    );

    act(() => {
      result.current.speak("Hello candidate", { onEnd });
    });

    expect(utterances[0].rate).toBe(1.5);
    act(() => {
      utterances[0].onstart?.();
    });
    expect(result.current.isSpeaking).toBe(true);

    // Browser firing error:"canceled" must invoke onEnd without error alert
    act(() => {
      utterances[0].onerror?.({ error: "canceled" });
    });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();

    // Replay speaks the same prompt again
    act(() => {
      const replayed = result.current.replay();
      expect(replayed).toBe(true);
    });
    expect(utterances.length).toBe(2);

    unmount();
    expect(cancelSpy).toHaveBeenCalled();
  });

  it("surfaces microphone permission denial and cleans up tracks on unmount", async () => {
    const trackStop = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      writable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockRejectedValueOnce(Object.assign(new Error("Permission denied"), { name: "NotAllowedError" }))
          .mockResolvedValueOnce({ getTracks: () => [{ stop: trackStop }] }),
      },
    });

    const fakeProvider = {
      isSupported: () => true,
      getPrivacyNotice: () => "Uses browser speech service.",
      start: vi.fn(() => true),
      stop: vi.fn(),
      abort: vi.fn(),
    };

    const { result, unmount } = renderHook(() =>
      useSpeechRecognition({ providerInstance: fakeProvider })
    );

    // 1st attempt: permission denied
    let started;
    await act(async () => {
      started = await result.current.startListening();
    });
    expect(started).toBe(false);
    expect(result.current.permissionState).toBe("denied");
    expect(result.current.error?.code).toBe("PERMISSION_DENIED");

    // 2nd attempt: granted -> unmount must stop media track + abort provider
    await act(async () => {
      started = await result.current.startListening();
    });
    expect(started).toBe(true);
    unmount();
    expect(trackStop).toHaveBeenCalled();
    expect(fakeProvider.abort).toHaveBeenCalled();
  });
});
