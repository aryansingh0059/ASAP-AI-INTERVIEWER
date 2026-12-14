import React, { useState } from "react";
import moment from "moment";
import { LuInfo } from "react-icons/lu";

const ScoreTrendChart = ({ points = [], onPointSelect = null }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!points || points.length === 0) {
    return null;
  }

  // Never fabricate a progression trend when only 1 assessment exists
  if (points.length === 1) {
    const pt = points[0];
    return (
      <div className="rounded-xl border border-[#D8D6D0] bg-[#EBEAE6] p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#73716D]">Single Assessment Recorded</p>
            <p className="text-sm font-bold text-[#1C1C1C] mt-0.5">
              {pt.targetRole} · {moment(pt.completedAt).format("MMM D, YYYY")}
            </p>
          </div>
          <span className="text-xl font-bold text-[#1C1C1C] px-3 py-1 rounded-xl bg-[#FDFCF9] border border-[#D8D6D0]">
            {pt.overallScore}/100
          </span>
        </div>
        <p className="text-xs text-[#73716D] flex items-center gap-1.5">
          <LuInfo className="shrink-0 text-[#73716D]" aria-hidden="true" />
          Complete at least 2 finalized assessments using this same rubric version to plot a score trend line.
        </p>
      </div>
    );
  }

  const width = 640;
  const height = 225;
  const padLeft = 40;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const coords = points.map((pt, i) => {
    const x =
      points.length === 1
        ? padLeft + innerW / 2
        : padLeft + (i / (points.length - 1)) * innerW;
    const clampedScore = Math.max(0, Math.min(100, Number(pt.overallScore) || 0));
    const answeredScore = Math.max(
      0,
      Math.min(100, Number(pt.answeredAverageScore ?? clampedScore) || 0)
    );
    const y = padTop + ((100 - clampedScore) / 100) * innerH;
    const yAnswered = padTop + ((100 - answeredScore) / 100) * innerH;
    return { ...pt, x, y, yAnswered, clampedScore, answeredScore, idx: i };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const answeredPath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.yAnswered.toFixed(1)}`)
    .join(" ");

  const hasAnsweredSeries = coords.some((c) => c.answeredScore !== c.clampedScore);
  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#73716D] bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl px-3.5 py-2">
        <span>
          <strong className="text-[#1C1C1C]">{activePoint.targetRole}</strong> ·{" "}
          {moment(activePoint.completedAt).format("MMM D, YYYY")}
        </span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1C1C1C]">
            <span className="w-3 h-0.5 bg-[#1C1C1C] inline-block" aria-hidden="true" />
            Overall: {activePoint.clampedScore}/100
          </span>
          {hasAnsweredSeries && (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#73716D]">
              <span className="w-3 h-0 border-t-2 border-dashed border-[#73716D] inline-block" aria-hidden="true" />
              Answered Avg: {activePoint.answeredScore}/100
            </span>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[320px] h-auto"
          role="img"
          aria-label="Monochromatic chronological assessment score trend chart"
        >
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = padTop + ((100 - tick) / 100) * innerH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#D8D6D0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#73716D"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {hasAnsweredSeries && (
            <path
              d={answeredPath}
              fill="none"
              stroke="#73716D"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          )}

          <path
            d={linePath}
            fill="none"
            stroke="#1C1C1C"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {coords.map((pt) => {
            const isHighlighted = hoveredIdx === pt.idx;
            return (
              <g key={pt.reportId || pt.idx}>
                {hasAnsweredSeries && pt.answeredScore !== pt.clampedScore && (
                  <circle
                    cx={pt.x}
                    cy={pt.yAnswered}
                    r="3.5"
                    fill="#FDFCF9"
                    stroke="#73716D"
                    strokeWidth="2"
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHighlighted ? 6 : 4.5}
                  fill={isHighlighted ? "#363636" : "#1C1C1C"}
                  stroke="#FDFCF9"
                  strokeWidth="2"
                  className={onPointSelect ? "cursor-pointer" : ""}
                  onMouseEnter={() => setHoveredIdx(pt.idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onPointSelect?.(pt)}
                >
                  <title>{`${pt.targetRole} (${moment(pt.completedAt).format("MMM D")}): Overall ${pt.clampedScore}/100`}</title>
                </circle>
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="#73716D"
                >
                  {moment(pt.completedAt).format("MMM D")}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export default ScoreTrendChart;
