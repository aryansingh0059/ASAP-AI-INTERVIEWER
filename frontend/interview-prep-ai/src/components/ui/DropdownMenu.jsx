import React, { useEffect, useRef, useState } from "react";
import { LuEllipsisVertical } from "react-icons/lu";

const DropdownMenu = ({
  items = [],
  ariaLabel = "More actions",
  align = "right",
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!items || items.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="relative inline-block"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="w-8 h-8 rounded-lg border border-[#D8D6D0] neu-raised text-[#363636] hover:text-[#1C1C1C] hover:bg-[#EBEAE6] flex items-center justify-center cursor-pointer transition-colors"
      >
        <LuEllipsisVertical className="text-sm" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-30 mt-1.5 w-48 rounded-xl border border-[#D8D6D0] neu-elevated py-1.5 ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          {items.map((item, idx) => (
            <button
              key={`${item.label}-${idx}`}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                item.onClick?.();
              }}
              className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                item.danger
                  ? "text-rose-700 hover:bg-rose-50"
                  : "text-[#363636] hover:bg-[#EBEAE6] hover:text-[#1C1C1C]"
              }`}
            >
              {item.icon && <span className="shrink-0" aria-hidden="true">{item.icon}</span>}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default DropdownMenu;
