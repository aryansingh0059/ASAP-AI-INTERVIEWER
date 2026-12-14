import React from "react";
import {
  LuCircleAlert,
  LuCircleCheck,
  LuClock,
  LuLoader,
  LuMinus,
} from "react-icons/lu";

const STATUS_MAP = {
  completed: {
    label: "Completed",
    tone: "bg-emerald-50/70 text-emerald-800 border-emerald-200",
    icon: "check",
  },
  ready: {
    label: "Report Ready",
    tone: "bg-emerald-50/70 text-emerald-800 border-emerald-200",
    icon: "check",
  },
  in_progress: {
    label: "In Progress",
    tone: "bg-[#EBEAE6] text-[#1C1C1C] border-[#C8BEB0]",
    icon: "clock",
  },
  queued: {
    label: "Queued",
    tone: "bg-amber-50/70 text-amber-800 border-amber-200",
    icon: "spinner",
  },
  processing: {
    label: "Processing",
    tone: "bg-[#EBEAE6] text-[#1C1C1C] border-[#C8BEB0]",
    icon: "spinner",
  },
  report_processing: {
    label: "Report Processing",
    tone: "bg-[#EBEAE6] text-[#1C1C1C] border-[#C8BEB0]",
    icon: "spinner",
  },
  ended_early: {
    label: "Ended Early",
    tone: "bg-amber-50/70 text-amber-800 border-amber-200",
    icon: "alert",
  },
  expired: {
    label: "Expired",
    tone: "bg-rose-50/70 text-rose-800 border-rose-200",
    icon: "alert",
  },
  failed: {
    label: "Failed",
    tone: "bg-rose-50/70 text-rose-800 border-rose-200",
    icon: "alert",
  },
  report_failed: {
    label: "Report Failed",
    tone: "bg-rose-50/70 text-rose-800 border-rose-200",
    icon: "alert",
  },
  unavailable: {
    label: "Assessment Unavailable",
    tone: "bg-[#EBEAE6] text-[#73716D] border-[#D8D6D0]",
    icon: "minus",
  },
};

const renderIcon = (iconType) => {
  switch (iconType) {
    case "check":
      return <LuCircleCheck className="text-xs shrink-0" aria-hidden="true" />;
    case "spinner":
      return <LuLoader className="text-xs shrink-0 animate-spin" aria-hidden="true" />;
    case "clock":
      return <LuClock className="text-xs shrink-0" aria-hidden="true" />;
    case "alert":
      return <LuCircleAlert className="text-xs shrink-0" aria-hidden="true" />;
    default:
      return <LuMinus className="text-xs shrink-0" aria-hidden="true" />;
  }
};

const StatusBadge = ({ status, label = "", className = "" }) => {
  const key = String(status || "").toLowerCase();
  const cfg = STATUS_MAP[key] || {
    label: label || status || "Unknown",
    tone: "bg-[#EBEAE6] text-[#363636] border-[#D8D6D0]",
    icon: "minus",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${cfg.tone} ${className}`}
    >
      {renderIcon(cfg.icon)}
      <span>{label || cfg.label}</span>
    </span>
  );
};

export default StatusBadge;
