import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import moment from "moment";
import {
  LuAward,
  LuBookOpen,
  LuFileText,
  LuInfo,
  LuMic,
  LuTrendingUp,
} from "react-icons/lu";
import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import PageHeader from "../../components/ui/PageHeader";
import StatCard from "../../components/ui/StatCard";
import ScoreIndicator from "../../components/ui/ScoreIndicator";
import EmptyState from "../../components/ui/EmptyState";
import LoadingSkeleton from "../../components/ui/LoadingSkeleton";
import ErrorState from "../../components/ui/ErrorState";
import ScoreTrendChart from "../../components/charts/ScoreTrendChart";
import TopicBarChart from "../../components/charts/TopicBarChart";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const formatShortDuration = (seconds) => {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = Math.round(safe / 60);
  return mins > 0 ? `${mins}m` : `${safe}s`;
};

const PerformanceAnalytics = () => {
  const navigate = useNavigate();

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedRubricVersion, setSelectedRubricVersion] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  const loadAnalytics = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await axiosInstance.get(API_PATHS.REPORT.ANALYTICS);
      setAnalytics(res.data || null);
    } catch (err) {
      setLoadError(
        err?.response?.data?.message ||
          "Could not load performance analytics right now."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const rubricGroups = useMemo(
    () => analytics?.assessments?.rubricGroups || [],
    [analytics]
  );

  useEffect(() => {
    if (
      rubricGroups.length > 0 &&
      !rubricGroups.some((g) => g.rubricVersion === selectedRubricVersion)
    ) {
      setSelectedRubricVersion(rubricGroups[0].rubricVersion);
      setRoleFilter("all");
    }
  }, [rubricGroups, selectedRubricVersion]);

  const activeGroup =
    rubricGroups.find((g) => g.rubricVersion === selectedRubricVersion) ||
    rubricGroups[0] ||
    null;

  const groupTrendPoints = useMemo(() => {
    if (!activeGroup) return [];
    return (analytics?.assessments?.scoreTrend || []).filter(
      (pt) => pt.rubricVersion === activeGroup.rubricVersion
    );
  }, [analytics, activeGroup]);

  const availableRolesInGroup = useMemo(() => {
    const roles = new Set(groupTrendPoints.map((p) => p.targetRole).filter(Boolean));
    return Array.from(roles);
  }, [groupTrendPoints]);

  const displayedTrendPoints = useMemo(() => {
    if (roleFilter === "all") return groupTrendPoints;
    return groupTrendPoints.filter((p) => p.targetRole === roleFilter);
  }, [groupTrendPoints, roleFilter]);

  const activeStats = useMemo(() => {
    if (displayedTrendPoints.length === 0) return null;
    const count = displayedTrendPoints.length;
    const first = displayedTrendPoints[0].overallScore;
    const latest = displayedTrendPoints[count - 1].overallScore;
    const avg = Math.round(
      displayedTrendPoints.reduce((acc, p) => acc + Number(p.overallScore || 0), 0) /
        count
    );
    return {
      count,
      averageScore: avg,
      latestScore: latest,
      deltaFromFirst: count >= 2 ? latest - first : null,
    };
  }, [displayedTrendPoints]);

  const topicPerformance = useMemo(
    () => analytics?.assessments?.topicPerformance || [],
    [analytics]
  );

  const strongestTopics = useMemo(
    () => topicPerformance.filter((t) => t.answeredCount > 0 && t.averageScore >= 75).slice(0, 4),
    [topicPerformance]
  );

  const improvementTopics = useMemo(
    () =>
      topicPerformance
        .filter((t) => t.answeredCount > 0 && t.averageScore < 75)
        .sort((a, b) => a.averageScore - b.averageScore)
        .slice(0, 4),
    [topicPerformance]
  );

  const recentAssessments = useMemo(
    () =>
      (analytics?.assessments?.scoreTrend || [])
        .slice()
        .reverse()
        .slice(0, 6),
    [analytics]
  );

  return (
    <AppShell pageTitle="Performance Analytics">
      <ContentContainer className="space-y-8">
        <PageHeader
          breadcrumbs={[
            { label: "Overview", to: "/dashboard" },
            { label: "Performance Analytics" },
          ]}
          title="Performance Analytics"
          description="Segmented metrics across your study modes, rubric-version-safe score trends, and topic mastery breakdown."
          actions={
            <button
              type="button"
              onClick={() => navigate("/mock-interview/new")}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer transition-colors"
            >
              <LuMic className="text-sm" aria-hidden="true" />
              <span>Start AI Mock Interview</span>
            </button>
          }
        />

        {loading ? (
          <LoadingSkeleton rows={4} variant="page" label="Loading performance analytics" />
        ) : loadError ? (
          <ErrorState
            title="Could not load analytics"
            message={loadError}
            onRetry={loadAnalytics}
          />
        ) : (
          <>
            {/* 1. Performance Overview */}
            <section aria-label="Performance overview" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="Domain Practice"
                value={analytics?.domainPrep?.totalSessions ?? 0}
                hint={`${analytics?.domainPrep?.totalQuestions ?? 0} questions · ${
                  analytics?.domainPrep?.pinnedQuestions ?? 0
                } pinned`}
                icon={<LuBookOpen className="text-lg" />}
              />
              <StatCard
                label="Resume Practice"
                value={analytics?.resumePrep?.totalSessions ?? 0}
                hint={`${analytics?.resumePrep?.analyzedResumes ?? 0} analyzed resumes`}
                icon={<LuFileText className="text-lg" />}
              />
              <StatCard
                label="Interactive Interviews"
                value={analytics?.interactiveInterviews?.total ?? 0}
                hint={`${analytics?.interactiveInterviews?.completed ?? 0} completed · avg ${formatShortDuration(
                  analytics?.interactiveInterviews?.averageDurationSeconds
                )}`}
                icon={<LuMic className="text-lg" />}
              />
              <StatCard
                label="Completed Assessments"
                value={analytics?.assessments?.completedReports ?? 0}
                hint={`${analytics?.assessments?.processingReports ?? 0} processing · ${
                  analytics?.assessments?.failedReports ?? 0
                } failed`}
                icon={<LuAward className="text-lg" />}
              />
            </section>

            {/* Empty state if no finalized assessments exist yet */}
            {(analytics?.assessments?.completedReports ?? 0) === 0 ? (
              <EmptyState
                icon={<LuTrendingUp className="text-xl" />}
                title="No finalized assessments to chart yet"
                description="Complete a timed AI mock interview to unlock chronological score trends, topic performance charts, and personalized learning feedback."
                action={
                  <button
                    type="button"
                    onClick={() => navigate("/mock-interview/new")}
                    className="h-10 px-5 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer transition-colors"
                  >
                    Start AI Mock Interview
                  </button>
                }
              />
            ) : (
              <>
                {/* 2 & 3. Score Trends + Topic Performance */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <section className="lg:col-span-2 bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-[#1C1C1C] flex items-center gap-2">
                          <LuTrendingUp className="text-[#1C1C1C]" aria-hidden="true" />
                          Assessment Score Trends
                        </h2>
                        <p className="text-xs text-[#73716D] mt-1 flex items-center gap-1.5">
                          <LuInfo className="shrink-0 text-[#73716D]" aria-hidden="true" />
                          Grouped strictly by rubric version so incompatible evaluation weights are never combined.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {availableRolesInGroup.length > 1 && (
                          <select
                            aria-label="Filter score trend by role"
                            value={roleFilter}
                            onChange={(e) => setRoleFilter(e.target.value)}
                            className="h-8 px-2.5 rounded-lg border border-[#D8D6D0] bg-[#EBEAE6] text-[11px] font-semibold text-[#1C1C1C]"
                          >
                            <option value="all">All Roles ({groupTrendPoints.length})</option>
                            {availableRolesInGroup.map((role) => (
                              <option key={role} value={role}>
                                {role}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    {/* Rubric group selector pills */}
                    {rubricGroups.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {rubricGroups.map((grp) => (
                          <button
                            key={grp.rubricVersion}
                            type="button"
                            aria-pressed={activeGroup?.rubricVersion === grp.rubricVersion}
                            onClick={() => {
                              setSelectedRubricVersion(grp.rubricVersion);
                              setRoleFilter("all");
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                              activeGroup?.rubricVersion === grp.rubricVersion
                                ? "bg-[#111111] text-[#FDFCF9] border-[#111111]"
                                : "bg-[#EBEAE6] text-[#363636] border-[#D8D6D0] hover:bg-[#DFDDD7]"
                            }`}
                          >
                            {grp.interviewType} · {grp.rubricVersion} (N={grp.count})
                          </button>
                        ))}
                      </div>
                    )}

                    {roleFilter === "all" && availableRolesInGroup.length > 1 && (
                      <div className="rounded-xl bg-[#EBEAE6] border border-[#C8BEB0] px-3.5 py-2 text-[11px] text-[#363636]">
                        Showing {displayedTrendPoints.length} interviews across multiple job roles in this rubric. Filter by a single role above to inspect progression within one role.
                      </div>
                    )}

                    {activeStats && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] p-3 neu-inset">
                          <p className="text-[11px] font-medium text-[#73716D]">Sample Size</p>
                          <p className="text-lg font-bold font-editorial text-[#1C1C1C]">
                            {activeStats.count}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] p-3 neu-inset">
                          <p className="text-[11px] font-medium text-[#73716D]">Average Score</p>
                          <p className="text-lg font-bold font-editorial text-[#1C1C1C]">
                            {activeStats.averageScore}/100
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] p-3 neu-inset">
                          <p className="text-[11px] font-medium text-[#73716D]">Latest Score</p>
                          <p className="text-lg font-bold font-editorial text-[#1C1C1C]">
                            {activeStats.latestScore}/100
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#EBEAE6] border border-[#D8D6D0] p-3 neu-inset">
                          <p className="text-[11px] font-medium text-[#73716D]">Score Change</p>
                          <p
                            className={`text-lg font-bold font-editorial ${
                              activeStats.deltaFromFirst === null
                                ? "text-[#73716D]"
                                : activeStats.deltaFromFirst > 0
                                ? "text-emerald-700"
                                : activeStats.deltaFromFirst < 0
                                ? "text-rose-700"
                                : "text-[#363636]"
                            }`}
                          >
                            {activeStats.deltaFromFirst === null
                              ? "Need 2+"
                              : `${activeStats.deltaFromFirst > 0 ? "+" : ""}${
                                  activeStats.deltaFromFirst
                                } pts`}
                          </p>
                        </div>
                      </div>
                    )}

                    <ScoreTrendChart
                      points={displayedTrendPoints}
                      onPointSelect={(pt) =>
                        navigate(`/interview-report/${pt.interviewId}`)
                      }
                    />
                  </section>

                  <section className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-4">
                    <div>
                      <h2 className="text-base font-bold text-[#1C1C1C]">
                        Topic Performance
                      </h2>
                      <p className="text-xs text-[#73716D] mt-0.5">
                        Weighted mean across finalized assessment turns
                      </p>
                    </div>
                    {topicPerformance.length > 0 ? (
                      <TopicBarChart topics={topicPerformance.slice(0, 8)} />
                    ) : (
                      <p className="text-xs text-[#73716D]">
                        Topic metrics appear once answered turns are scored in completed reports.
                      </p>
                    )}
                  </section>
                </div>

                {/* 4. Strengths & Improvement Areas (derived strictly from topic metrics) */}
                {(strongestTopics.length > 0 || improvementTopics.length > 0) && (
                  <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-3">
                      <h2 className="text-sm font-bold text-[#1C1C1C]">
                        Consistent Strong Topics (75+)
                      </h2>
                      {strongestTopics.length > 0 ? (
                        <ul className="space-y-2 text-xs">
                          {strongestTopics.map((t) => (
                            <li
                              key={t.topic}
                              className="flex items-center justify-between bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl px-3.5 py-2.5"
                            >
                              <span className="font-semibold text-[#1C1C1C]">{t.topic}</span>
                              <span className="font-bold text-[#1C1C1C]">
                                {t.averageScore}/100 ({t.answeredCount} answered)
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#73716D]">
                          No topics have reached 75+ average across finalized reports yet.
                        </p>
                      )}
                    </div>

                    <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-3">
                      <h2 className="text-sm font-bold text-[#1C1C1C]">
                        Priority Areas for Practice (&lt;75)
                      </h2>
                      {improvementTopics.length > 0 ? (
                        <ul className="space-y-2 text-xs">
                          {improvementTopics.map((t) => (
                            <li
                              key={t.topic}
                              className="flex items-center justify-between bg-[#F5F4F0] border border-[#C8BEB0] rounded-xl px-3.5 py-2.5"
                            >
                              <span className="font-semibold text-[#1C1C1C]">{t.topic}</span>
                              <span className="font-bold text-[#363636]">
                                {t.averageScore}/100 ({t.answeredCount} answered)
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#73716D]">
                          All scored topics currently average 75 or higher.
                        </p>
                      )}
                    </div>
                  </section>
                )}

                {/* 5. Recent Completed Assessments */}
                <section className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 neu-elevated space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#1C1C1C]">
                      Recent Completed Assessments
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate("/interviews")}
                      className="text-xs font-semibold text-[#1C1C1C] underline underline-offset-4 hover:text-[#363636] cursor-pointer"
                    >
                      View Full Interview History →
                    </button>
                  </div>

                  <div className="divide-y divide-[#D8D6D0]">
                    {recentAssessments.map((item) => (
                      <div
                        key={item.reportId || item.interviewId}
                        className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#1C1C1C]">{item.targetRole}</p>
                          <p className="text-[#73716D] mt-0.5">
                            {item.interviewType} · Rubric {item.rubricVersion} ·{" "}
                            {moment(item.completedAt).format("MMM D, YYYY")}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <ScoreIndicator score={item.overallScore} kind="final" />
                          <button
                            type="button"
                            onClick={() => navigate(`/interview-report/${item.interviewId}`)}
                            className="h-9 px-3.5 rounded-xl border border-[#D8D6D0] bg-[#EBEAE6] font-semibold text-[#1C1C1C] hover:bg-[#DFDDD7] cursor-pointer transition-colors"
                          >
                            Open Report
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </ContentContainer>
    </AppShell>
  );
};

export default PerformanceAnalytics;
