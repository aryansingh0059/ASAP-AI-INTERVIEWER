import React, { useEffect, useRef } from "react";
import { LuX } from "react-icons/lu";

const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger", // "danger" | "primary"
  loading = false,
}) => {
  const cancelBtnRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    cancelBtnRef.current?.focus();
    const handleKey = (e) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1C1C]/45 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md neu-elevated border border-[#D8D6D0] rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3 id="confirm-dialog-title" className="text-base font-bold text-[#1C1C1C] font-editorial">
            {title}
          </h3>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#73716D] hover:bg-[#EBEAE6] hover:text-[#1C1C1C] cursor-pointer"
          >
            <LuX className="text-base" />
          </button>
        </div>

        <p className="text-sm text-[#73716D] leading-relaxed">{message}</p>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={loading}
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`h-10 px-4 rounded-xl text-xs font-semibold text-[#FDFCF9] cursor-pointer disabled:opacity-50 transition-colors ${
              tone === "danger"
                ? "bg-rose-700 hover:bg-rose-800"
                : "bg-[#111111] hover:bg-[#363636]"
            }`}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
