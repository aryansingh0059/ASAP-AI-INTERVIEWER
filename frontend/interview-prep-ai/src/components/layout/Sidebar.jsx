import React from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LuAward,
  LuBookOpen,
  LuChevronLeft,
  LuChevronRight,
  LuFileText,
  LuFolderKanban,
  LuHistory,
  LuLayoutDashboard,
  LuLogOut,
  LuMail,
  LuMic,
  LuSparkles,
  LuUser,
  LuX,
} from "react-icons/lu";
import LOGO from "../../assets/logo.svg";

const NAV_GROUPS = [
  {
    label: "WORKSPACE",
    items: [
      { to: "/dashboard", label: "Overview", icon: LuLayoutDashboard },
      { to: "/domain-practice", label: "Domain Practice", icon: LuBookOpen },
      { to: "/resume-prep/new", label: "Resume Practice", icon: LuSparkles },
      { to: "/mock-interview/new", label: "AI Mock Interview", icon: LuMic },
    ],
  },
  {
    label: "MY ACTIVITY",
    items: [
      { to: "/resumes", label: "My Resumes", icon: LuFileText },
      { to: "/sessions", label: "Practice Sessions", icon: LuFolderKanban },
      { to: "/interviews", label: "Interview History", icon: LuHistory },
      { to: "/analytics", label: "Performance Analytics", icon: LuAward },
    ],
  },
  {
    label: "ACCOUNT",
    items: [
      { to: "/account", label: "Account Profile", icon: LuUser },
      { to: "/contact", label: "Help & Contact", icon: LuMail },
    ],
  },
];

const SidebarContent = ({
  collapsed = false,
  onToggleCollapse = null,
  onCloseMobile = null,
  onLogout,
  isMobile = false,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const isRouteActive = (to) => {
    if (to === "/dashboard") return location.pathname === "/dashboard";
    if (to === "/sessions") {
      return (
        location.pathname === "/sessions" ||
        location.pathname.startsWith("/interview-prep/")
      );
    }
    if (to === "/interviews") {
      return (
        location.pathname === "/interviews" ||
        location.pathname.startsWith("/interview-report/")
      );
    }
    if (to === "/mock-interview/new") {
      return (
        location.pathname === "/mock-interview/new" ||
        location.pathname.startsWith("/mock-interview/")
      );
    }
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  return (
    <div className="flex flex-col h-full bg-[#EBEAE6] border-r border-[#D8D6D0] select-none">
      {/* Brand header */}
      <div
        className={`h-16 px-4 border-b border-[#D8D6D0] flex items-center shrink-0 ${
          collapsed && !isMobile ? "justify-center" : "justify-between"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            navigate("/dashboard");
            onCloseMobile?.();
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
          title="ASAP AI Interviewer Overview"
        >
          <span className="w-8 h-8 rounded-xl bg-[#FDFCF9] border border-[#D8D6D0] flex items-center justify-center shrink-0 neu-raised">
            <img
              src={LOGO}
              alt="ASAP AI Interviewer"
              className="w-5 h-5"
            />
          </span>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <span className="block text-sm font-bold tracking-tight text-[#1C1C1C] truncate font-editorial">
                ASAP AI
              </span>
              <span className="block text-[11px] font-medium text-[#5E5C58] truncate">
                Interview Studio
              </span>
            </div>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#363636] hover:bg-[#FDFCF9] cursor-pointer"
          >
            <LuX className="text-lg" />
          </button>
        ) : (
          onToggleCollapse &&
          !collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5E5C58] hover:bg-[#FDFCF9] hover:text-[#1C1C1C] cursor-pointer transition-colors"
            >
              <LuChevronLeft className="text-base" />
            </button>
          )
        )}
      </div>

      {/* Expand button when collapsed */}
      {!isMobile && collapsed && onToggleCollapse && (
        <div className="px-3 pt-3 flex justify-center">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="w-10 h-9 rounded-xl border border-[#D8D6D0] neu-elevated flex items-center justify-center text-[#363636] hover:text-[#1C1C1C] cursor-pointer"
          >
            <LuChevronRight className="text-base" />
          </button>
        </div>
      )}

      {/* Navigation groups */}
      <nav
        aria-label="Primary Workspace Navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-6 custom-scrollbar"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <p className="px-3 mb-2 text-[10px] font-semibold tracking-widest uppercase text-[#5E5C58]">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item.to);
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={() => onCloseMobile?.()}
                      aria-current={active ? "page" : undefined}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={`flex items-center gap-3 rounded-xl text-xs font-semibold transition-all ${
                        collapsed && !isMobile
                          ? "justify-center px-2 py-2.5"
                          : "px-3 py-2.5"
                      } ${
                        active
                          ? "bg-[#111111] text-[#FDFCF9] shadow-sm"
                          : "text-[#363636] hover:bg-[#F5F4F0] hover:text-[#1C1C1C]"
                      }`}
                    >
                      <Icon
                        className={`text-base shrink-0 ${
                          active ? "text-[#C8BEB0]" : "text-[#5E5C58]"
                        }`}
                        aria-hidden="true"
                      />
                      {(!collapsed || isMobile) && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Logout footer */}
      <div className="p-3 border-t border-[#D8D6D0] shrink-0">
        <button
          type="button"
          onClick={onLogout}
          title={collapsed && !isMobile ? "Logout" : undefined}
          className={`w-full flex items-center gap-3 rounded-xl text-xs font-semibold text-[#363636] hover:bg-[#F5F4F0] hover:text-rose-700 transition-colors cursor-pointer ${
            collapsed && !isMobile ? "justify-center px-2 py-2.5" : "px-3 py-2.5"
          }`}
        >
          <LuLogOut className="text-base shrink-0" aria-hidden="true" />
          {(!collapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );
};

const Sidebar = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
}) => {
  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 sticky top-0 h-screen z-30 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <SidebarContent
          collapsed={collapsed}
          onToggleCollapse={onToggleCollapse}
          onLogout={onLogout}
        />
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-[#1C1C1C]/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[82vw] h-full z-10">
            <SidebarContent
              isMobile
              onCloseMobile={onCloseMobile}
              onLogout={() => {
                onCloseMobile?.();
                onLogout();
              }}
            />
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
