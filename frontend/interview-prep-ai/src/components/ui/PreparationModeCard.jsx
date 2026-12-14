import React from "react";
import { LuArrowRight, LuCheck } from "react-icons/lu";

const PreparationModeCard = ({
  icon,
  title,
  badgeLabel,
  description,
  highlights = [],
  actionLabel,
  onAction,
  secondaryAction = null,
  featured = false,
}) => {
  return (
    <div
      className={`rounded-2xl p-6 flex flex-col justify-between transition-all duration-150 ${
        featured
          ? "bg-[#1C1C1C] text-[#FDFCF9] border border-[#363636] shadow-lg"
          : "neu-elevated text-[#1C1C1C] border border-[#D8D6D0]"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              featured
                ? "bg-[#363636] text-[#FDFCF9] border-[#73716D]/40"
                : "neu-inset text-[#1C1C1C] border-[#D8D6D0]"
            }`}
            aria-hidden="true"
          >
            {icon}
          </span>
          {badgeLabel && (
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                featured
                  ? "bg-[#363636] text-[#C8BEB0] border-[#73716D]/40"
                  : "bg-[#EBEAE6] text-[#363636] border-[#D8D6D0]"
              }`}
            >
              {badgeLabel}
            </span>
          )}
        </div>

        <h3 className={`text-base font-bold font-editorial ${featured ? "text-[#FDFCF9]" : "text-[#1C1C1C]"}`}>
          {title}
        </h3>
        <p
          className={`text-xs mt-1.5 leading-relaxed ${
            featured ? "text-[#C8BEB0]" : "text-[#73716D]"
          }`}
        >
          {description}
        </p>

        {highlights.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {highlights.map((item, idx) => (
              <li
                key={idx}
                className={`flex items-start gap-2 text-xs ${
                  featured ? "text-[#EBEAE6]" : "text-[#363636]"
                }`}
              >
                <LuCheck
                  className={`shrink-0 mt-0.5 ${
                    featured ? "text-[#C8BEB0]" : "text-[#1C1C1C]"
                  }`}
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-6 flex items-center gap-2">
        <button
          type="button"
          onClick={onAction}
          className={`flex-1 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            featured
              ? "bg-[#FDFCF9] text-[#111111] hover:bg-[#EBEAE6]"
              : "bg-[#111111] text-[#FDFCF9] hover:bg-[#363636]"
          }`}
        >
          <span>{actionLabel}</span>
          <LuArrowRight className="text-sm" aria-hidden="true" />
        </button>
        {secondaryAction}
      </div>
    </div>
  );
};

export default PreparationModeCard;
