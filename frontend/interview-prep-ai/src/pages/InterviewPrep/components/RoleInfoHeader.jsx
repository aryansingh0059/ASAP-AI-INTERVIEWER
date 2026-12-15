import React from "react";
import {
  LuArrowLeft,
  LuBookOpen,
  LuBrainCircuit,
  LuCalendar,
  LuClock,
  LuFileText,
  LuGlobe,
} from "react-icons/lu";
import { useNavigate } from "react-router-dom";

const RoleInfoHeader = ({
  role,
  topicsToFocus,
  experience,
  questions,
  description,
  lastUpdated,
  mode = "domain",
  interviewConfig = null,
  resumeSnapshot = null,
}) => {
  const navigate = useNavigate();

  return (
    <div className="bg-[#FDFCF9] border-b border-[#D8D6D0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <button
          type="button"
          onClick={() => navigate("/sessions")}
          className="inline-flex items-center gap-1.5 text-xs text-[#5E5C58] hover:text-[#1C1C1C] font-semibold mb-4 transition-colors cursor-pointer"
        >
          <LuArrowLeft className="text-sm" aria-hidden="true" />
          Back to Practice Sessions
        </button>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#1C1C1C] tracking-tight font-editorial">
              {role}
            </h1>
            {mode === "resume" && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#1C1C1C] text-[#FDFCF9] px-2.5 py-0.5 rounded-full">
                <LuFileText className="text-[11px]" aria-hidden="true" />
                Resume Practice
              </span>
            )}
          </div>
          <p className="text-sm text-[#5E5C58] max-w-2xl leading-relaxed">{topicsToFocus}</p>
          {mode === "resume" && description && (
            <p className="text-xs text-[#5E5C58]">{description}</p>
          )}
          {mode === "resume" && resumeSnapshot?.fileName && (
            <p className="text-xs text-[#5E5C58]">
              Source Resume:{" "}
              <span className="font-semibold text-[#1C1C1C]">{resumeSnapshot.fileName}</span>
              {resumeSnapshot.resumeDeleted ? " (original file deleted)" : ""}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-4">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#FDFCF9] bg-[#111111] px-3 py-1 rounded-full">
            <LuBrainCircuit className="text-[11px]" aria-hidden="true" />
            {experience} {String(experience) === "1" ? "Year" : "Years"} Exp
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1C1C1C] bg-[#EBEAE6] border border-[#D8D6D0] px-3 py-1 rounded-full">
            <LuBookOpen className="text-[11px]" aria-hidden="true" />
            {questions} Q&amp;A
          </span>
          {mode === "resume" && interviewConfig?.interviewType && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1C1C1C] bg-[#F5F4F0] border border-[#D8D6D0] px-3 py-1 rounded-full">
              {interviewConfig.interviewType} · {interviewConfig.difficulty || "Intermediate"}
            </span>
          )}
          {mode === "resume" && interviewConfig?.preferredDurationMinutes && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5E5C58] bg-[#F5F4F0] border border-[#D8D6D0] px-3 py-1 rounded-full">
              <LuClock className="text-[11px]" aria-hidden="true" />
              {interviewConfig.preferredDurationMinutes} min study pref
            </span>
          )}
          {mode === "resume" && interviewConfig?.language && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5E5C58] bg-[#F5F4F0] border border-[#D8D6D0] px-3 py-1 rounded-full">
              <LuGlobe className="text-[11px]" aria-hidden="true" />
              {interviewConfig.language}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5E5C58] bg-[#F5F4F0] border border-[#D8D6D0] px-3 py-1 rounded-full">
            <LuCalendar className="text-[11px]" aria-hidden="true" />
            Updated {lastUpdated}
          </span>
        </div>
      </div>
    </div>
  );
};

export default RoleInfoHeader;
