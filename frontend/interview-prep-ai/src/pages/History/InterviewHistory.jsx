import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import moment from "moment";
import {
  LuHistory,
  LuMic,
  LuRefreshCw,
  LuSearch,
} from "react-icons/lu";
import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import PageHeader from "../../components/ui/PageHeader";
import StatusBadge from "../../components/ui/StatusBadge";
import ScoreIndicator from "../../components/ui/ScoreIndicator";
import EmptyState from "../../components/ui/EmptyState";
import LoadingSkeleton from "../../components/ui/LoadingSkeleton";
import ErrorState from "../../components/ui/ErrorState";
import Pagination from "../../components/ui/Pagination";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const PAGE_SIZE = 10;

const formatActualDuration = (item) => {
  if (item.status === "in_progress") return `Timer: ${item.durationMinutes} min`;
  if (item.startedAt && item.completedAt) {
    const secs = Math.max(
      0,
      Math.round(
        (new Date(item.completedAt).getTime() - new Date(item.startedAt).getTime()) /
          1000
      )
    );
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}m ${String(rem).padStart(2, "0")}s`;
  }
  return `${item.durationMinutes || 0} min config`;
};

const mapReportBadgeStatus = (reportStatus, interviewStatus) => {
  if (interviewStatus === "in_progress") return { status: "unavailable", label: "Pending Completion" };
  if (reportStatus === "completed") return { status: "ready", label: "Report Ready" };
  if (reportStatus === "queued" || reportStatus === "processing") {
    return { status: "report_processing", label: "Report Processing" };
  }
  if (reportStatus === "failed") return { status: "report_failed", label: "Report Failed" };
  return { status: "unavailable", label: "Assessment Unavailable" };
};

const InterviewHistory = () => {
  const navigate = useNavigate();

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryingId, setRetryingId] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);

  const loadHistory = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [interviewsRes, analyticsRes] = await Promise.all([
        axiosInstance.get(API_PATHS.MOCK_INTERVIEW.GET_ALL),
        axiosInstance.get(API_PATHS.REPORT.ANALYTICS).catch(() => ({ data: null })),
      ]);

      const rawInterviews = interviewsRes.data?.interviews || [];
      const analyticsData = analyticsRes?.data || {};
      const historyMap = new Map(
        (analyticsData.interviewHistory || []).map((h) => [String(h.interviewId), h])
      );
      const trendMap = new Map(
        (analyticsData.assessments?.scoreTrend || []).map((t) => [String(t.interviewId), t])
      );

      const merged = rawInterviews.map((iv) => {
        const id = String(iv._id);
        const historyMeta = historyMap.get(id);
        const trendMeta = trendMap.get(id);
        const turns = Array.isArray(iv.turns) ? iv.turns : [];
        const answeredCount = turns.filter((t) => !t.skipped).length;

        const reportStatus =
          historyMeta?.reportStatus ||
          (trendMeta ? "completed" : iv.status === "in_progress" ? "pending" : "none");

        const hasFinalReportScore =
          reportStatus === "completed" &&
          typeof (trendMeta?.overallScore ?? historyMeta?.overallScore) === "number";

        const finalScore = hasFinalReportScore
          ? trendMeta?.overallScore ?? historyMeta?.overallScore
          : null;

        const preliminaryScore =
          !hasFinalReportScore &&
          iv.status !== "in_progress" &&
          typeof iv.finalSummary?.overallScore === "number"
            ? iv.finalSummary.overallScore
            : null;

        return {
          ...iv,
          id,
          answeredCount,
          totalTurns: turns.length,
          reportStatus,
          finalScore,
          preliminaryScore,
          rubricVersion: trendMeta?.rubricVersion || historyMeta?.rubricVersion || null,
        };
      });

      setRecords(merged);
    } catch (err) {
      setLoadError(
        err?.response?.data?.message || "Could not load your interactive interview history."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, typeFilter, sortBy]);

  const handleRetryReport = async (interviewId) => {
    setRetryingId(interviewId);
    try {
      await axiosInstance.post(API_PATHS.REPORT.RETRY(interviewId));
      toast.success("Report evaluation triggered.");
      navigate(`/interview-report/${interviewId}`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to retry report generation.");
    } finally {
      setRetryingId(null);
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (typeFilter !== "all" && item.interviewType !== typeFilter) return false;
      if (!q) return true;
      return `${item.targetRole || ""} ${item.interviewType || ""} ${
        item.difficulty || ""
      }`
        .toLowerCase()
        .includes(q);
    });

    return list.slice().sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      }
      if (sortBy === "score_desc") {
        const sA = a.finalScore ?? a.preliminaryScore ?? -1;
        const sB = b.finalScore ?? b.preliminaryScore ?? -1;
        return sB - sA;
      }
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }, [records, searchQuery, statusFilter, typeFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const paginated = filteredRecords.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const renderPrimaryAction = (item) => {
    if (item.status === "in_progress") {
      return (
        <button
          type="button"
          onClick={() => navigate(`/mock-interview/${item.id}`)}
          className="h-9 px-3.5 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer"
        >
          Resume Interview
        </button>
      );
    }

    if (item.reportStatus === "completed") {
      return (
        <button
          type="button"
          onClick={() => navigate(`/interview-report/${item.id}`)}
          className="h-9 px-3.5 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer"
        >
          View Report
        </button>
      );
    }

    if (item.reportStatus === "queued" || item.reportStatus === "processing") {
      return (
        <button
          type="button"
          onClick={() => navigate(`/interview-report/${item.id}`)}
          className="h-9 px-3.5 rounded-xl border border-[#D8D6D0] neu-raised text-[#1C1C1C] text-xs font-semibold hover:bg-[#EBEAE6] cursor-pointer"
        >
          Check Report Status
        </button>
      );
    }

    if (item.reportStatus === "failed") {
      return (
        <button
          type="button"
          disabled={retryingId === item.id}
          onClick={() => handleRetryReport(item.id)}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-rose-700 text-[#FDFCF9] text-xs font-semibold hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
        >
          <LuRefreshCw
            className={`text-xs ${retryingId === item.id ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Retry Report</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => navigate(`/interview-report/${item.id}`)}
        className="h-9 px-3.5 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
      >
        Generate Report
      </button>
    );
  };

  return (
    <AppShell pageTitle="Interview History">
      <ContentContainer className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: "Overview", to: "/dashboard" },
            { label: "Interview History" },
          ]}
          title="Interactive Interview History"
          description="Track active and past AI mock interviews, review preliminary summaries, and open finalized weighted assessment reports."
          actions={
            <button
              type="button"
              onClick={() => navigate("/mock-interview/new")}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer"
            >
              <LuMic className="text-sm text-[#C8BEB0]" aria-hidden="true" />
              <span>Start AI Mock Interview</span>
            </button>
          }
        />

        {/* Filters */}
        <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
            <LuSearch
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E5C58] text-sm"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search interview history"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search role or type..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#D8D6D0] neu-inset text-xs text-[#1C1C1C] placeholder:text-[#5E5C58] focus:bg-[#FDFCF9] focus:border-[#1C1C1C]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by interview status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C]"
            >
              <option value="all">All Statuses</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="ended_early">Ended Early</option>
              <option value="expired">Expired</option>
            </select>

            <select
              aria-label="Filter by interview type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C]"
            >
              <option value="all">All Types</option>
              <option value="Technical">Technical</option>
              <option value="Project-Based">Project-Based</option>
              <option value="Mixed">Mixed</option>
              <option value="Behavioral">Behavioral</option>
              <option value="HR">HR</option>
            </select>

            <select
              aria-label="Sort interviews"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C]"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="score_desc">Highest Score</option>
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} variant="page" label="Loading interview history" />
        ) : loadError ? (
          <ErrorState
            title="Could not load interview history"
            message={loadError}
            onRetry={loadHistory}
          />
        ) : records.length === 0 ? (
          <EmptyState
            icon={<LuHistory className="text-xl" />}
            title="No interactive interviews yet"
            description="Launch your first timed AI mock interview with voice or text responses to start building your evaluation history."
            action={
              <button
                type="button"
                onClick={() => navigate("/mock-interview/new")}
                className="h-10 px-5 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer transition-colors"
              >
                Start First Mock Interview
              </button>
            }
          />
        ) : filteredRecords.length === 0 ? (
          <EmptyState
            icon={<LuSearch className="text-xl" />}
            title="No matching interviews"
            description="Adjust your filters or search query to view your interview records."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                  setTypeFilter("all");
                }}
                className="h-9 px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl overflow-hidden">
            {/* Desktop table (flat editorial lines inside warm container) */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D8D6D0] bg-[#EBEAE6] text-[11px] font-bold uppercase tracking-wider text-[#363636]">
                    <th className="py-3.5 px-5">Role &amp; Format</th>
                    <th className="py-3.5 px-4">Date &amp; Duration</th>
                    <th className="py-3.5 px-4">Questions</th>
                    <th className="py-3.5 px-4">Interview Status</th>
                    <th className="py-3.5 px-4">Report &amp; Score</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D6D0] text-xs">
                  {paginated.map((item) => {
                    const reportBadge = mapReportBadgeStatus(
                      item.reportStatus,
                      item.status
                    );
                    return (
                      <tr key={item.id} className="hover:bg-[#F5F4F0]/80 transition-colors">
                        <td className="py-4 px-5">
                          <p className="font-bold text-[#1C1C1C]">{item.targetRole}</p>
                          <p className="text-[#5E5C58] mt-0.5">
                            {item.interviewType} · {item.difficulty}
                          </p>
                        </td>
                        <td className="py-4 px-4 text-[#5E5C58]">
                          <p className="font-medium text-[#1C1C1C]">
                            {moment(item.createdAt).format("MMM D, YYYY")}
                          </p>
                          <p className="text-[11px] text-[#5E5C58] mt-0.5">
                            {formatActualDuration(item)}
                          </p>
                        </td>
                        <td className="py-4 px-4 font-semibold text-[#1C1C1C]">
                          {item.answeredCount} answered
                          {item.totalTurns > 0 ? ` / ${item.totalTurns}` : ""}
                        </td>
                        <td className="py-4 px-4">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="py-4 px-4 space-y-1.5">
                          <div>
                            <StatusBadge
                              status={reportBadge.status}
                              label={reportBadge.label}
                            />
                          </div>
                          <div>
                            {typeof item.finalScore === "number" ? (
                              <ScoreIndicator score={item.finalScore} kind="final" />
                            ) : typeof item.preliminaryScore === "number" ? (
                              <ScoreIndicator
                                score={item.preliminaryScore}
                                kind="preliminary"
                              />
                            ) : (
                              <ScoreIndicator
                                score={null}
                                kind={
                                  item.status === "in_progress"
                                    ? "preliminary"
                                    : "final"
                                }
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {renderPrimaryAction(item)}
                            {item.status !== "in_progress" && (
                              <button
                                type="button"
                                onClick={() => navigate(`/mock-interview/${item.id}`)}
                                className="h-9 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#363636] hover:bg-[#EBEAE6] cursor-pointer"
                              >
                                View Summary
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile/Tablet card stack */}
            <div className="lg:hidden divide-y divide-[#D8D6D0]">
              {paginated.map((item) => {
                const reportBadge = mapReportBadgeStatus(item.reportStatus, item.status);
                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#1C1C1C]">
                          {item.targetRole}
                        </p>
                        <p className="text-xs text-[#5E5C58] mt-0.5">
                          {item.interviewType} · {item.difficulty} ·{" "}
                          {moment(item.createdAt).format("MMM D, YYYY")}
                        </p>
                      </div>
                      <StatusBadge status={item.status} />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E5C58]">
                      <span>{formatActualDuration(item)}</span>
                      <span>·</span>
                      <span>{item.answeredCount} answered</span>
                      <StatusBadge status={reportBadge.status} label={reportBadge.label} />
                    </div>

                    <div>
                      {typeof item.finalScore === "number" ? (
                        <ScoreIndicator score={item.finalScore} kind="final" />
                      ) : typeof item.preliminaryScore === "number" ? (
                        <ScoreIndicator
                          score={item.preliminaryScore}
                          kind="preliminary"
                        />
                      ) : (
                        <ScoreIndicator score={null} kind="final" />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {renderPrimaryAction(item)}
                      {item.status !== "in_progress" && (
                        <button
                          type="button"
                          onClick={() => navigate(`/mock-interview/${item.id}`)}
                          className="h-9 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#363636] hover:bg-[#EBEAE6] cursor-pointer"
                        >
                          View Summary
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-5 pb-4">
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredRecords.length}
                pageSize={PAGE_SIZE}
                onPageChange={setCurrentPage}
              />
            </div>
          </div>
        )}
      </ContentContainer>
    </AppShell>
  );
};

export default InterviewHistory;
