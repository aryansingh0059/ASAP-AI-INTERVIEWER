import React from "react";

const StatCard = ({
  label,
  value,
  hint = "",
  icon = null,
  className = "",
}) => {
  return (
    <div
      className={`neu-elevated border border-[#D8D6D0] rounded-2xl p-5 transition-colors hover:border-[#C8BEB0] ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#5E5C58] truncate">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#1C1C1C] font-editorial">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-[#5E5C58] truncate">{hint}</p>}
        </div>
        {icon && (
          <div
            className="w-10 h-10 rounded-xl neu-inset border border-[#D8D6D0] text-[#1C1C1C] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
};

export default StatCard;
