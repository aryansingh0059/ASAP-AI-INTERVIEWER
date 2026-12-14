import React from "react";

const LoadingSkeleton = ({ rows = 3, variant = "cards", label = "Loading content" }) => {
  if (variant === "page") {
    return (
      <div role="status" aria-label={label} className="space-y-6 animate-pulse">
        <span className="sr-only">{label}</span>
        <div className="h-8 w-56 bg-[#D8D6D0] rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-4">
              <div className="h-3 w-24 bg-[#EBEAE6] rounded" />
              <div className="h-7 w-16 bg-[#D8D6D0] rounded mt-3" />
            </div>
          ))}
        </div>
        <div className="h-64 bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 space-y-3">
          <div className="h-4 w-48 bg-[#D8D6D0] rounded" />
          <div className="h-3 w-full bg-[#EBEAE6] rounded" />
          <div className="h-3 w-5/6 bg-[#EBEAE6] rounded" />
          <div className="h-3 w-4/6 bg-[#EBEAE6] rounded" />
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label={label}
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EBEAE6] shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-2/3 bg-[#D8D6D0] rounded" />
              <div className="h-3 w-1/2 bg-[#EBEAE6] rounded" />
            </div>
          </div>
          <div className="h-3 w-full bg-[#EBEAE6] rounded" />
          <div className="h-3 w-3/4 bg-[#EBEAE6] rounded" />
        </div>
      ))}
    </div>
  );
};

export default LoadingSkeleton;
