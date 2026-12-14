import React from "react";

const BAR_WEIGHTS = [0.45, 0.75, 1.0, 0.85, 0.6, 0.9, 0.5];

/**
 * Displays live microphone activity strictly driven by actual Web Audio
 * AnalyserNode RMS input levels (`0..100`).
 */
const AudioActivityMeter = ({ isListening = false, audioLevel = 0 }) => {
  const safeLevel = Math.max(0, Math.min(100, Number(audioLevel) || 0));

  return (
    <div
      className="flex items-center gap-3 bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl px-3 py-2 neu-inset"
      data-testid="audio-activity-meter"
      aria-label={isListening ? `Microphone active, audio level ${safeLevel}%` : "Microphone idle"}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={`w-2.5 h-2.5 rounded-full ${
            isListening ? "bg-rose-700 animate-pulse" : "bg-[#C8BEB0]"
          }`}
        />
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#363636]">
          {isListening ? "Mic Active" : "Mic Off"}
        </span>
      </div>

      <div className="flex items-end gap-1 h-5" aria-hidden="true">
        {BAR_WEIGHTS.map((weight, idx) => {
          const heightPct = isListening
            ? Math.max(16, Math.round(safeLevel * weight))
            : 14;
          return (
            <span
              key={idx}
              className={`w-1 rounded-full transition-all duration-75 ${
                isListening ? "bg-[#1C1C1C]" : "bg-[#C8BEB0]"
              }`}
              style={{ height: `${Math.min(100, heightPct)}%` }}
            />
          );
        })}
      </div>
    </div>
  );
};

export default AudioActivityMeter;
