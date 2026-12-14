import React from "react";
import { LuRefreshCw, LuTriangleAlert } from "react-icons/lu";

const ErrorState = ({
  title = "Unable to load data",
  message = "Something went wrong while fetching your data. Please try again.",
  onRetry = null,
  retryLabel = "Try Again",
  className = "",
}) => {
  return (
    <div
      role="alert"
      className={`neu-elevated border border-rose-300 rounded-2xl p-6 sm:p-8 text-center flex flex-col items-center justify-center ${className}`}
    >
      <div
        className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mb-3"
        aria-hidden="true"
      >
        <LuTriangleAlert className="text-xl" />
      </div>
      <h3 className="text-base font-bold text-[#1C1C1C] font-editorial">{title}</h3>
      <p className="text-xs text-[#73716D] mt-1.5 max-w-md leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] transition-colors cursor-pointer"
        >
          <LuRefreshCw className="text-sm" aria-hidden="true" />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
};

export default ErrorState;
