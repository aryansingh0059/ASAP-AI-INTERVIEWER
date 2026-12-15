import React from "react";

const EmptyState = ({
  icon = null,
  title,
  description = "",
  action = null,
  className = "",
}) => {
  return (
    <div
      className={`neu-elevated border border-dashed border-[#D8D6D0] rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center justify-center ${className}`}
    >
      {icon && (
        <div
          className="w-12 h-12 rounded-2xl neu-inset border border-[#D8D6D0] text-[#363636] flex items-center justify-center mb-3"
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <h3 className="text-base font-bold text-[#1C1C1C] font-editorial">{title}</h3>
      {description && (
        <p className="text-xs text-[#5E5C58] mt-1.5 max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
};

export default EmptyState;
