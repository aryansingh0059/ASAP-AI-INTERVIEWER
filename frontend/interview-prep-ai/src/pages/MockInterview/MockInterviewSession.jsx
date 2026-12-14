import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  LuArrowLeft,
  LuAward,
  LuCheck,
  LuCircleAlert,
  LuClock,
  LuFileText,
  LuHistory,
  LuKeyboard,
  LuMic,
  LuMicOff,
  LuRefreshCw,
  LuSend,
  LuSkipForward,
  LuSquare,
} from "react-icons/lu";

import DashboardLayout from "../../components/layouts/DashboardLayout";
import SpinnerLoader from "../../components/Loader/SpinnerLoader";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import {
  INTERVIEW_STATES,
  useVoiceInterviewMachine,
} from "../../hooks/useVoiceInterviewMachine";
import AiInterviewerPanel from "./components/AiInterviewerPanel";
import AudioActivityMeter from "./components/AudioActivityMeter";

const RUBRIC_LABELS = [
  { key: "technicalAccuracy", label: "Technical Accuracy" },
  { key: "conceptualUnderstanding", label: "Conceptual Understanding" },
  { key: "relevance", label: "Relevance" },
  { key: "completeness", label: "Completeness" },
  { key: "problemSolving", label: "Problem-Solving" },
  { key: "communicationClarity", label: "Communication Clarity" },
];

const formatCountdown = (seconds) => {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const MockInterviewSession = ({
  apiClient = axiosInstance,
  transcriptionProvider = null,
  echoGuardMs = 250,
} = {}) => {
  const { interviewId } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useContext(UserContext);

  const [interview, setInterview] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [showHistoryPanel, setShowHistoryPanel] = useState(true);
  const [reportStatus, setReportStatus] = useState(null);

  // Server-synced countdown state
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const clockOffsetMsRef = useRef(0);
  const expirySyncTriggeredRef = useRef(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/");
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!interviewId || !interview?.status || interview.status === "in_progress") {
      return undefined;
    }

    let cancelled = false;
    let pollTimer = null;

    const pollReportStatus = async () => {
      try {
        const res = await apiClient.get(API_PATHS.REPORT.GET_STATUS(interviewId));
        if (cancelled) return;
        const payload = res?.data;
        setReportStatus(payload || null);
        if (payload?.status === "queued" || payload?.status === "processing") {
          pollTimer = setTimeout(pollReportStatus, 2500);
        }
      } catch {
        // Non-fatal: full report page can still retrieve or enqueue on demand
      }
    };

    pollReportStatus();

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [apiClient, interview?.status, interviewId]);

  const applyServerSnapshot = useCallback((data) => {
    if (!data) return;
    if (data.serverTime) {
      const serverMs = new Date(data.serverTime).getTime();
      if (Number.isFinite(serverMs)) {
        clockOffsetMsRef.current = serverMs - Date.now();
      }
    }
    setInterview(data);
  }, []);

  const fetchInterviewState = useCallback(async () => {
    if (!interviewId) return;
    try {
      setIsLoading(true);
      setLoadError("");
      const res = await apiClient.get(API_PATHS.MOCK_INTERVIEW.GET_ONE(interviewId));
      applyServerSnapshot(res.data?.interview);
    } catch (err) {
      setLoadError(
        err?.response?.data?.message || "Failed to load mock interview session."
      );
    } finally {
      setIsLoading(false);
    }
  }, [interviewId, apiClient, applyServerSnapshot]);

  useEffect(() => {
    if (user && interviewId) {
      fetchInterviewState();
    }
  }, [user, interviewId, fetchInterviewState]);

  const submitAnswerRequest = useCallback(
    async ({ answerText, idempotencyKey }) => {
      try {
        const res = await apiClient.post(
          API_PATHS.MOCK_INTERVIEW.SUBMIT_ANSWER(interviewId),
          { answerText, idempotencyKey },
          { timeout: 65000 }
        );
        if (res.data?.interview) {
          applyServerSnapshot(res.data.interview);
          if (res.data.interview.status !== "in_progress") {
            toast.success("Interview completed! Review your scorecard below.");
          }
          return res.data.interview;
        }
        return null;
      } catch (err) {
        const expiredInterview = err?.response?.data?.interview;
        if (expiredInterview) {
          applyServerSnapshot(expiredInterview);
          return expiredInterview;
        }
        throw err;
      }
    },
    [apiClient, interviewId, applyServerSnapshot]
  );

  const skipQuestionRequest = useCallback(
    async ({ idempotencyKey }) => {
      try {
        const res = await apiClient.post(
          API_PATHS.MOCK_INTERVIEW.SKIP(interviewId),
          { idempotencyKey },
          { timeout: 65000 }
        );
        if (res.data?.interview) {
          applyServerSnapshot(res.data.interview);
          toast("Question skipped");
          return res.data.interview;
        }
        return null;
      } catch (err) {
        const expiredInterview = err?.response?.data?.interview;
        if (expiredInterview) {
          applyServerSnapshot(expiredInterview);
          return expiredInterview;
        }
        throw err;
      }
    },
    [apiClient, interviewId, applyServerSnapshot]
  );

  const endInterviewRequest = useCallback(
    async ({ idempotencyKey }) => {
      const res = await apiClient.post(
        API_PATHS.MOCK_INTERVIEW.END(interviewId),
        { idempotencyKey },
        { timeout: 65000 }
      );
      if (res.data?.interview) {
        applyServerSnapshot(res.data.interview);
        toast.success("Interview finalized");
        return res.data.interview;
      }
      return null;
    },
    [apiClient, interviewId, applyServerSnapshot]
  );

  const machine = useVoiceInterviewMachine({
    interview,
    isLoading,
    onSubmitAnswer: submitAnswerRequest,
    onSkipQuestion: skipQuestionRequest,
    onEndInterview: endInterviewRequest,
    transcriptionProvider,
    echoGuardMs,
  });

  // Countdown tick synced with server deadline
  useEffect(() => {
    if (!interview || interview.status !== "in_progress" || !interview.deadlineAt) {
      setRemainingSeconds(0);
      return undefined;
    }

    const deadlineMs = new Date(interview.deadlineAt).getTime();
    expirySyncTriggeredRef.current = false;

    const updateTimer = () => {
      const serverNow = Date.now() + clockOffsetMsRef.current;
      const secs = Math.max(0, Math.ceil((deadlineMs - serverNow) / 1000));
      setRemainingSeconds(secs);

      if (secs <= 0 && !expirySyncTriggeredRef.current) {
        expirySyncTriggeredRef.current = true;
        machine.haltAllVoiceIO();
        apiClient
          .get(API_PATHS.MOCK_INTERVIEW.GET_ONE(interview._id))
          .then((res) => {
            if (res.data?.interview) {
              applyServerSnapshot(res.data.interview);
              toast("Interview time expired — generating scorecard.");
            }
          })
          .catch(() => {});
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interview, apiClient, applyServerSnapshot]);

  const progressSummary = useMemo(() => {
    if (!interview) return { askedCount: 0, max: 6, percent: 0 };
    const completedTurns = interview.turns?.length || 0;
    const askedCount =
      interview.status === "in_progress"
        ? interview.currentQuestion?.index || completedTurns + 1
        : completedTurns;
    const max = interview.maxQuestions || 6;
    const percent = Math.min(100, Math.round((askedCount / max) * 100));
    return { askedCount, max, percent };
  }, [interview]);

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="min-h-[60vh] flex items-center justify-center gap-2 text-sm text-gray-500">
          <SpinnerLoader /> Loading interactive interview...
        </div>
      </DashboardLayout>
    );
  }

  if (loadError || !interview) {
    return (
      <DashboardLayout>
        <div className="w-9/10 container mx-auto px-4 py-16 text-center">
          <LuCircleAlert className="mx-auto text-3xl text-rose-500 mb-3" />
          <h2 className="text-lg font-bold text-black">Unable to load interview</h2>
          <p className="text-sm text-gray-500 mt-1 mb-5">{loadError}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={fetchInterviewState}
              className="text-xs font-semibold bg-black text-white px-5 py-2.5 rounded-full cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="text-xs font-semibold bg-gray-100 text-black px-5 py-2.5 rounded-full cursor-pointer"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const isActive = interview.status === "in_progress";
  const currentQ = interview.currentQuestion;
  const turns = interview.turns || [];
  const summary = interview.finalSummary;
  const isLowTime = isActive && remainingSeconds !== null && remainingSeconds <= 120;
  const isBusy =
    machine.uiState === INTERVIEW_STATES.SUBMITTING_ANSWER ||
    machine.uiState === INTERVIEW_STATES.AI_EVALUATING;

  const isVoiceMode = machine.interactionMode === "voice";
  const micBlockedReason = machine.tts.isSpeaking
    ? "AI is currently speaking. Wait or click Stop Speaking before recording."
    : !machine.stt.isSupported
    ? "Speech recognition is not supported in this browser. Switch to Text Mode below."
    : null;

  return (
    <DashboardLayout
      compact={isActive}
      backTo="/interviews"
      pageTitle={`${interview.targetRole} · AI Interview`}
    >
      {/* Top Assessment Header */}
      <div className="bg-[#FDFCF9] border-b border-[#D8D6D0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => {
                machine.haltAllVoiceIO();
                navigate("/interviews");
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[#73716D] hover:text-[#1C1C1C] mb-1.5 cursor-pointer font-medium transition-colors"
            >
              <LuArrowLeft aria-hidden="true" /> Interview History
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold font-editorial text-[#1C1C1C]">
                {interview.targetRole}
              </h1>
              <span className="text-[11px] font-bold bg-[#111111] text-[#FDFCF9] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <LuMic className="text-[10px] text-[#C8BEB0]" aria-hidden="true" />
                {interview.interviewType} · {interview.difficulty}
              </span>
              {!isActive && (
                <span className="text-[11px] font-bold uppercase bg-[#EBEAE6] text-[#363636] border border-[#D8D6D0] px-2.5 py-0.5 rounded-full">
                  {interview.status === "ended_early" ? "Ended Early" : interview.status}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Voice / Text Mode Switcher */}
            {isActive && (
              <div className="inline-flex items-center bg-[#EBEAE6] p-1 rounded-full border border-[#D8D6D0] neu-inset">
                <button
                  type="button"
                  onClick={() => machine.switchInteractionMode("voice")}
                  className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                    isVoiceMode ? "bg-[#111111] text-[#FDFCF9]" : "text-[#73716D] hover:text-[#1C1C1C]"
                  }`}
                >
                  <LuMic className="text-xs" /> Voice
                </button>
                <button
                  type="button"
                  onClick={() => machine.switchInteractionMode("text")}
                  className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                    !isVoiceMode ? "bg-[#111111] text-[#FDFCF9]" : "text-[#73716D] hover:text-[#1C1C1C]"
                  }`}
                >
                  <LuKeyboard className="text-xs" /> Text Mode
                </button>
              </div>
            )}

            {/* Progress */}
            <div className="bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl px-3.5 py-2 min-w-[130px] neu-inset">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#363636] mb-1">
                <span>Progress</span>
                <span>
                  {progressSummary.askedCount} / {progressSummary.max}
                </span>
              </div>
              <div className="w-full bg-[#D8D6D0] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#1C1C1C] h-full transition-all duration-300"
                  style={{ width: `${progressSummary.percent}%` }}
                />
              </div>
            </div>

            {/* Countdown Timer */}
            {isActive && (
              <div
                data-testid="interview-timer"
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border font-mono text-sm font-bold ${
                  isLowTime
                    ? "bg-amber-50 border-amber-300 text-amber-800"
                    : "bg-[#111111] text-[#FDFCF9] border-[#111111]"
                }`}
              >
                <LuClock className="text-base" />
                <span>{formatCountdown(remainingSeconds ?? 0)}</span>
              </div>
            )}

            {isActive && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowEndConfirm(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3.5 py-2.5 rounded-xl cursor-pointer disabled:opacity-50"
              >
                <LuSquare className="text-xs" /> End Interview
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="w-9/10 container mx-auto px-4 py-8 pb-20">
        {isActive && currentQ ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
            {/* Left: AI Interviewer Panel + Voice/Transcript Controls */}
            <div className="lg:col-span-8 space-y-5">
              <AiInterviewerPanel
                question={currentQ}
                uiState={machine.uiState}
                interactionMode={machine.interactionMode}
                tts={machine.tts}
                autoSpeakEnabled={machine.autoSpeakEnabled}
                onToggleAutoSpeak={() => machine.setAutoSpeakEnabled((v) => !v)}
                onReplayQuestion={() => machine.speakCurrentQuestion(currentQ.text)}
                onStopSpeaking={machine.stopSpeaking}
              />

              {/* Voice Capture Bar (Shown in Voice Mode) */}
              {isVoiceMode && (
                <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-elevated space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      {machine.stt.isListening ? (
                        <button
                          type="button"
                          onClick={machine.stopVoiceCapture}
                          className="inline-flex items-center gap-2 bg-rose-700 text-[#FDFCF9] text-xs font-bold px-5 py-2.5 rounded-full hover:bg-rose-800 cursor-pointer shadow-sm"
                        >
                          <LuMicOff className="text-sm" /> Stop Microphone
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(micBlockedReason) || isBusy}
                          onClick={machine.startVoiceCapture}
                          className="inline-flex items-center gap-2 bg-[#111111] text-[#FDFCF9] text-xs font-bold px-5 py-2.5 rounded-full hover:bg-[#363636] disabled:opacity-45 cursor-pointer shadow-sm"
                        >
                          <LuMic className="text-sm" /> Start Answering by Voice
                        </button>
                      )}

                      <AudioActivityMeter
                        isListening={machine.stt.isListening}
                        audioLevel={machine.stt.audioLevel}
                      />
                    </div>

                    {!machine.stt.isSupported && (
                      <button
                        type="button"
                        onClick={() => machine.switchInteractionMode("text")}
                        className="text-xs font-semibold text-[#1C1C1C] underline cursor-pointer self-start sm:self-auto"
                      >
                        Switch to Text Mode
                      </button>
                    )}
                  </div>

                  {micBlockedReason && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
                      {micBlockedReason}
                    </p>
                  )}

                  {/* Live Interim Transcript Preview (Never Auto-Submitted) */}
                  {machine.stt.isListening && (
                    <div className="bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl px-4 py-3 text-xs neu-inset">
                      <span className="font-bold uppercase tracking-wider text-[#73716D] block mb-1">
                        Live Speech Preview (Confirm below before submitting)
                      </span>
                      <p className="text-[#363636] italic min-h-[20px]">
                        {machine.stt.interimTranscript || "Listening for speech..."}
                      </p>
                    </div>
                  )}

                  <p className="text-[11px] text-[#73716D] leading-relaxed">
                    {machine.stt.privacyNotice}
                  </p>
                </div>
              )}

              {/* Editable Final Transcript / Text Answer Form */}
              <form
                onSubmit={machine.submitCurrentAnswer}
                className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="candidate-answer-input"
                    className="text-xs font-bold uppercase tracking-wider text-[#363636]"
                  >
                    {isVoiceMode
                      ? "Confirmed & Editable Answer Transcript"
                      : "Your Written Response"}
                  </label>
                  <span className="text-[11px] text-[#73716D]">
                    {machine.answerDraft.length} / 8000
                  </span>
                </div>

                <textarea
                  id="candidate-answer-input"
                  rows={6}
                  value={machine.answerDraft}
                  onChange={(e) => machine.updateAnswerDraft(e.target.value)}
                  maxLength={8000}
                  disabled={isBusy}
                  placeholder={
                    isVoiceMode
                      ? "Speak your answer above or type/edit your transcript directly before confirming submission..."
                      : "Write your clear, structured response here. Mention architecture choices, edge cases, trade-offs, or examples..."
                  }
                  className="w-full p-4 text-sm text-[#1C1C1C] bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl neu-inset focus:outline-none focus:border-[#1C1C1C] resize-y disabled:opacity-60"
                />

                {machine.turnError && (
                  <div
                    role="alert"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-xs"
                  >
                    <div className="flex items-start gap-2">
                      <LuCircleAlert className="text-base shrink-0 mt-0.5" />
                      <span>{machine.turnError}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {isVoiceMode && (
                        <button
                          type="button"
                          onClick={() => machine.switchInteractionMode("text")}
                          className="font-semibold underline cursor-pointer"
                        >
                          Switch to Text Mode
                        </button>
                      )}
                      {machine.answerDraft.trim() && (
                        <button
                          type="button"
                          onClick={() => machine.submitCurrentAnswer()}
                          className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
                        >
                          <LuRefreshCw className="text-xs" /> Retry Submit
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={machine.skipCurrentQuestion}
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#363636] bg-[#EBEAE6] hover:bg-[#DFDDD7] border border-[#D8D6D0] px-4 py-2.5 rounded-full cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <LuSkipForward className="text-sm" /> Skip Question
                  </button>

                  <button
                    type="submit"
                    disabled={isBusy || !machine.answerDraft.trim()}
                    className="inline-flex items-center justify-center gap-2 bg-[#111111] text-[#FDFCF9] text-sm font-semibold px-6 py-2.5 rounded-full hover:bg-[#363636] disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    {isBusy ? <SpinnerLoader /> : <LuSend className="text-sm" />}
                    {isBusy
                      ? "Evaluating & Advancing..."
                      : isVoiceMode
                      ? "Confirm & Submit Transcript"
                      : "Submit Answer"}
                  </button>
                </div>
              </form>
            </div>

            {/* Right: Collapsible Question History */}
            <div className="lg:col-span-4">
              <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-elevated">
                <button
                  type="button"
                  aria-expanded={showHistoryPanel}
                  onClick={() => setShowHistoryPanel((v) => !v)}
                  className="w-full flex items-center justify-between pb-3 border-b border-[#D8D6D0] cursor-pointer text-left"
                >
                  <span className="text-sm font-bold text-[#1C1C1C] flex items-center gap-1.5">
                    <LuHistory className="text-base text-[#73716D]" aria-hidden="true" />
                    <span>Question History ({turns.length})</span>
                  </span>
                  <span className="text-xs font-semibold text-[#1C1C1C] underline underline-offset-2">
                    {showHistoryPanel ? "Hide" : "Show"}
                  </span>
                </button>

                {showHistoryPanel && (
                  <div className="pt-3">
                    {turns.length === 0 ? (
                      <p className="text-xs text-[#73716D] py-6 text-center">
                        Submitted and skipped questions appear here (preserved across refreshes).
                      </p>
                    ) : (
                      <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1 custom-scrollbar">
                        {turns.map((turn, idx) => (
                          <div
                            key={turn.questionId || idx}
                            className="p-3 rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#1C1C1C]">
                                Q{turn.index || idx + 1} · {turn.topic}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  turn.skipped
                                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                                    : "bg-[#FDFCF9] text-[#363636] border border-[#D8D6D0]"
                                }`}
                              >
                                {turn.skipped ? "Skipped" : "Submitted"}
                              </span>
                            </div>
                            <p className="text-[#1C1C1C] font-medium leading-snug">
                              {turn.questionText}
                            </p>
                            {!turn.skipped && turn.answerText && (
                              <p className="text-[#363636] line-clamp-3 border-l-2 border-[#C8BEB0] pl-2">
                                {turn.answerText}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Completed / Expired / Ended Scorecard */
          <div className="space-y-6">
            <div className="bg-[#1C1C1C] text-[#FDFCF9] rounded-2xl p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2 bg-[#363636] text-[#FDFCF9] px-3 py-1 rounded-full text-xs font-semibold">
                  <LuAward className="text-[#C8BEB0]" /> Performance Evaluation Report
                </div>
                <h2 className="text-2xl font-bold font-editorial">
                  {interview.status === "expired"
                    ? "Time Expired — Final Summary"
                    : interview.status === "ended_early"
                    ? "Session Ended — Final Summary"
                    : "Interview Completed"}
                </h2>
                <p className="text-sm text-[#C8BEB0] leading-relaxed">
                  {summary?.summary || "Evaluation completed."}
                </p>
              </div>

              <div className="bg-[#363636] border border-[#73716D]/40 rounded-2xl px-6 py-4 text-center shrink-0">
                <p className="text-[11px] uppercase tracking-wider text-[#C8BEB0] font-semibold">
                  Overall Score
                </p>
                <p className="text-4xl font-bold font-editorial mt-1">
                  {summary?.overallScore ?? 0}
                  <span className="text-lg text-[#C8BEB0]/70 font-sans">/100</span>
                </p>
                <p className="text-[11px] text-[#C8BEB0] mt-1">
                  {summary?.answeredCount ?? 0} answered · {summary?.skippedCount ?? 0} skipped
                </p>
              </div>
            </div>

            {/* Phase 7 Detailed Assessment Report CTA */}
            <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-elevated flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] text-[#1C1C1C] flex items-center justify-center shrink-0">
                  <LuFileText className="text-lg" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#1C1C1C]">
                      Full Rubric Assessment Report &amp; Learning Plan
                    </h3>
                    {reportStatus?.status && (
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          reportStatus.status === "completed"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : reportStatus.status === "failed"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : "bg-[#EBEAE6] text-[#363636] border border-[#D8D6D0]"
                        }`}
                      >
                        {reportStatus.status === "completed"
                          ? "Report Ready"
                          : reportStatus.status === "failed"
                          ? "Generation Failed"
                          : `${reportStatus.status} · ${reportStatus.processingProgress ?? 0}%`}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#73716D] mt-0.5">
                    Includes weighted criterion scoring, missing concepts, suggested improved answers, export, and print view.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/interview-report/${interviewId}`)}
                className="inline-flex items-center gap-2 text-xs font-semibold px-4 py-2.5 rounded-xl bg-[#111111] text-[#FDFCF9] hover:bg-[#363636] transition cursor-pointer shrink-0"
              >
                <LuFileText /> Open Detailed Report
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {RUBRIC_LABELS.map((item) => {
                const score = summary?.rubricAverages?.[item.key] ?? 0;
                return (
                  <div
                    key={item.key}
                    className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-4 neu-raised"
                  >
                    <p className="text-[11px] font-semibold text-[#73716D] min-h-[30px]">
                      {item.label}
                    </p>
                    <p className="text-2xl font-bold font-editorial text-[#1C1C1C] mt-1">{score}</p>
                    <div className="w-full bg-[#EBEAE6] h-1.5 rounded-full overflow-hidden mt-2">
                      <div className="bg-[#1C1C1C] h-full" style={{ width: `${score}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-elevated">
                <h3 className="text-sm font-bold text-[#1C1C1C] mb-3 flex items-center gap-1.5">
                  <LuCheck className="text-emerald-700" /> Key Strengths
                </h3>
                <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#363636]">
                  {(summary?.strengths || []).map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-elevated">
                <h3 className="text-sm font-bold text-[#1C1C1C] mb-3 flex items-center gap-1.5">
                  <LuCircleAlert className="text-[#363636]" /> Concrete Improvements
                </h3>
                <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#363636]">
                  {(summary?.improvements || []).map((imp, idx) => (
                    <li key={idx}>{imp}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-4">
              <h3 className="text-base font-bold font-editorial text-[#1C1C1C]">
                Turn-by-Turn Transcript &amp; Evidence-Based Feedback
              </h3>
              {turns.length === 0 ? (
                <p className="text-xs text-[#73716D]">No turns were recorded.</p>
              ) : (
                <div className="space-y-4">
                  {turns.map((turn, idx) => (
                    <div
                      key={turn.questionId || idx}
                      className="border border-[#D8D6D0] rounded-2xl p-4 bg-[#F5F4F0] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1C1C1C]">
                          Question {turn.index || idx + 1} · {turn.topic}
                          {turn.isFollowUp ? " (Follow-Up)" : ""}
                        </span>
                        {turn.skipped ? (
                          <span className="text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full">
                            Skipped
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold bg-[#111111] text-[#FDFCF9] px-2.5 py-0.5 rounded-full">
                            Turn Score: {turn.evaluation?.overallTurnScore ?? 0}/100
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-[#1C1C1C]">{turn.questionText}</p>

                      {!turn.skipped && (
                        <>
                          <div className="bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl p-3 text-xs text-[#363636] neu-inset">
                            <span className="font-bold text-[#1C1C1C] block mb-1">Your Answer:</span>
                            <p className="whitespace-pre-line">{turn.answerText}</p>
                          </div>

                          {turn.evaluation && (
                            <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-xl p-3 text-xs space-y-2">
                              <p className="text-[#363636]">
                                <span className="font-bold text-[#1C1C1C]">Feedback: </span>
                                {turn.evaluation.evidenceBasedFeedback}
                              </p>
                              {turn.evaluation.gaps?.length > 0 && (
                                <p className="text-[#73716D]">
                                  <span className="font-semibold text-[#1C1C1C]">Gaps noted: </span>
                                  {turn.evaluation.gaps.join(" · ")}
                                </p>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={showEndConfirm}
        onClose={() => setShowEndConfirm(false)}
        onConfirm={async () => {
          setShowEndConfirm(false);
          await machine.endCurrentInterview();
        }}
        title="End Mock Interview Early?"
        message="Ending now will finalize the interview cleanly and queue your detailed weighted assessment report from the answers submitted so far."
        confirmLabel="Yes, End & Score"
        cancelLabel="Continue Interview"
      />
    </DashboardLayout>
  );
};

export default MockInterviewSession;
