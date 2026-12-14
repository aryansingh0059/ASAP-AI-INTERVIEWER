import React from "react";

const SkeletonLoader = () => {
  return (
    <div role="status" aria-label="Loading explanation" className="space-y-6 animate-pulse">
      <span className="sr-only">Loading explanation</span>
      <div className="space-y-4 max-w-3xl">
        <div className="h-6 bg-[#D8D6D0] rounded-md w-1/2" />
        <div className="space-y-2">
          <div className="h-3 bg-[#EBEAE6] rounded w-full" />
          <div className="h-3 bg-[#EBEAE6] rounded w-11/12" />
          <div className="h-3 bg-[#EBEAE6] rounded w-10/12" />
          <div className="h-3 bg-[#EBEAE6] rounded w-9/12" />
        </div>
        <div className="bg-[#EBEAE6] rounded-xl p-4 space-y-2">
          <div className="h-2.5 bg-[#D8D6D0] rounded w-3/4" />
          <div className="h-2.5 bg-[#D8D6D0] rounded w-2/3" />
          <div className="h-2.5 bg-[#D8D6D0] rounded w-1/2" />
        </div>
      </div>

      <div className="space-y-4 max-w-3xl">
        <div className="h-4 bg-[#D8D6D0] rounded-md w-1/2" />
        <div className="space-y-2">
          <div className="h-3 bg-[#EBEAE6] rounded w-full" />
          <div className="h-3 bg-[#EBEAE6] rounded w-11/12" />
          <div className="h-3 bg-[#EBEAE6] rounded w-10/12" />
        </div>
      </div>
    </div>
  );
};

export default SkeletonLoader;
