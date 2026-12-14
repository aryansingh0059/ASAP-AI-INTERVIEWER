import React from "react";
import { LuChevronLeft, LuChevronRight } from "react-icons/lu";

const Pagination = ({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}) => {
  if (totalPages <= 1) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#D8D6D0]">
      <p className="text-xs text-[#73716D]">
        Showing <span className="font-semibold text-[#1C1C1C]">{startItem}</span>–
        <span className="font-semibold text-[#1C1C1C]">{endItem}</span> of{" "}
        <span className="font-semibold text-[#1C1C1C]">{totalItems}</span>
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
          className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <LuChevronLeft className="text-sm" aria-hidden="true" />
          <span>Previous</span>
        </button>

        <span className="text-xs font-semibold text-[#363636] px-2">
          Page {currentPage} of {totalPages}
        </span>

        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
          className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <span>Next</span>
          <LuChevronRight className="text-sm" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export default Pagination;
