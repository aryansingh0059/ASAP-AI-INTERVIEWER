import React from "react";

const TopicBarChart = ({ topics = [] }) => {
  if (!topics || topics.length === 0) return null;

  return (
    <div className="space-y-4" role="list" aria-label="Topic performance scores">
      {topics.map((tp) => {
        const hasAnswered = Number(tp.answeredCount || 0) > 0;
        const score = hasAnswered
          ? Math.max(0, Math.min(100, Math.round(Number(tp.averageScore) || 0)))
          : null;

        return (
          <div key={tp.topic} role="listitem" className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0 flex items-center gap-2">
                <span className="font-semibold text-[#1C1C1C] truncate">{tp.topic}</span>
                <span className="text-[11px] text-[#5E5C58] shrink-0">
                  {tp.answeredCount}/{tp.questionsAsked} answered
                </span>
              </div>
              <span className="font-bold text-[#1C1C1C] shrink-0">
                {score === null ? "No answers scored" : `${score}/100`}
              </span>
            </div>

            <div className="w-full h-2.5 neu-inset rounded-full overflow-hidden border border-[#D8D6D0]">
              {score !== null && (
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, score)}%`,
                    backgroundColor:
                      score >= 75 ? "#1C1C1C" : score >= 50 ? "#525252" : "#5E5C58",
                  }}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default TopicBarChart;
