import React, { useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  LuChevronDown,
  LuLogOut,
  LuMail,
  LuMenu,
  LuMic,
  LuUser,
} from "react-icons/lu";
import { UserContext } from "../../context/userContext";

const Topbar = ({
  pageTitle = "Workspace",
  onOpenMobileMenu = null,
  onLogout,
  compact = false,
  backTo = null,
}) => {
  const { user } = useContext(UserContext);
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    setImgBroken(false);
  }, [user?.profileImageUrl]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      window.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  return (
    <header className="h-16 bg-[#FDFCF9]/95 backdrop-blur-sm border-b border-[#D8D6D0] px-4 sm:px-6 lg:px-8 sticky top-0 z-20 flex items-center justify-between gap-4 print:hidden">
      <div className="flex items-center gap-3 min-w-0">
        {!compact && onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden w-9 h-9 rounded-xl border border-[#D8D6D0] neu-raised text-[#1C1C1C] flex items-center justify-center cursor-pointer shrink-0"
          >
            <LuMenu className="text-lg" aria-hidden="true" />
          </button>
        )}

        {compact && backTo && (
          <Link
            to={backTo}
            className="text-xs font-semibold text-[#363636] hover:text-[#1C1C1C] px-3 py-1.5 rounded-xl border border-[#D8D6D0] neu-raised shrink-0"
          >
            ← Exit Room
          </Link>
        )}

        <div className="min-w-0">
          <p className="text-sm font-bold text-[#1C1C1C] truncate font-editorial">
            {pageTitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {!compact && (
          <Link
            to="/mock-interview/new"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] transition-colors"
          >
            <LuMic className="text-sm text-[#C8BEB0]" aria-hidden="true" />
            <span>Start AI Mock</span>
          </Link>
        )}

        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex items-center gap-2.5 h-10 pl-1.5 pr-2.5 rounded-xl border border-[#D8D6D0] neu-raised hover:bg-[#EBEAE6] transition-colors cursor-pointer"
          >
            {user?.profileImageUrl && !imgBroken ? (
              <img
                src={user.profileImageUrl}
                alt=""
                aria-hidden="true"
                onError={() => setImgBroken(true)}
                className="w-7 h-7 rounded-lg object-cover border border-[#D8D6D0]"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-lg bg-[#111111] text-[#FDFCF9] flex items-center justify-center text-xs font-bold"
              >
                {(user?.name || "U").charAt(0).toUpperCase()}
              </span>
            )}
            <span className="hidden sm:inline text-xs font-semibold text-[#1C1C1C] max-w-[120px] truncate">
              {user?.name || "Account"}
            </span>
            <span className="sr-only">Open account menu</span>
            <LuChevronDown className="text-xs text-[#5E5C58]" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#D8D6D0] neu-elevated py-2 z-30"
            >
              <div className="px-4 py-2 border-b border-[#D8D6D0]">
                <p className="text-xs font-bold text-[#1C1C1C] truncate">
                  {user?.name || "Candidate"}
                </p>
                {user?.email && (
                  <p className="text-[11px] text-[#5E5C58] truncate">{user.email}</p>
                )}
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  navigate("/account");
                }}
                className="w-full px-4 py-2 text-left text-xs font-semibold text-[#363636] hover:bg-[#EBEAE6] hover:text-[#1C1C1C] flex items-center gap-2.5 cursor-pointer"
              >
                <LuUser className="text-sm text-[#5E5C58]" aria-hidden="true" />
                <span>Account Profile</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  navigate("/contact");
                }}
                className="w-full px-4 py-2 text-left text-xs font-semibold text-[#363636] hover:bg-[#EBEAE6] hover:text-[#1C1C1C] flex items-center gap-2.5 cursor-pointer"
              >
                <LuMail className="text-sm text-[#5E5C58]" aria-hidden="true" />
                <span>Help &amp; Contact</span>
              </button>

              <div className="my-1 border-t border-[#D8D6D0]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout?.();
                }}
                className="w-full px-4 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
              >
                <LuLogOut className="text-sm" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Topbar;
