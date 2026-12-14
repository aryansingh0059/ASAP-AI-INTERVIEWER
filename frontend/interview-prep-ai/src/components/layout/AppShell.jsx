import React, { useContext, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { UserContext } from "../../context/userContext";

const ROUTE_TITLES = [
  { match: "/dashboard", title: "Overview" },
  { match: "/domain-practice", title: "Domain & Stack Practice" },
  { match: "/resume-prep/new", title: "Resume-Based Practice" },
  { match: "/mock-interview/new", title: "AI Mock Interview Setup" },
  { match: "/mock-interview/", title: "Interactive AI Interview Room" },
  { match: "/interview-prep/", title: "Practice Workspace" },
  { match: "/resumes", title: "My Resumes" },
  { match: "/sessions", title: "Practice Sessions" },
  { match: "/interviews", title: "Interview History" },
  { match: "/interview-report/", title: "Assessment Report" },
  { match: "/analytics", title: "Performance Analytics" },
  { match: "/account", title: "Account Profile" },
  { match: "/contact", title: "Help & Contact" },
];

const COLLAPSED_STORAGE_KEY = "asap.sidebar.collapsed";

const resolveTitle = (pathname, explicitTitle) => {
  if (explicitTitle) return explicitTitle;
  const hit = ROUTE_TITLES.find((r) =>
    r.match.endsWith("/") ? pathname.startsWith(r.match) : pathname === r.match
  );
  return hit?.title || "ASAP AI Interviewer";
};

const AppShell = ({
  children,
  pageTitle = "",
  compact = false,
  backTo = "/dashboard",
}) => {
  const { user, loading, clearUser } = useContext(UserContext);
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSED_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/");
    }
  }, [loading, user, navigate]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  const handleLogout = () => {
    clearUser();
    navigate("/");
  };

  const resolvedTitle = resolveTitle(location.pathname, pageTitle);

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#1C1C1C] flex">
      {!compact && (
        <Sidebar
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          onLogout={handleLogout}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          pageTitle={resolvedTitle}
          compact={compact}
          backTo={backTo}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 min-w-0">
          {user ? children : null}
        </main>
      </div>
    </div>
  );
};

export default AppShell;
