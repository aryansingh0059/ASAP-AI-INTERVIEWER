import React, { useEffect, useId } from "react";
import { LuX } from "react-icons/lu";

const Drawer = ({ isOpen, onClose, title, children }) => {
  const labelId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#1C1C1C]/30 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        className="h-full w-full sm:w-[440px] lg:w-[520px] max-w-full bg-[#FDFCF9] border-l border-[#D8D6D0] shadow-2xl flex flex-col"
      >
        <div className="h-16 px-5 border-b border-[#D8D6D0] flex items-center justify-between gap-3 shrink-0 bg-[#F5F4F0]">
          <h2 id={labelId} className="text-base font-bold text-[#1C1C1C] truncate font-editorial">
            {title || "Concept Explanation"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation drawer"
            className="text-[#73716D] hover:bg-[#EBEAE6] hover:text-[#1C1C1C] rounded-xl w-8 h-8 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <LuX className="text-lg" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-sm text-[#363636] custom-scrollbar">
          {children}
        </div>
      </aside>
    </div>
  );
};

export default Drawer;
