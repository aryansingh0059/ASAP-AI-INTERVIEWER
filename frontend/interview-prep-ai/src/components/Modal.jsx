import React, { useEffect, useId } from "react";
import { LuX } from "react-icons/lu";

const Modal = ({ children, isOpen, onClose, title, hideHeader }) => {
  const titleId = useId();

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
      className="fixed inset-0 z-50 flex justify-center items-center w-full h-full bg-[#1C1C1C]/45 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={!hideHeader && title ? titleId : undefined}
    >
      <div className="relative flex flex-col w-full max-w-lg max-h-[90vh] neu-elevated rounded-2xl overflow-hidden border border-[#D8D6D0]">
        {!hideHeader && (
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#D8D6D0] shrink-0 pr-12">
            <h3 id={titleId} className="text-base font-bold text-[#1C1C1C] font-editorial">
              {title}
            </h3>
          </div>
        )}

        <button
          type="button"
          aria-label="Close dialog"
          className="text-[#5E5C58] hover:bg-[#EBEAE6] hover:text-[#1C1C1C] rounded-xl text-sm w-8 h-8 flex justify-center items-center absolute top-3.5 right-3.5 cursor-pointer transition-colors"
          onClick={onClose}
        >
          <LuX className="text-base" aria-hidden="true" />
        </button>

        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Modal;
