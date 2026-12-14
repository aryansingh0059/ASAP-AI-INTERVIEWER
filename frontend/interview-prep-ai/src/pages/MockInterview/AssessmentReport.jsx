import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  LuArrowLeft,
  LuAward,
  LuBookOpen,
  LuCheck,
  LuClock,
  LuDownload,
  LuFileText,
  LuInfo,
  LuLoader,
  LuPrinter,
  LuRefreshCw,
  LuShieldAlert,
  LuSparkles,
  LuTarget,
  LuTriangleAlert,
} from "react-icons/lu";
import ContentContainer from "../../components/ui/ContentContainer";
import moment from "moment";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const MAX_POLL_ATTEMPTS = 72; // ~3 minutes at 2.5s intervals
const POLL_INTERVAL_MS = 2500;

const STAGE_LABELS = {
  queued: "Queued for background evaluation",
  loading_interview: "Loading interview transcript & turn history",
  scoring_turns: "Evaluating candidate answers against weighted rubric",
  saving_report: "Computing deterministic totals & saving report",
  completed: "Assessment report ready",
  failed: "Assessment generation failed",
};

const COMPLETION_BADGES = {
  completed: {
    label: "Completed All Questions",
    classes: "bg-emerald-500/20 text-emerald-200 border-emerald-400/30",
  },
  ended_early: {
    label: "Ended Early",
    classes: "bg-amber-500/20 text-amber-200 border-amber-400/30",
  },
  expired: {
    label: "Time Expired",
    classes: "bg-rose-500/20 text-rose-200 border-rose-400/30",
  },
  in_progress: {
    label: "In Progress",
    classes: "bg-white/10 text-white/80 border-white/20",
  },
};

const formatDuration = (seconds) => {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
};

const buildMarkdownExport = (data) => {
  const r = data?.report;
  if (!r) return "";
  const lines = [
    `# Assessment Report (${data.interviewId})`,
    ``,
    `- **Rubric:** ${data.rubricId} (${data.rubricVersion})`,
    `- **Overall Score:** ${r.overallScore}/100 (Answered Average: ${r.answeredAverageScore}/100)`,
    `- **Completion Status:** ${r.completionStatus}`,
    `- **Duration:** ${formatDuration(r.interviewDurationSeconds)}`,
    `- **Questions:** ${r.answeredCount} answered, ${r.skippedCount} skipped, ${r.totalQuestions} total`,
    ``,
    `> ${r.educationalDisclaimer}`,
    ``,
    `## Executive Summary`,
    r.executiveSummary || "",
    ``,
    `## Criterion Breakdown`,
    ...(r.criterionScores || []).map(
      (c) => `- **${c.label}** (${Math.round((c.weight || 0) * 100)}%): ${c.score}/100`
    ),
    ``,
    `## Technical Strengths`,
    ...(r.technicalStrengths || []).map((s) => `- ${s}`),
    ``,
    `## Areas for Improvement`,
    ...(r.areasForImprovement || []).map((s) => `- ${s}`),
    ``,
    `## Missing Concepts`,
    ...(r.missingConcepts?.length ? r.missingConcepts.map((m) => `- ${m}`) : ["- None flagged"]),
    ``,
    `## Personalized Learning Recommendations`,
    ...(r.learningRecommendations || []).map(
      (rec) => `- **[${String(rec.priority || "medium").toUpperCase()}] ${rec.topic}**: ${rec.reason} — Practice: ${rec.suggestedPractice}`
    ),
    ``,
    `## Question-by-Question Review`,
    ...(r.questionReviews || []).flatMap((q) => [
      `### Q${q.index}: ${q.questionText}`,
      `- **Topic:** ${q.topic} | **Status:** ${q.skipped ? "Skipped" : "Answered"} | **Score:** ${q.turnScore}/100`,
      `- **Candidate Answer:** ${q.skipped ? "(Skipped)" : q.candidateAnswer || "(Empty)"}`,
      `- **Feedback:** ${q.feedback}`,
      q.suggestedImprovedAnswer
        ? `- **Suggested Improved Answer:** ${q.suggestedImprovedAnswer}`
        : "",
      ``,
    ]),
  ];
  return lines.join("\n");
};

const downloadTextFile = (filename, content, mimeType) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
};

const AssessmentReport = () => {
  const { interviewId } = useParams();
  const navigate = useNavigate();

  const [reportData, setReportData] = useState(null);
  const [interviewMeta, setInterviewMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [activeTab, setActiveTab] = useState("review"); // "review" | "transcript"
  const [expandedSuggestions, setExpandedSuggestions] = useState({});

  const pollTimerRef = useRef(null);
  const pollCountRef = useRef(0);

  const clearPollTimer = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const fetchReport = useCallback(
    async ({ silent = false } = {}) => {
      if (!interviewId) return;
      if (!silent) setLoading(true);
      setErrorMsg("");

      try {
        const [reportRes, interviewRes] = await Promise.all([
          axiosInstance.get(API_PATHS.REPORT.GET_BY_INTERVIEW(interviewId)),
          !silent
            ? axiosInstance
                .get(API_PATHS.MOCK_INTERVIEW.GET_ONE(interviewId))
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        const payload = reportRes.data;
        setReportData(payload);
        if (interviewRes?.data?.interview) {
          setInterviewMeta(interviewRes.data.interview);
        }

        const isPending =
          payload?.status === "queued" || payload?.status === "processing";

        if (isPending && pollCountRef.current < MAX_POLL_ATTEMPTS) {
          pollCountRef.current += 1;
          clearPollTimer();
          pollTimerRef.current = setTimeout(() => {
            fetchReport({ silent: true });
          }, POLL_INTERVAL_MS);
        } else {
          clearPollTimer();
        }
      } catch (err) {
        clearPollTimer();
        setErrorMsg(
          err?.response?.data?.message ||
            "Unable to load the assessment report right now."
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [interviewId]
  );

  useEffect(() => {
    pollCountRef.current = 0;
    fetchReport();
    return () => clearPollTimer();
  }, [fetchReport]);

  const handleRetry = async () => {
    setRetrying(true);
    setErrorMsg("");
    pollCountRef.current = 0;

    try {
      const res = await axiosInstance.post(API_PATHS.REPORT.RETRY(interviewId));
      setReportData(res.data);
      toast.success("Assessment report evaluation triggered.");
      if (res.data?.status === "queued" || res.data?.status === "processing") {
        clearPollTimer();
        pollTimerRef.current = setTimeout(() => {
          fetchReport({ silent: true });
        }, POLL_INTERVAL_MS);
      }
    } catch (err) {
      const msg =
        err?.response?.data?.message || "Failed to retry report generation.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setRetrying(false);
    }
  };

  const toggleSuggestedAnswer = (questionId) => {
    setExpandedSuggestions((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  const report = reportData?.report || null;
  const status = reportData?.status;
  const isProcessing = status === "queued" || status === "processing";
  const isFailed = status === "failed";
  const completionBadge =
    COMPLETION_BADGES[report?.completionStatus] || COMPLETION_BADGES.completed;

  return (
    <DashboardLayout pageTitle="Assessment Report">
      <ContentContainer narrow className="space-y-6">
        {/* Top Action Bar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/interviews")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[#D8D6D0] bg-[#FDFCF9] text-[#363636] hover:bg-[#EBEAE6] transition cursor-pointer"
            >
              <LuArrowLeft className="text-sm" aria-hidden="true" /> Interview History
            </button>
            <button
              type="button"
              onClick={() => navigate(`/mock-interview/${interviewId}`)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[#D8D6D0] bg-[#FDFCF9] text-[#363636] hover:bg-[#EBEAE6] transition cursor-pointer"
            >
              Interview Summary
            </button>
          </div>

          {status === "completed" && report && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `assessment-report-${interviewId}.md`,
                    buildMarkdownExport(reportData),
                    "text/markdown;charset=utf-8"
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[#D8D6D0] bg-[#FDFCF9] text-[#363636] hover:bg-[#EBEAE6] transition cursor-pointer"
              >
                <LuDownload className="text-sm" /> Export Markdown
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `assessment-report-${interviewId}.json`,
                    JSON.stringify(reportData, null, 2),
                    "application/json;charset=utf-8"
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[#D8D6D0] bg-[#FDFCF9] text-[#363636] hover:bg-[#EBEAE6] transition cursor-pointer"
              >
                <LuFileText className="text-sm" /> Export JSON
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-[#111111] text-[#FDFCF9] hover:bg-[#363636] transition cursor-pointer"
              >
                <LuPrinter className="text-sm" /> Print Report
              </button>
            </div>
          )}
        </div>

        {/* Initial Loading Skeleton */}
        {loading && !reportData && (
          <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-10 text-center space-y-3 neu-elevated">
            <LuLoader className="w-7 h-7 animate-spin mx-auto text-[#1C1C1C]" />
            <p className="text-sm font-semibold text-[#1C1C1C]">
              Loading Assessment Report...
            </p>
            <p className="text-xs text-[#73716D]">
              Checking report status and rubric evaluation state.
            </p>
          </div>
        )}

        {/* Request Error State */}
        {errorMsg && !reportData && (
          <div className="bg-[#FDFCF9] border border-rose-200 rounded-2xl p-8 text-center space-y-4 neu-elevated">
            <LuTriangleAlert className="w-8 h-8 text-rose-700 mx-auto" />
            <div>
              <h2 className="text-base font-bold font-editorial text-[#1C1C1C]">
                Could Not Load Assessment Report
              </h2>
              <p className="text-xs text-[#73716D] mt-1">{errorMsg}</p>
            </div>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => fetchReport()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-[#111111] text-[#FDFCF9] hover:bg-[#363636] cursor-pointer transition-colors"
              >
                <LuRefreshCw /> Refresh
              </button>
            </div>
          </div>
        )}

        {/* Async BullMQ Queued / Processing State */}
        {isProcessing && (
          <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-8 space-y-5 neu-elevated">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#EBEAE6] border border-[#D8D6D0] text-[#363636]">
                  <LuLoader className="animate-spin" /> Background Report Worker
                </span>
                <h1 className="text-xl font-bold font-editorial text-[#1C1C1C] mt-2">
                  Generating Your Detailed Assessment Report
                </h1>
                <p className="text-xs text-[#73716D]">
                  {STAGE_LABELS[reportData?.processingStage] ||
                    "Processing assessment evaluation..."}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-2xl font-bold font-editorial text-[#1C1C1C]">
                  {reportData?.processingProgress ?? 0}%
                </p>
                <p className="text-[11px] text-[#73716D] uppercase tracking-wide">
                  Status: {status}
                </p>
              </div>
            </div>

            <div className="w-full h-2.5 bg-[#EBEAE6] border border-[#D8D6D0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1C1C1C] transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(5, reportData?.processingProgress ?? 0))}%`,
                }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[#73716D] pt-1">
              <span>
                Rubric: {reportData?.rubricId} ({reportData?.rubricVersion})
              </span>
              <button
                type="button"
                onClick={() => fetchReport({ silent: false })}
                className="inline-flex items-center gap-1 text-[#1C1C1C] font-semibold hover:underline cursor-pointer"
              >
                <LuRefreshCw className="text-xs" /> Check Now
              </button>
            </div>
          </div>
        )}

        {/* Failed State */}
        {isFailed && (
          <div className="bg-[#FDFCF9] border border-rose-200 rounded-2xl p-8 space-y-4 neu-elevated">
            <div className="flex items-start gap-3">
              <LuShieldAlert className="w-6 h-6 text-rose-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h1 className="text-lg font-bold font-editorial text-[#1C1C1C]">
                  Assessment Report Generation Failed
                </h1>
                <p className="text-xs text-[#73716D]">
                  {reportData?.processingError?.message ||
                    "An unexpected error interrupted evaluation. Your interview transcript is safely preserved."}
                </p>
                {reportData?.processingError?.code && (
                  <p className="text-[11px] font-mono text-[#73716D]">
                    Error code: {reportData.processingError.code}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={retrying}
              onClick={handleRetry}
              className="inline-flex items-center gap-2 text-xs font-semibold px-4 py-2.5 rounded-xl bg-[#111111] text-[#FDFCF9] hover:bg-[#363636] disabled:opacity-50 cursor-pointer transition-colors"
            >
              <LuRefreshCw className={retrying ? "animate-spin" : ""} />
              {retrying ? "Re-queueing Report..." : "Retry Report Generation"}
            </button>
          </div>
        )}

        {/* Completed Assessment Report */}
        {status === "completed" && report && (
          <div className="space-y-6">
            {/* Educational Disclaimer */}
            <div className="bg-[#EBEAE6] border border-[#D8D6D0] rounded-2xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#363636]">
              <LuInfo className="text-[#1C1C1C] shrink-0 mt-0.5 text-sm" />
              <span>{report.educationalDisclaimer}</span>
            </div>

            {/* Executive Score Header */}
            <div className="bg-[#1C1C1C] text-[#FDFCF9] rounded-2xl p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-[#363636] shadow-sm">
              <div className="space-y-3 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 bg-[#363636] text-[#FDFCF9] border border-[#73716D]/50 px-3 py-1 rounded-full text-xs font-semibold">
                    <LuAward className="text-[#C8BEB0]" aria-hidden="true" /> Evidence-Based Assessment
                  </span>
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${completionBadge.classes}`}
                  >
                    {completionBadge.label}
                  </span>
                  <span className="text-[11px] font-mono text-[#C8BEB0] px-2.5 py-1 rounded-full bg-[#363636]/70 border border-[#73716D]/40">
                    {reportData.rubricId} · {reportData.rubricVersion}
                  </span>
                </div>

                <div>
                  <h1 className="text-2xl md:text-3xl font-bold font-editorial tracking-tight">
                    {interviewMeta?.targetRole
                      ? `${interviewMeta.targetRole} — Assessment Report`
                      : "Interview Performance Report"}
                  </h1>
                  {interviewMeta && (
                    <p className="text-xs text-[#C8BEB0] mt-1">
                      {interviewMeta.interviewType} · {interviewMeta.difficulty} ·{" "}
                      {moment(reportData?.completedAt || interviewMeta.createdAt).format(
                        "MMM D, YYYY"
                      )}
                    </p>
                  )}
                </div>
                <p className="text-sm text-[#EBEAE6] leading-relaxed">
                  {report.executiveSummary}
                </p>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[#C8BEB0] pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <LuClock /> Duration: {formatDuration(report.interviewDurationSeconds)}
                  </span>
                  <span>
                    Answered: <strong className="text-[#FDFCF9]">{report.answeredCount}</strong> /{" "}
                    {report.totalQuestions}
                  </span>
                  <span>
                    Skipped: <strong className="text-[#FDFCF9]">{report.skippedCount}</strong>
                  </span>
                </div>
              </div>

              <div className="bg-[#363636] border border-[#73716D]/40 rounded-2xl px-7 py-5 text-center shrink-0">
                <p className="text-[11px] uppercase tracking-wider text-[#C8BEB0] font-semibold">
                  Deterministic Score
                </p>
                <p className="text-4xl font-bold font-editorial mt-1" data-testid="overall-score-value">
                  {report.overallScore}
                  <span className="text-lg text-[#C8BEB0]/70 font-sans">/100</span>
                </p>
                <p className="text-[11px] text-[#C8BEB0] mt-1">
                  Answered avg: {report.answeredAverageScore}/100
                </p>
              </div>
            </div>

            {/* Weighted Criterion Breakdown */}
            <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold font-editorial text-[#1C1C1C]">
                    Weighted Rubric Breakdown
                  </h2>
                  <p className="text-xs text-[#73716D]">
                    Calculated deterministically in backend code from observable answer ratings.
                  </p>
                </div>
                <span className="text-xs font-mono text-[#73716D]">
                  Rubric {reportData.rubricVersion}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {(report.criterionScores || []).map((criterion) => (
                  <div
                    key={criterion.key}
                    className="rounded-xl border border-[#D8D6D0] p-4 bg-[#EBEAE6] neu-inset space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-[#363636] leading-snug">
                        {criterion.label}
                      </p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FDFCF9] border border-[#D8D6D0] text-[#363636] shrink-0">
                        {Math.round((criterion.weight || 0) * 100)}%
                      </span>
                    </div>
                    <p className="text-2xl font-bold font-editorial text-[#1C1C1C]">
                      {criterion.score}
                      <span className="text-xs text-[#73716D] font-normal font-sans">/100</span>
                    </p>
                    <div className="w-full h-1.5 bg-[#D8D6D0] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1C1C1C]"
                        style={{ width: `${Math.min(100, Math.max(0, criterion.score))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Topic Coverage */}
            {(report.topicCoverage || []).length > 0 && (
              <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-4">
                <h2 className="text-base font-bold font-editorial text-[#1C1C1C] flex items-center gap-2">
                  <LuTarget className="text-[#363636]" /> Topic Coverage &amp; Performance
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {report.topicCoverage.map((tc) => (
                    <div
                      key={tc.topic}
                      className="rounded-xl border border-[#D8D6D0] bg-[#F5F4F0] p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1C1C1C] truncate">
                          {tc.topic}
                        </p>
                        <p className="text-xs text-[#73716D] mt-0.5">
                          {tc.answeredCount} answered · {tc.skippedCount} skipped
                        </p>
                      </div>
                      <span className="text-sm font-bold px-3 py-1 rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] text-[#1C1C1C] shrink-0">
                        {tc.averageScore}/100
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Strengths / Improvements / Missing Concepts */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-elevated space-y-3">
                <h3 className="text-sm font-bold text-[#1C1C1C] flex items-center gap-1.5">
                  <LuCheck className="text-emerald-700" /> Technical Strengths
                </h3>
                <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#363636]">
                  {(report.technicalStrengths || []).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-elevated space-y-3">
                <h3 className="text-sm font-bold text-[#1C1C1C] flex items-center gap-1.5">
                  <LuSparkles className="text-[#363636]" /> Areas for Improvement
                </h3>
                <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#363636]">
                  {(report.areasForImprovement || []).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-elevated space-y-3">
                <h3 className="text-sm font-bold text-[#1C1C1C] flex items-center gap-1.5">
                  <LuTriangleAlert className="text-rose-700" /> Missing Concepts
                </h3>
                {(report.missingConcepts || []).length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#363636]">
                    {report.missingConcepts.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#73716D]">
                    No critical missing concepts flagged across answered turns.
                  </p>
                )}
              </div>
            </div>

            {/* Learning Recommendations */}
            {(report.learningRecommendations || []).length > 0 && (
              <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-4">
                <h2 className="text-base font-bold font-editorial text-[#1C1C1C] flex items-center gap-2">
                  <LuBookOpen /> Personalized Learning Plan
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {report.learningRecommendations.map((rec, idx) => (
                    <div
                      key={`${rec.topic}-${idx}`}
                      className="rounded-xl border border-[#D8D6D0] bg-[#F5F4F0] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#1C1C1C]">{rec.topic}</p>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            rec.priority === "high"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : rec.priority === "low"
                              ? "bg-[#EBEAE6] text-[#363636] border border-[#D8D6D0]"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {rec.priority || "medium"} priority
                        </span>
                      </div>
                      <p className="text-xs text-[#73716D]">{rec.reason}</p>
                      <p className="text-xs text-[#1C1C1C] font-medium bg-[#EBEAE6] border border-[#D8D6D0] rounded-lg p-2.5">
                        Practice: {rec.suggestedPractice}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab Switcher for Detailed Review vs Clean Transcript */}
            <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8D6D0] pb-4">
                <h2 className="text-base font-bold font-editorial text-[#1C1C1C]">
                  Question-by-Question Evaluation &amp; Transcript
                </h2>
                <div className="inline-flex rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] p-1 neu-inset print:hidden">
                  <button
                    type="button"
                    onClick={() => setActiveTab("review")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      activeTab === "review"
                        ? "bg-[#FDFCF9] text-[#1C1C1C] shadow-xs"
                        : "text-[#73716D] hover:text-[#1C1C1C]"
                    }`}
                  >
                    Detailed Review
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("transcript")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      activeTab === "transcript"
                        ? "bg-[#FDFCF9] text-[#1C1C1C] shadow-xs"
                        : "text-[#73716D] hover:text-[#1C1C1C]"
                    }`}
                  >
                    Interview Transcript
                  </button>
                </div>
              </div>

              {activeTab === "review" ? (
                <div className="space-y-4">
                  {(report.questionReviews || []).map((q) => {
                    const showImproved = Boolean(expandedSuggestions[q.questionId]);
                    return (
                      <div
                        key={q.questionId}
                        className="rounded-xl border border-[#D8D6D0] bg-[#F5F4F0] p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-[#1C1C1C]">
                                Question {q.index}
                              </span>
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#EBEAE6] border border-[#D8D6D0] text-[#363636] font-medium">
                                {q.topic}
                              </span>
                              {q.isFollowUp && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#111111] text-[#FDFCF9] font-medium">
                                  Follow-Up
                                </span>
                              )}
                              {q.skipped && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                                  Skipped
                                </span>
                              )}
                              {!q.skipped && q.insufficientEvidence && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#EBEAE6] text-[#73716D] border border-[#D8D6D0] font-medium">
                                  Insufficient Detail
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-semibold text-[#1C1C1C] leading-snug">
                              {q.questionText}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="inline-block text-sm font-bold px-3 py-1 rounded-xl bg-[#111111] text-[#FDFCF9]">
                              {q.turnScore}/100
                            </span>
                          </div>
                        </div>

                        <div className="bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl p-3 space-y-1 neu-inset">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#73716D]">
                            Your Answer
                          </p>
                          <p className="text-xs text-[#1C1C1C] whitespace-pre-wrap leading-relaxed">
                            {q.skipped
                              ? "Question skipped without a submitted answer."
                              : q.candidateAnswer || "(Empty response)"}
                          </p>
                        </div>

                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#73716D]">
                            Evidence-Based Feedback
                          </p>
                          <p className="text-xs text-[#363636] leading-relaxed">
                            {q.feedback}
                          </p>
                        </div>

                        {(q.criterionScores || []).length > 0 && !q.skipped && (
                          <div className="flex flex-wrap gap-2">
                            {q.criterionScores.map((cs) => (
                              <span
                                key={cs.key}
                                className="text-[11px] px-2.5 py-1 rounded-lg bg-[#FDFCF9] border border-[#D8D6D0] text-[#363636]"
                              >
                                {cs.label}: <strong className="text-[#1C1C1C]">{cs.score}</strong>
                              </span>
                            ))}
                          </div>
                        )}

                        {q.suggestedImprovedAnswer && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => toggleSuggestedAnswer(q.questionId)}
                              className="text-xs font-semibold text-[#1C1C1C] hover:underline cursor-pointer print:hidden"
                            >
                              {showImproved
                                ? "Hide Suggested Improved Answer"
                                : "Show Suggested Improved Answer"}
                            </button>
                            {(showImproved || false) && (
                              <div className="mt-2 bg-[#EBEAE6] border border-[#C8BEB0] rounded-xl p-3 text-xs text-[#1C1C1C] leading-relaxed">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#363636] mb-1">
                                  Suggested Improved Answer
                                </p>
                                {q.suggestedImprovedAnswer}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  {(report.questionReviews || []).map((q) => (
                    <div
                      key={q.questionId}
                      className="rounded-xl border border-[#D8D6D0] bg-[#F5F4F0] p-4 space-y-2 text-xs"
                    >
                      <p className="font-bold text-[#1C1C1C]">
                        Interviewer (Q{q.index} · {q.topic}):{" "}
                        <span className="font-normal text-[#363636]">
                          {q.questionText}
                        </span>
                      </p>
                      <p className="font-bold text-[#363636] pl-3 border-l-2 border-[#1C1C1C]">
                        Candidate:{" "}
                        <span className="font-normal text-[#363636]">
                          {q.skipped
                            ? "[Skipped question]"
                            : q.candidateAnswer || "[No answer recorded]"}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ContentContainer>
    </DashboardLayout>
  );
};

export default AssessmentReport;
