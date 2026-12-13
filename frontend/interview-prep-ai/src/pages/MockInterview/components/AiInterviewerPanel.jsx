import React from "react";
import {
  LuBot,
  LuCornerDownRight,
  LuRefreshCw,
  LuShieldCheck,
  LuVolume2,
  LuVolumeX,
} from "react-icons/lu";
import { INTERVIEW_STATES } from "../../../hooks/useVoiceInterviewMachine";

const STATE_BADGES = {
  [INTERVIEW_STATES.INITIALIZING]: { label: "Initializing", style: "bg-gray-100 text-gray-700" },
  [INTERVIEW_STATES.AI_SPEAKING]: { label: "AI Speaking", style: "bg-black text-white" },
  [INTERVIEW_STATES.WAITING_FOR_CANDIDATE]: { label: "Waiting for Candidate", style: "bg-gray-100 text-gray-800" },
  [INTERVIEW_STATES.LISTENING]: { label: "Listening (Mic Active)", style: "bg-rose-600 text-white" },
  [INTERVIEW_STATES.TRANSCRIBING]: { label: "Transcribing Speech", style: "bg-rose-600 text-white" },
  [INTERVIEW_STATES.REVIEWING_TRANSCRIPT]: { label: "Reviewing Transcript", style: "bg-gray-900 text-white" },
  [INTERVIEW_STATES.SUBMITTING_ANSWER]: { label: "Submitting Answer", style: "bg-black text-white" },
  [INTERVIEW_STATES.AI_EVALUATING]: { label: "AI Evaluating", style: "bg-black text-white" },
  [INTERVIEW_STATES.NEXT_QUESTION_READY]: { label: "Next Question Ready", style: "bg-gray-100 text-black" },
  [INTERVIEW_STATES.INTERVIEW_COMPLETED]: { label: "Interview Completed", style: "bg-emerald-50 text-emerald-700" },
  [INTERVIEW_STATES.ERROR]: { label: "Action Required", style: "bg-rose-50 text-rose-700 border border-rose-200" },
};

const SPEECH_RATES = [0.85, 1.0, 1.15, 1.3];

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
  const badge = STATE_BADGES[uiState] || STATE_BADGES[INTERVIEW_STATES.WAITING_FOR_CANDIDATE];
  const isVoiceMode = interactionMode === "voice";

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-black text-white flex items-center justify-center shrink-0">
            <LuBot className="text-base" />
          </span>
          <span className="text-xs font-bold bg-black text-white px-3 py-1 rounded-full">
            Question {question?.index}
          </span>
          {question?.isFollowUp && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-gray-100 text-black border border-gray-200 px-2.5 py-1 rounded-full">
              <LuCornerDownRight className="text-xs" /> Adaptive Follow-Up
            </span>
          )}
          <span className="text-[11px] font-semibold text-gray-600 bg-gray-50 border border-gray-200 px-2.5 py-1 rounded-full">
            {question?.topic}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-testid="interview-ui-state"
            className={`text-[11px] font-bold px-3 py-1 rounded-full ${badge.style}`}
          >
            {badge.label}
          </span>
        </div>
      </div>

      <h2 className="text-lg md:text-xl font-semibold text-gray-900 leading-relaxed">
        {question?.text}
      </h2>

      {/* Spoken Question Controls */}
      <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tts?.isSupported ? (
            <>
              {tts.isSpeaking ? (
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 px-3.5 py-1.5 rounded-full cursor-pointer"
                >
                  <LuVolumeX className="text-sm" /> Stop Speaking
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onReplayQuestion}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-gray-100 text-black border border-gray-200 hover:bg-gray-200 px-3.5 py-1.5 rounded-full cursor-pointer"
                >
                  <LuRefreshCw className="text-xs" /> Replay Question
                </button>
              )}

              {isVoiceMode && (
                <button
                  type="button"
                  onClick={onToggleAutoSpeak}
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-full border cursor-pointer ${
                    autoSpeakEnabled
                      ? "bg-black text-white border-black"
                      : "bg-white text-gray-600 border-gray-200"
                  }`}
                >
                  <LuVolume2 className="text-xs" />
                  Auto-Speak: {autoSpeakEnabled ? "On" : "Off"}
                </button>
              )}

              <select
                aria-label="Speech rate"
                value={tts.rate}
                onChange={(e) => tts.setRate(Number(e.target.value))}
                className="text-[11px] font-semibold bg-white border border-gray-200 rounded-full px-2.5 py-1.5 text-gray-700 focus:outline-none focus:border-black"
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
                  className="max-w-[180px] truncate text-[11px] font-medium bg-white border border-gray-200 rounded-full px-2.5 py-1.5 text-gray-700 focus:outline-none focus:border-black"
                >
                  {tts.voices.slice(0, 20).map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              )}
            </>
          ) : (
            <span className="text-[11px] text-gray-500">
              Speech playback unavailable in this browser (read question above).
            </span>
          )}
        </div>

        <span className="text-[11px] text-gray-400 inline-flex items-center gap-1">
          <LuShieldCheck /> Live Assessment (Answers Hidden)
        </span>
      </div>

      {tts?.error && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {tts.error.message}
        </p>
      )}
    </div>
  );
};

export default AiInterviewerPanel;
