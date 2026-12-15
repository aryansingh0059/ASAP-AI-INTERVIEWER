import { useCallback, useEffect, useRef, useState } from "react";
import { useSpeechRecognition } from "./useSpeechRecognition";
import { useSpeechSynthesis } from "./useSpeechSynthesis";

export const INTERVIEW_STATES = Object.freeze({
  INITIALIZING: "initializing",
  AI_SPEAKING: "ai_speaking",
  WAITING_FOR_CANDIDATE: "waiting_for_candidate",
  LISTENING: "listening",
  TRANSCRIBING: "transcribing",
  REVIEWING_TRANSCRIPT: "reviewing_transcript",
  SUBMITTING_ANSWER: "submitting_answer",
  AI_EVALUATING: "ai_evaluating",
  NEXT_QUESTION_READY: "next_question_ready",
  INTERVIEW_COMPLETED: "interview_completed",
  ERROR: "error",
});

const createIdempotencyKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `turn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Finite 11-state voice + text interview interaction coordinator.
 * Prevents simultaneous mic recording and AI TTS synthesis, never auto-submits
 * interim transcripts, guards against rapid duplicate clicks, and cleans up
 * hardware streams cleanly on terminal status or unmount.
 */
export const useVoiceInterviewMachine = ({
  interview = null,
  isLoading = false,
  onSubmitAnswer,
  onSkipQuestion,
  onEndInterview,
  transcriptionProvider = null,
  echoGuardMs = 250,
  ttsStartupTimeoutMs = 2500,
} = {}) => {
  const [modeOverride, setModeOverride] = useState(null);
  const interactionMode =
    modeOverride ?? (interview?.interactionMode === "voice" ? "voice" : "text");
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState(true);
  const [uiState, setUiState] = useState(INTERVIEW_STATES.INITIALIZING);
  const [answerDraft, setAnswerDraft] = useState("");
  const [turnError, setTurnError] = useState("");

  const stt = useSpeechRecognition({
    language: interview?.language || "English",
    providerInstance: transcriptionProvider,
  });

  const tts = useSpeechSynthesis({
    language: interview?.language || "English",
    startupTimeoutMs: ttsStartupTimeoutMs,
  });

  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(createIdempotencyKey());
  const echoGuardTimerRef = useRef(null);
  const echoGuardActiveRef = useRef(false);
  const lastAutoSpokenQuestionIdRef = useRef(null);
  const lastFinalChunkCountRef = useRef("");

  const clearEchoGuard = useCallback(() => {
    if (echoGuardTimerRef.current) {
      clearTimeout(echoGuardTimerRef.current);
      echoGuardTimerRef.current = null;
    }
    echoGuardActiveRef.current = false;
  }, []);

  const releaseEchoGuardAfterDelay = useCallback(() => {
    clearEchoGuard();
    if (echoGuardMs <= 0) return;
    echoGuardActiveRef.current = true;
    echoGuardTimerRef.current = setTimeout(() => {
      echoGuardActiveRef.current = false;
      echoGuardTimerRef.current = null;
    }, echoGuardMs);
  }, [clearEchoGuard, echoGuardMs]);

  // Sync newly finalized speech segments into editable transcript
  useEffect(() => {
    const incoming = stt.finalTranscript;
    if (incoming && incoming !== lastFinalChunkCountRef.current) {
      const appended = incoming.slice(lastFinalChunkCountRef.current.length).trim();
      lastFinalChunkCountRef.current = incoming;
      if (appended) {
        setAnswerDraft((prev) => (prev ? `${prev.trim()} ${appended}`.trim() : appended));
      }
    }
  }, [stt.finalTranscript]);

  // Track listening / transcribing sub-states automatically while recording
  useEffect(() => {
    if (stt.isListening) {
      setUiState(
        stt.isTranscribing
          ? INTERVIEW_STATES.TRANSCRIBING
          : INTERVIEW_STATES.LISTENING
      );
    }
  }, [stt.isListening, stt.isTranscribing]);

  // Surface STT errors without breaking text alternative
  useEffect(() => {
    if (!stt.error) return;
    if (stt.error.code === "ABORTED") return;
    setTurnError(stt.error.message || "Speech recognition error.");
    setUiState(INTERVIEW_STATES.ERROR);
  }, [stt.error]);

  // Stop active TTS + Mic cleanly when interview finishes/expires
  const haltAllVoiceIO = useCallback(() => {
    clearEchoGuard();
    stt.abortListening();
    tts.stop();
  }, [clearEchoGuard, stt, tts]);

  const speakCurrentQuestion = useCallback(
    (questionText) => {
      const clean = String(questionText || "").trim();
      if (!clean) return false;

      // Crucial: stop microphone BEFORE TTS starts so AI audio is never captured
      clearEchoGuard();
      stt.abortListening();

      if (!tts.isSupported) {
        setUiState(INTERVIEW_STATES.WAITING_FOR_CANDIDATE);
        return false;
      }

      setUiState(INTERVIEW_STATES.AI_SPEAKING);
      const started = tts.speak(clean, {
        onStart: () => {
          setUiState(INTERVIEW_STATES.AI_SPEAKING);
        },
        onEnd: () => {
          releaseEchoGuardAfterDelay();
          setUiState((prev) =>
            prev === INTERVIEW_STATES.INTERVIEW_COMPLETED
              ? INTERVIEW_STATES.INTERVIEW_COMPLETED
              : INTERVIEW_STATES.WAITING_FOR_CANDIDATE
          );
        },
        onError: () => {
          releaseEchoGuardAfterDelay();
          // Non-blocking fallback so user can always read & answer via mic/text
          setUiState(INTERVIEW_STATES.WAITING_FOR_CANDIDATE);
        },
      });

      if (!started) {
        setUiState(INTERVIEW_STATES.WAITING_FOR_CANDIDATE);
      }
      return started;
    },
    [clearEchoGuard, stt, tts, releaseEchoGuardAfterDelay]
  );

  // Sync interview snapshot & question transitions
  useEffect(() => {
    if (isLoading || !interview) {
      setUiState(INTERVIEW_STATES.INITIALIZING);
      return;
    }

    if (interview.status !== "in_progress") {
      haltAllVoiceIO();
      setUiState(INTERVIEW_STATES.INTERVIEW_COMPLETED);
      return;
    }

    const qId = interview.currentQuestion?.questionId;
    if (!qId) {
      setUiState(INTERVIEW_STATES.WAITING_FOR_CANDIDATE);
      return;
    }

    if (lastAutoSpokenQuestionIdRef.current !== qId) {
      lastAutoSpokenQuestionIdRef.current = qId;
      idempotencyKeyRef.current = createIdempotencyKey();
      setTurnError("");

      if (interactionMode === "voice" && autoSpeakEnabled && tts.isSupported) {
        setUiState(INTERVIEW_STATES.NEXT_QUESTION_READY);
        speakCurrentQuestion(interview.currentQuestion.text);
      } else {
        setUiState(INTERVIEW_STATES.WAITING_FOR_CANDIDATE);
      }
    }
  }, [
    isLoading,
    interview,
    interactionMode,
    autoSpeakEnabled,
    tts.isSupported,
    haltAllVoiceIO,
    speakCurrentQuestion,
  ]);

  const stopSpeaking = useCallback(() => {
    tts.stop();
    releaseEchoGuardAfterDelay();
    setUiState(
      answerDraft.trim()
        ? INTERVIEW_STATES.REVIEWING_TRANSCRIPT
        : INTERVIEW_STATES.WAITING_FOR_CANDIDATE
    );
  }, [tts, releaseEchoGuardAfterDelay, answerDraft]);

  const startVoiceCapture = useCallback(async () => {
    if (
      !interview ||
      interview.status !== "in_progress" ||
      uiState === INTERVIEW_STATES.AI_SPEAKING ||
      uiState === INTERVIEW_STATES.SUBMITTING_ANSWER ||
      uiState === INTERVIEW_STATES.AI_EVALUATING ||
      uiState === INTERVIEW_STATES.INTERVIEW_COMPLETED ||
      tts.isSpeaking ||
      submittingRef.current
    ) {
      return false;
    }

    if (echoGuardActiveRef.current) {
      clearEchoGuard();
    }

    setTurnError("");
    const ok = await stt.startListening({ languageOverride: interview?.language });
    if (ok) {
      setUiState(INTERVIEW_STATES.LISTENING);
    }
    return ok;
  }, [interview, uiState, tts.isSpeaking, clearEchoGuard, stt]);

  const stopVoiceCapture = useCallback(() => {
    stt.stopListening();
    setUiState(
      answerDraft.trim() || stt.finalTranscript.trim()
        ? INTERVIEW_STATES.REVIEWING_TRANSCRIPT
        : INTERVIEW_STATES.WAITING_FOR_CANDIDATE
    );
  }, [stt, answerDraft]);

  const updateAnswerDraft = useCallback(
    (nextText) => {
      setAnswerDraft(nextText);
      setTurnError("");
      if (!stt.isListening && !tts.isSpeaking && !submittingRef.current) {
        setUiState(
          String(nextText || "").trim()
            ? INTERVIEW_STATES.REVIEWING_TRANSCRIPT
            : INTERVIEW_STATES.WAITING_FOR_CANDIDATE
        );
      }
    },
    [stt.isListening, tts.isSpeaking]
  );

  const switchInteractionMode = useCallback(
    (nextMode) => {
      const normalized = nextMode === "voice" ? "voice" : "text";
      if (normalized === "text") {
        haltAllVoiceIO();
      }
      setTurnError("");
      setModeOverride(normalized);
      setUiState(
        answerDraft.trim()
          ? INTERVIEW_STATES.REVIEWING_TRANSCRIPT
          : INTERVIEW_STATES.WAITING_FOR_CANDIDATE
      );
    },
    [haltAllVoiceIO, answerDraft]
  );

  const submitCurrentAnswer = useCallback(
    async (e) => {
      if (e) e.preventDefault();
      if (submittingRef.current) return false;
      if (
        uiState === INTERVIEW_STATES.SUBMITTING_ANSWER ||
        uiState === INTERVIEW_STATES.AI_EVALUATING ||
        uiState === INTERVIEW_STATES.INTERVIEW_COMPLETED
      ) {
        return false;
      }

      const trimmed = String(answerDraft || "").trim();
      if (!trimmed) {
        setTurnError("Please record or type your answer before submitting, or click Skip Question.");
        return false;
      }

      // Stop mic and TTS before submitting confirmed final transcript
      haltAllVoiceIO();
      setTurnError("");
      submittingRef.current = true;
      setUiState(INTERVIEW_STATES.SUBMITTING_ANSWER);

      try {
        setUiState(INTERVIEW_STATES.AI_EVALUATING);
        const updatedInterview = await onSubmitAnswer?.({
          answerText: trimmed,
          idempotencyKey: idempotencyKeyRef.current,
        });

        setAnswerDraft("");
        stt.resetTranscript();
        lastFinalChunkCountRef.current = "";
        idempotencyKeyRef.current = createIdempotencyKey();

        if (updatedInterview && updatedInterview.status !== "in_progress") {
          setUiState(INTERVIEW_STATES.INTERVIEW_COMPLETED);
        } else {
          setUiState(INTERVIEW_STATES.NEXT_QUESTION_READY);
        }
        return true;
      } catch (err) {
        setTurnError(
          err?.response?.data?.message ||
            err?.message ||
            "Failed to submit response. Your transcript is preserved—click Retry."
        );
        setUiState(INTERVIEW_STATES.ERROR);
        return false;
      } finally {
        submittingRef.current = false;
      }
    },
    [uiState, answerDraft, haltAllVoiceIO, onSubmitAnswer, stt]
  );

  const skipCurrentQuestion = useCallback(async () => {
    if (submittingRef.current || uiState === INTERVIEW_STATES.INTERVIEW_COMPLETED) {
      return false;
    }

    haltAllVoiceIO();
    setTurnError("");
    submittingRef.current = true;
    setUiState(INTERVIEW_STATES.SUBMITTING_ANSWER);

    try {
      const updated = await onSkipQuestion?.({
        idempotencyKey: idempotencyKeyRef.current,
      });
      setAnswerDraft("");
      stt.resetTranscript();
      lastFinalChunkCountRef.current = "";
      idempotencyKeyRef.current = createIdempotencyKey();

      if (updated && updated.status !== "in_progress") {
        setUiState(INTERVIEW_STATES.INTERVIEW_COMPLETED);
      } else {
        setUiState(INTERVIEW_STATES.NEXT_QUESTION_READY);
      }
      return true;
    } catch (err) {
      setTurnError(err?.response?.data?.message || "Failed to skip question.");
      setUiState(INTERVIEW_STATES.ERROR);
      return false;
    } finally {
      submittingRef.current = false;
    }
  }, [uiState, haltAllVoiceIO, onSkipQuestion, stt]);

  const endCurrentInterview = useCallback(async () => {
    if (submittingRef.current) return false;
    haltAllVoiceIO();
    setTurnError("");
    submittingRef.current = true;
    setUiState(INTERVIEW_STATES.SUBMITTING_ANSWER);

    try {
      await onEndInterview?.({ idempotencyKey: createIdempotencyKey() });
      setUiState(INTERVIEW_STATES.INTERVIEW_COMPLETED);
      return true;
    } catch (err) {
      setTurnError(err?.response?.data?.message || "Failed to end interview.");
      setUiState(INTERVIEW_STATES.ERROR);
      return false;
    } finally {
      submittingRef.current = false;
    }
  }, [haltAllVoiceIO, onEndInterview]);

  useEffect(() => {
    return () => {
      clearEchoGuard();
    };
  }, [clearEchoGuard]);

  return {
    uiState,
    interactionMode,
    switchInteractionMode,
    autoSpeakEnabled,
    setAutoSpeakEnabled,
    answerDraft,
    updateAnswerDraft,
    turnError,
    setTurnError,
    stt,
    tts,
    speakCurrentQuestion,
    stopSpeaking,
    startVoiceCapture,
    stopVoiceCapture,
    submitCurrentAnswer,
    skipCurrentQuestion,
    endCurrentInterview,
    haltAllVoiceIO,
  };
};
