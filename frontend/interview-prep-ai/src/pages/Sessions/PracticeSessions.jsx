import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import moment from "moment";
import {
  LuBookOpen,
  LuFileText,
  LuPlus,
  LuSearch,
} from "react-icons/lu";
import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import PageHeader from "../../components/ui/PageHeader";
import SummaryCard from "../../components/Cards/SummaryCard";
import EmptyState from "../../components/ui/EmptyState";
import LoadingSkeleton from "../../components/ui/LoadingSkeleton";
import ErrorState from "../../components/ui/ErrorState";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import Pagination from "../../components/ui/Pagination";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import { CARD_BG } from "../../utils/data";

const PAGE_SIZE = 9;

const PracticeSessions = () => {
  const navigate = useNavigate();

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [modeFilter, setModeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchSessions = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await axiosInstance.get(API_PATHS.SESSION.GET_ALL);
      setSessions(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      setLoadError(
        err?.response?.data?.message ||
          "Could not load your saved practice sessions."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, modeFilter, statusFilter, sortBy]);

  const handleDeleteSession = async () => {
    if (!deleteTarget?._id) return;
    setIsDeleting(true);
    try {
      await axiosInstance.delete(API_PATHS.SESSION.DELETE(deleteTarget._id));
      toast.success("Practice session deleted.");
      setSessions((prev) => prev.filter((s) => s._id !== deleteTarget._id));
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete session.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRetryGeneration = async (session) => {
    if (!session?._id) return;
    try {
      await axiosInstance.post(API_PATHS.RESUME_SESSION.RETRY(session._id));
      toast.success("Question generation restarted.");
      navigate(`/interview-prep/${session._id}`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not retry session generation.");
    }
  };

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = sessions.filter((s) => {
      const sMode = s?.mode || "domain";
      const sStatus = s?.generationStatus || "completed";
      if (modeFilter !== "all" && sMode !== modeFilter) return false;
      if (statusFilter !== "all" && sStatus !== statusFilter) return false;
      if (!q) return true;
      const haystack = `${s?.role || ""} ${s?.topicsToFocus || ""} ${
        s?.description || ""
      }`.toLowerCase();
      return haystack.includes(q);
    });

    return filtered.slice().sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      }
      if (sortBy === "questions_desc") {
        return (b.questions?.length || 0) - (a.questions?.length || 0);
      }
      return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
    });
  }, [sessions, searchQuery, modeFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredSessions.length / PAGE_SIZE));
  const paginatedSessions = filteredSessions.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <AppShell pageTitle="Practice Sessions">
      <ContentContainer className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: "Overview", to: "/dashboard" },
            { label: "Practice Sessions" },
          ]}
          title="Practice Sessions"
          description="Browse, filter, resume, or retry all of your saved domain-based and resume-based study sessions."
          actions={
            <>
              <button
                type="button"
                onClick={() => navigate("/resume-prep/new")}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
              >
                <LuFileText className="text-sm text-[#363636]" aria-hidden="true" />
                <span>Resume Practice</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/domain-practice")}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer"
              >
                <LuPlus className="text-sm" aria-hidden="true" />
                <span>New Domain Practice</span>
              </button>
            </>
          }
        />

        {/* Filter & Search Toolbar */}
        <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "all", label: "All Sessions" },
              { key: "domain", label: "Domain Practice" },
              { key: "resume", label: "Resume Practice" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={modeFilter === tab.key}
                onClick={() => setModeFilter(tab.key)}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  modeFilter === tab.key
                    ? "bg-[#111111] text-[#FDFCF9] border-[#111111]"
                    : "neu-raised text-[#363636] border-[#D8D6D0] hover:bg-[#EBEAE6]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <LuSearch
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E5C58] text-sm"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search practice sessions"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search role or topic..."
                className="w-full sm:w-56 h-10 pl-9 pr-3 rounded-xl border border-[#D8D6D0] neu-inset text-xs text-[#1C1C1C] placeholder:text-[#5E5C58] focus:bg-[#FDFCF9] focus:border-[#1C1C1C]"
              />
            </div>

            <select
              aria-label="Filter by session status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C]"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="processing">Processing</option>
              <option value="queued">Queued</option>
              <option value="failed">Failed</option>
            </select>

            <select
              aria-label="Sort sessions"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C]"
            >
              <option value="newest">Recently Updated</option>
              <option value="oldest">Oldest First</option>
              <option value="questions_desc">Most Questions</option>
            </select>
          </div>
        </div>

        {/* Content states */}
        {loading ? (
          <LoadingSkeleton rows={6} variant="cards" label="Loading practice sessions" />
        ) : loadError ? (
          <ErrorState
            title="Could not load practice sessions"
            message={loadError}
            onRetry={fetchSessions}
          />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={<LuBookOpen className="text-xl" />}
            title="No practice sessions yet"
            description="Create a domain-based Q&A session or generate questions grounded in your uploaded resume."
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate("/domain-practice")}
                  className="h-10 px-4 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer"
                >
                  Start Domain Practice
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/resume-prep/new")}
                  className="h-10 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
                >
                  Start Resume Practice
                </button>
              </div>
            }
          />
        ) : filteredSessions.length === 0 ? (
          <EmptyState
            icon={<LuSearch className="text-xl" />}
            title="No matching practice sessions"
            description="Try clearing your search term or switching mode and status filters."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setModeFilter("all");
                  setStatusFilter("all");
                }}
                className="h-9 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {paginatedSessions.map((session, idx) => (
                <SummaryCard
                  key={session._id}
                  colors={CARD_BG[idx % CARD_BG.length]}
                  mode={session.mode || "domain"}
                  interviewConfig={session.interviewConfig}
                  generationStatus={session.generationStatus || "completed"}
                  generationError={session.generationError}
                  role={session.role || ""}
                  topicsToFocus={session.topicsToFocus || ""}
                  experience={session.experience || "-"}
                  questions={session.questions?.length || 0}
                  description={session.description || ""}
                  lastUpdated={
                    session.updatedAt
                      ? moment(session.updatedAt).format("MMM D, YYYY")
                      : ""
                  }
                  onSelect={() => navigate(`/interview-prep/${session._id}`)}
                  onRetry={
                    session.mode === "resume"
                      ? () => handleRetryGeneration(session)
                      : null
                  }
                  onDelete={() => setDeleteTarget(session)}
                />
              ))}
            </div>

            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredSessions.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </ContentContainer>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteSession}
        loading={isDeleting}
        title="Delete Practice Session?"
        message={`Are you sure you want to delete "${deleteTarget?.role || "this session"}" and all of its questions and notes? This action cannot be undone.`}
        confirmLabel="Delete Session"
      />
    </AppShell>
  );
};

export default PracticeSessions;
