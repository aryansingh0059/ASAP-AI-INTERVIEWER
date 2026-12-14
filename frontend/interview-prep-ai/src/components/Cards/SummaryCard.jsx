import React from "react";
import {
  LuArrowRight,
  LuBookOpen,
  LuBrainCircuit,
  LuCalendar,
  LuClock,
  LuEye,
  LuFileText,
  LuRefreshCw,
  LuTrash2,
} from "react-icons/lu";
import { getInitials } from "../../utils/helper";
import StatusBadge from "../ui/StatusBadge";
import DropdownMenu from "../ui/DropdownMenu";

const SummaryCard = ({
  colors = { bgcolor: "#EBEAE6" },
  mode = "domain",
  interviewConfig = null,
  generationStatus = "completed",
  generationError = null,
  role,
  topicsToFocus,
  experience,
  questions,
  description,
  lastUpdated,
  onSelect,
  onDelete,
  onRetry = null,
}) => {
  const isFailed = generationStatus === "failed";
  const isPending = generationStatus === "queued" || generationStatus === "processing";
  const questionCount = Number(questions) || 0;
  const durationLabel = interviewConfig?.preferredDurationMinutes
    ? `${interviewConfig.preferredDurationMinutes} min pref`
    : null;

  const menuItems = [
    {
      label: isFailed ? "View Details" : "View Session",
      icon: <LuEye className="text-sm" />,
      onClick: onSelect,
    },
    ...(isFailed && onRetry
      ? [
          {
            label: "Retry Generation",
            icon: <LuRefreshCw className="text-sm" />,
            onClick: onRetry,
          },
        ]
      : []),
    {
      label: "Delete Session",
      icon: <LuTrash2 className="text-sm" />,
      danger: true,
      onClick: onDelete,
    },
  ];

  return (
    <article
      className={`neu-elevated border rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-150 ${
        isFailed
          ? "border-rose-300"
          : "border-[#D8D6D0] hover:border-[#C8BEB0]"
      }`}
    >
      {/* Top header */}
      <div
        className="px-5 py-4 border-b border-[#D8D6D0] flex items-start justify-between gap-3"
        style={{ background: colors?.bgcolor || "#EBEAE6" }}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="shrink-0 w-10 h-10 rounded-xl flex items-center justify-center neu-raised border border-[#D8D6D0]">
            <span className="text-xs font-bold text-[#1C1C1C]">
              {getInitials(role)}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                  mode === "resume"
                    ? "bg-[#1C1C1C] text-[#FDFCF9] border-[#1C1C1C]"
                    : "bg-[#F5F4F0] text-[#1C1C1C] border-[#D8D6D0]"
                }`}
              >
                {mode === "resume" ? (
                  <>
                    <LuFileText className="text-[10px]" aria-hidden="true" />
                    Resume Practice
                  </>
                ) : (
                  <>
                    <LuBrainCircuit className="text-[10px]" aria-hidden="true" />
                    Domain Practice
                  </>
                )}
              </span>

              <StatusBadge status={generationStatus || "completed"} />
            </div>

            <h3 className="text-sm font-bold text-[#1C1C1C] leading-snug truncate font-editorial">
              {role || "Untitled Role"}
            </h3>
            <p className="text-xs text-[#73716D] mt-0.5 line-clamp-1">
              {topicsToFocus || "General topics"}
            </p>
          </div>
        </div>

        <DropdownMenu
          items={menuItems}
          ariaLabel={`Actions for ${role || "practice session"}`}
        />
      </div>

      {/* Body */}
      <div className="px-5 py-4 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#363636]">
            {interviewConfig?.difficulty && (
              <span className="bg-[#EBEAE6] text-[#1C1C1C] px-2.5 py-0.5 rounded-full border border-[#D8D6D0]">
                {interviewConfig.difficulty}
              </span>
            )}
            <span className="inline-flex items-center gap-1 bg-[#F5F4F0] text-[#363636] px-2.5 py-0.5 rounded-full border border-[#D8D6D0]">
              {experience} {String(experience) === "1" ? "Yr" : "Yrs"} Exp
            </span>
            <span className="inline-flex items-center gap-1 bg-[#F5F4F0] text-[#363636] px-2.5 py-0.5 rounded-full border border-[#D8D6D0]">
              <LuBookOpen className="text-[11px]" aria-hidden="true" />
              {questionCount > 0 ? `${questionCount} Q&A` : "0 Q&A"}
            </span>
            {durationLabel && (
              <span className="inline-flex items-center gap-1 bg-[#F5F4F0] text-[#363636] px-2.5 py-0.5 rounded-full border border-[#D8D6D0]">
                <LuClock className="text-[11px]" aria-hidden="true" />
                {durationLabel}
              </span>
            )}
          </div>

          {isFailed ? (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {generationError?.message ||
                "Question generation encountered an error. Retry to finish preparing this session."}
            </div>
          ) : isPending ? (
            <div className="rounded-xl neu-inset border border-[#D8D6D0] p-3 text-xs text-[#363636]">
              Generating personalized questions in the background. Open session to track live progress.
            </div>
          ) : (
            <p className="text-xs text-[#73716D] line-clamp-2 leading-relaxed">
              {description || "Tailored technical questions and suggested answers ready for practice."}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-[#D8D6D0] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#73716D]">
            <LuCalendar className="text-xs" aria-hidden="true" />
            {lastUpdated || "Recently updated"}
          </span>

          {isFailed && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-rose-700 text-[#FDFCF9] text-xs font-semibold hover:bg-rose-800 transition-colors cursor-pointer"
            >
              <LuRefreshCw className="text-xs" aria-hidden="true" />
              <span>Retry Generation</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSelect}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] transition-colors cursor-pointer"
            >
              <span>{isPending ? "View Status" : "Continue Practice"}</span>
              <LuArrowRight className="text-xs" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export default SummaryCard;
