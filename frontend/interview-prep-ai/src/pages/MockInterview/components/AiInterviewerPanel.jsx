import React, { useState } from "react";
import {
  LuCornerDownRight,
  LuRefreshCw,
  LuShieldCheck,
  LuSlidersHorizontal,
  LuVolume2,
  LuVolumeX,
} from "react-icons/lu";
import { INTERVIEW_STATES } from "../../../hooks/useVoiceInterviewMachine";

const STATE_BADGES = {
  [INTERVIEW_STATES.INITIALIZING]: {
    label: "Initializing",
    style: "bg-[#EBEAE6] text-[#363636] border border-[#D8D6D0]",
  },
  [INTERVIEW_STATES.AI_SPEAKING]: {
    label: "AI Speaking",
    style: "bg-[#111111] text-[#FDFCF9] border border-[#111111]",
  },
  [INTERVIEW_STATES.WAITING_FOR_CANDIDATE]: {
    label: "Waiting for Candidate",
    style: "bg-[#EBEAE6] text-[#1C1C1C] border border-[#D8D6D0]",
  },
  [INTERVIEW_STATES.LISTENING]: {
    label: "Listening (Mic Active)",
    style: "bg-rose-700 text-[#FDFCF9] border border-rose-700",
  },
  [INTERVIEW_STATES.TRANSCRIBING]: {
    label: "Transcribing Speech",
    style: "bg-rose-700 text-[#FDFCF9] border border-rose-700",
  },
  [INTERVIEW_STATES.REVIEWING_TRANSCRIPT]: {
    label: "Reviewing Transcript",
    style: "bg-[#363636] text-[#FDFCF9] border border-[#363636]",
  },
  [INTERVIEW_STATES.SUBMITTING_ANSWER]: {
    label: "Submitting Answer",
    style: "bg-[#363636] text-[#FDFCF9] border border-[#363636]",
  },
  [INTERVIEW_STATES.AI_EVALUATING]: {
    label: "AI Evaluating",
    style: "bg-[#111111] text-[#FDFCF9] border border-[#111111]",
  },
  [INTERVIEW_STATES.NEXT_QUESTION_READY]: {
    label: "Next Question Ready",
    style: "bg-[#EBEAE6] text-[#1C1C1C] border border-[#D8D6D0]",
  },
  [INTERVIEW_STATES.INTERVIEW_COMPLETED]: {
    label: "Interview Completed",
    style: "bg-emerald-50 text-emerald-800 border border-emerald-200",
  },
  [INTERVIEW_STATES.ERROR]: {
    label: "Action Required",
    style: "bg-rose-50 text-rose-700 border border-rose-200",
  },
};

const SPEECH_RATES = [0.85, 1.0, 1.15, 1.3];

/**
 * Monochromatic Soft UI AI Interviewer Orb reflecting real interview state.
 * Never fabricates audio activity or waveforms.
 */
const InterviewerOrb = ({ uiState }) => {
  const isSpeaking = uiState === INTERVIEW_STATES.AI_SPEAKING;
  const isListening =
    uiState === INTERVIEW_STATES.LISTENING || uiState === INTERVIEW_STATES.TRANSCRIBING;
  const isThinking =
    uiState === INTERVIEW_STATES.AI_EVALUATING ||
    uiState === INTERVIEW_STATES.SUBMITTING_ANSWER ||
    uiState === INTERVIEW_STATES.INITIALIZING;

  return (
    <div
      aria-hidden="true"
      className="relative w-14 h-14 rounded-full flex items-center justify-center shrink-0 select-none"
      style={{
        background: "linear-gradient(145deg, #FDFCF9 0%, #EBEAE6 100%)",
        boxShadow:
          "5px 5px 12px rgba(28, 28, 28, 0.1), -5px -5px 12px rgba(255, 255, 255, 0.9)",
      }}
    >
      {/* Outer state ring */}
      <span
        className={`absolute inset-1 rounded-full border transition-all duration-300 ${
          isThinking
            ? "border-[#D8D6D0] border-t-[#1C1C1C] border-r-[#1C1C1C] motion-safe:animate-spin"
            : isSpeaking
            ? "border-[#1C1C1C]/70 motion-safe:animate-ping opacity-35"
            : isListening
            ? "border-[#1C1C1C] scale-100"
            : "border-[#D8D6D0]"
        }`}
      />
      {/* Sculptural inner sphere */}
      <span
        className={`relative w-8 h-8 rounded-full transition-transform duration-300 flex items-center justify-center ${
          isSpeaking ? "scale-105" : isListening ? "scale-95" : "scale-100"
        }`}
        style={{
          background: isListening
            ? "radial-gradient(circle at 35% 32%, #4A4A48 0%, #1C1C1C 68%, #111111 100%)"
            : isSpeaking
            ? "radial-gradient(circle at 32% 30%, #363636 0%, #1C1C1C 65%, #111111 100%)"
            : "radial-gradient(circle at 35% 30%, #FDFCF9 0%, #C8BEB0 58%, #5E5C58 100%)",
          boxShadow:
            "inset 2px 2px 5px rgba(255,255,255,0.45), 2px 3px 6px rgba(0,0,0,0.16)",
        }}
      >
        <span
          className={`w-2 h-2 rounded-full transition-opacity ${
            isSpeaking || isListening ? "bg-[#FDFCF9] opacity-90" : "bg-[#1C1C1C]/65 opacity-75"
          }`}
        />
      </span>
    </div>
  );
};

const AiInterviewerPanel = ({
  question,
  uiState,
  interactionMode,
  tts,
  autoSpeakEnabled,
  onToggleAutoSpeak,
  onReplayQuestion,
  onStopSpeaking,
}) => {
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const badge = STATE_BADGES[uiState] || STATE_BADGES[INTERVIEW_STATES.WAITING_FOR_CANDIDATE];
  const isVoiceMode = interactionMode === "voice";

  return (
    <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <InterviewerOrb uiState={uiState} />

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold bg-[#111111] text-[#FDFCF9] px-3 py-1 rounded-full">
                Question {question?.index}
              </span>
              {question?.isFollowUp && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#EBEAE6] text-[#1C1C1C] border border-[#C8BEB0] px-2.5 py-1 rounded-full">
                  <LuCornerDownRight className="text-xs" aria-hidden="true" /> Adaptive Follow-Up
                </span>
              )}
              <span className="text-[11px] font-semibold text-[#363636] bg-[#EBEAE6] border border-[#D8D6D0] px-2.5 py-1 rounded-full">
                {question?.topic}
              </span>
            </div>
            <p className="text-[11px] text-[#5E5C58] font-medium">
              AI Interviewer · Conversational Prompt
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-testid="interview-ui-state"
            role="status"
            aria-live="polite"
            className={`text-[11px] font-bold px-3 py-1 rounded-full ${badge.style}`}
          >
            {badge.label}
          </span>
        </div>
      </div>

      <h2 className="text-lg md:text-xl font-semibold font-editorial text-[#1C1C1C] leading-relaxed">
        {question?.text}
      </h2>

      {/* Spoken Question Primary Bar + Collapsible Voice Settings */}
      <div className="pt-3.5 border-t border-[#D8D6D0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tts?.isSupported ? (
            <>
              {tts.isSpeaking ? (
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 px-3.5 py-1.5 rounded-xl cursor-pointer transition-colors"
                >
                  <LuVolumeX className="text-sm" aria-hidden="true" /> Stop Speaking
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onReplayQuestion}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[#EBEAE6] text-[#1C1C1C] border border-[#D8D6D0] hover:bg-[#DFDDD7] px-3.5 py-1.5 rounded-xl cursor-pointer transition-colors"
                >
                  <LuRefreshCw className="text-xs" aria-hidden="true" /> Replay Question
                </button>
              )}

              <button
                type="button"
                aria-expanded={showVoiceSettings}
                onClick={() => setShowVoiceSettings((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[#FDFCF9] text-[#363636] border border-[#D8D6D0] hover:bg-[#EBEAE6] px-3 py-1.5 rounded-xl cursor-pointer transition-colors"
              >
                <LuSlidersHorizontal className="text-xs" aria-hidden="true" />
                <span>Voice Settings</span>
              </button>
            </>
          ) : (
            <span className="text-[11px] text-[#5E5C58]">
              Speech playback unavailable in this browser (read question above).
            </span>
          )}
        </div>

        <span className="text-[11px] text-[#5E5C58] inline-flex items-center gap-1">
          <LuShieldCheck aria-hidden="true" /> Live Assessment (Answers Hidden)
        </span>
      </div>

      {tts?.isSupported && showVoiceSettings && (
        <div className="rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] p-3 flex flex-wrap items-center gap-2.5 neu-inset">
          {isVoiceMode && (
            <button
              type="button"
              aria-pressed={autoSpeakEnabled}
              onClick={onToggleAutoSpeak}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                autoSpeakEnabled
                  ? "bg-[#111111] text-[#FDFCF9] border-[#111111]"
                  : "bg-[#FDFCF9] text-[#363636] border-[#D8D6D0]"
              }`}
            >
              <LuVolume2 className="text-xs" aria-hidden="true" />
              Auto-Speak: {autoSpeakEnabled ? "On" : "Off"}
            </button>
          )}

          <select
            aria-label="Speech rate"
            value={tts.rate}
            onChange={(e) => tts.setRate(Number(e.target.value))}
            className="text-xs font-semibold bg-[#FDFCF9] border border-[#D8D6D0] rounded-lg px-2.5 py-1.5 text-[#1C1C1C] focus:outline-none focus:border-[#1C1C1C]"
          >
            {SPEECH_RATES.map((r) => (
              <option key={r} value={r}>
                {r}x speed
              </option>
            ))}
          </select>

          {tts.voices?.length > 0 && (
            <select
              aria-label="Interviewer voice"
              value={tts.selectedVoiceURI}
              onChange={(e) => tts.setSelectedVoiceURI(e.target.value)}
              className="max-w-[220px] truncate text-xs font-medium bg-[#FDFCF9] border border-[#D8D6D0] rounded-lg px-2.5 py-1.5 text-[#1C1C1C] focus:outline-none focus:border-[#1C1C1C]"
            >
              {tts.voices.slice(0, 20).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {tts?.error && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {tts.error.message}
        </p>
      )}
    </div>
  );
};

export default AiInterviewerPanel;
