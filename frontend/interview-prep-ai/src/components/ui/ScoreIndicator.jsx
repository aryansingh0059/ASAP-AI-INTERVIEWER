import React from "react";

const ScoreIndicator = ({
  score = null,
  kind = "final", // "final" | "preliminary"
  size = "sm", // "sm" | "md"
}) => {
  const hasValidNumericScore = typeof score === "number" && Number.isFinite(score);

  if (!hasValidNumericScore) {
    return (
      <span className="inline-flex items-center text-xs font-medium text-[#5E5C58]">
        {kind === "preliminary" ? "No score yet" : "Pending assessment"}
      </span>
    );
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const isFinal = kind === "final";

  return (
    <div className="inline-flex items-center gap-2">
      <span
        className={`inline-flex items-center font-bold border rounded-lg ${
          isFinal
            ? "bg-[#1C1C1C] text-[#FDFCF9] border-[#1C1C1C]"
            : "bg-[#EBEAE6] text-[#1C1C1C] border-[#D8D6D0]"
        } ${size === "md" ? "text-sm px-3 py-1" : "text-xs px-2.5 py-0.5"}`}
      >
        {clamped}/100
      </span>
      <span className="text-[11px] font-medium text-[#5E5C58]">
        {isFinal ? "Final Assessment" : "Preliminary"}
      </span>
    </div>
  );
};

export default ScoreIndicator;
