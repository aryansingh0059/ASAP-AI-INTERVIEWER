import React from "react";
import { LuTriangleAlert } from "react-icons/lu";

const DeleteAlertContent = ({
  content,
  onDelete,
  onCancel = null,
  confirmLabel = "Delete",
}) => {
  return (
    <div className="p-6 space-y-5">
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <LuTriangleAlert className="text-rose-700 text-base" />
        </div>
        <p className="text-sm text-[#73716D] leading-relaxed pt-1">{content}</p>
      </div>
      <div className="flex items-center justify-end gap-2.5">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-10 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          className="h-10 px-5 rounded-xl text-xs font-semibold text-[#FDFCF9] bg-rose-700 hover:bg-rose-800 cursor-pointer transition-colors"
          onClick={onDelete}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
};

export default DeleteAlertContent;
