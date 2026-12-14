import React, { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import moment from "moment";
import {
  LuArrowRight,
  LuAward,
  LuBookOpen,
  LuBrainCircuit,
  LuFileText,
  LuLayoutList,
  LuMic,
  LuPin,
  LuPlus,
  LuSparkles,
} from "react-icons/lu";
import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import StatCard from "../../components/ui/StatCard";
import PreparationModeCard from "../../components/ui/PreparationModeCard";
import StatusBadge from "../../components/ui/StatusBadge";
import ScoreIndicator from "../../components/ui/ScoreIndicator";
import EmptyState from "../../components/ui/EmptyState";
import LoadingSkeleton from "../../components/ui/LoadingSkeleton";
import ErrorState from "../../components/ui/ErrorState";
import Modal from "../../components/Modal";
import CreateSessionForm from "./CreateSessionForm";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import { UserContext } from "../../context/userContext";

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useContext(UserContext);

  const [openCreateModal, setOpenCreateModal] = useState(false);
  const [recentSessions, setRecentSessions] = useState([]);
  const [stats, setStats] = useState({
    totalSessions: 0,
    totalQuestions: 0,
    totalPinnedQuestions: 0,
    rolesPracticed: [],
  });
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadDashboard = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [sessionsRes, statsRes, analyticsRes] = await Promise.all([
        axiosInstance.get(API_PATHS.SESSION.GET_ALL),
        axiosInstance.get(API_PATHS.SESSION.GET_STATS),
        axiosInstance.get(API_PATHS.REPORT.ANALYTICS),
      ]);

      const sessionsList = Array.isArray(sessionsRes.data) ? sessionsRes.data : [];
      setRecentSessions(sessionsList.slice(0, 4));

      if (statsRes.data?.success && statsRes.data?.stats) {
        setStats(statsRes.data.stats);
      }
      setAnalytics(analyticsRes.data || null);
    } catch (err) {
      setLoadError(
        err?.response?.data?.message ||
          "Could not load your overview dashboard. Please retry."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const firstName = (user?.name || "there").trim().split(/\s+/)[0];
  const recentCompletedAssessments = (analytics?.assessments?.scoreTrend || [])
    .slice()
    .reverse()
    .slice(0, 4);

  return (
    <AppShell pageTitle="Overview">
      <ContentContainer className="space-y-8">
        {/* 1 & 2. Welcome Banner + Featured Start AI Mock Interview Action */}
        <section className="rounded-2xl bg-[#1C1C1C] text-[#FDFCF9] p-6 sm:p-8 border border-[#363636] shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#C8BEB0] bg-[#363636] border border-[#73716D]/40 px-3 py-1 rounded-full">
              <LuSparkles className="text-xs" aria-hidden="true" /> AI Interview Preparation Studio
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {firstName}
            </h1>
            <p className="text-sm text-[#C8BEB0] leading-relaxed">
              Choose structured domain Q&amp;A, personalized resume-grounded practice, or run a live interactive AI mock interview with rubric scoring and detailed feedback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate("/mock-interview/new")}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#FDFCF9] text-[#111111] text-xs font-bold hover:bg-[#EBEAE6] transition-colors cursor-pointer"
            >
              <LuMic className="text-sm" aria-hidden="true" />
              <span>Start AI Mock Interview</span>
              <LuArrowRight className="text-sm" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setOpenCreateModal(true)}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#363636] border border-[#73716D]/40 text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636]/80 transition-colors cursor-pointer"
            >
              <LuPlus className="text-sm" aria-hidden="true" />
              <span>Quick Domain Session</span>
            </button>
          </div>
        </section>

        {loadError && (
          <ErrorState
            title="Overview data partially unavailable"
            message={loadError}
            onRetry={loadDashboard}
          />
        )}

        {/* 3. Compact Overview Statistics */}
        <section aria-label="Overview statistics">
          {loading ? (
            <LoadingSkeleton rows={4} variant="cards" label="Loading workspace overview" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="Practice Sessions"
                value={stats.totalSessions ?? 0}
                hint={`${stats.rolesPracticed?.length || 0} roles practiced`}
                icon={<LuLayoutList className="text-lg" />}
                tone="slate"
              />
              <StatCard
                label="Generated Questions"
                value={stats.totalQuestions ?? 0}
                hint={`${stats.totalPinnedQuestions ?? 0} pinned for review`}
                icon={<LuPin className="text-lg" />}
                tone="emerald"
              />
              <StatCard
                label="Interactive Interviews"
                value={analytics?.interactiveInterviews?.total ?? 0}
                hint={`${analytics?.interactiveInterviews?.completed ?? 0} completed sessions`}
                icon={<LuMic className="text-lg" />}
                tone="indigo"
              />
              <StatCard
                label="Completed Assessments"
                value={analytics?.assessments?.completedReports ?? 0}
                hint={
                  analytics?.assessments?.processingReports > 0
                    ? `${analytics.assessments.processingReports} generating now`
                    : "Detailed rubric reports"
                }
                icon={<LuAward className="text-lg" />}
                tone="violet"
              />
            </div>
          )}
        </section>

        {/* 4. Three Interview Preparation Modes */}
        <section aria-label="Interview preparation modes" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#1C1C1C]">
                Choose How You Want to Prepare
              </h2>
              <p className="text-xs text-[#73716D] mt-0.5">
                Three focused modes designed for self-paced study, resume tailoring, and timed mock evaluation.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <PreparationModeCard
              icon={<LuBrainCircuit className="text-lg" />}
              title="Domain & Stack Practice"
              badgeLabel="Self-Paced Q&A"
              description="Generate tailored technical interview Q&As organized around your target role, experience level, and technology stack."
              highlights={[
                "Role and experience customization",
                "Core technical & architecture questions",
                "Suggested answers and deep concept explanations",
              ]}
              actionLabel="Start Practice"
              onAction={() => navigate("/domain-practice")}
            />

            <PreparationModeCard
              icon={<LuFileText className="text-lg" />}
              title="Resume-Based Practice"
              badgeLabel="Personalized"
              description="Practice interview questions grounded directly in your uploaded PDF resume, projects, and optional job descriptions."
              highlights={[
                "Resume-grounded skills & project questions",
                "Difficulty and interview type preferences",
                "Targeted follow-up preparation notes",
              ]}
              actionLabel="Start Resume Practice"
              onAction={() => navigate("/resume-prep/new")}
              secondaryAction={
                <button
                  type="button"
                  onClick={() => navigate("/resumes")}
                  className="h-10 px-3 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer shrink-0"
                >
                  My Resumes
                </button>
              }
            />

            <PreparationModeCard
              featured
              icon={<LuMic className="text-lg" />}
              title="Interactive AI Mock Interview"
              badgeLabel="Flagship Experience"
              description="Simulate a realistic one-question-at-a-time timed interview with voice or text interaction, adaptive follow-ups, and structured scoring."
              highlights={[
                "Voice & text interaction modes",
                "Adaptive follow-up questioning & strict timer",
                "Weighted rubric scoring & improvement plan",
              ]}
              actionLabel="Start AI Mock Interview"
              onAction={() => navigate("/mock-interview/new")}
            />
          </div>
        </section>

        {/* 5 & 6 & 7. Concise Recent Practice Activity + Recent Completed Assessments + Quick Links */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Practice Activity */}
          <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#1C1C1C]">
                  Recent Practice Activity
                </h2>
                <p className="text-xs text-[#73716D] mt-0.5">
                  Latest self-paced domain and resume Q&amp;A sessions
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/sessions")}
                className="text-xs font-semibold text-[#1C1C1C] hover:underline cursor-pointer shrink-0"
              >
                View All →
              </button>
            </div>

            {recentSessions.length === 0 ? (
              <EmptyState
                icon={<LuBookOpen className="text-xl" />}
                title="No practice sessions yet"
                description="Start a domain or resume-based session to begin building your question library."
                action={
                  <button
                    type="button"
                    onClick={() => navigate("/domain-practice")}
                    className="h-9 px-4 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer"
                  >
                    Create First Session
                  </button>
                }
              />
            ) : (
              <div className="divide-y divide-[#D8D6D0]">
                {recentSessions.map((session) => (
                  <button
                    key={session._id}
                    type="button"
                    onClick={() => navigate(`/interview-prep/${session._id}`)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#EBEAE6]/60 rounded-xl px-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-[#1C1C1C] truncate">
                          {session.role}
                        </p>
                        <StatusBadge status={session.generationStatus || "completed"} />
                      </div>
                      <p className="text-xs text-[#73716D] mt-0.5 truncate">
                        {session.mode === "resume" ? "Resume Practice" : "Domain Practice"} ·{" "}
                        {session.topicsToFocus}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-semibold text-[#1C1C1C] block">
                        {session.questions?.length || 0} Q&amp;As
                      </span>
                      <span className="text-[11px] text-[#73716D]">
                        {moment(session.updatedAt).format("MMM D")}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recent Completed Assessments */}
          <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#1C1C1C]">
                  Recent Completed Assessments
                </h2>
                <p className="text-xs text-[#73716D] mt-0.5">
                  Finalized interactive interview evaluation reports
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate("/interviews")}
                  className="text-xs font-semibold text-[#73716D] hover:text-[#1C1C1C] cursor-pointer"
                >
                  History
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/analytics")}
                  className="text-xs font-semibold text-[#1C1C1C] hover:underline cursor-pointer"
                >
                  Analytics →
                </button>
              </div>
            </div>

            {recentCompletedAssessments.length === 0 ? (
              <EmptyState
                icon={<LuAward className="text-xl" />}
                title="No completed assessments yet"
                description="Finish a live interactive AI mock interview to unlock weighted rubric breakdowns and personalized learning recommendations."
                action={
                  <button
                    type="button"
                    onClick={() => navigate("/mock-interview/new")}
                    className="h-9 px-4 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] cursor-pointer"
                  >
                    Start Mock Interview
                  </button>
                }
              />
            ) : (
              <div className="divide-y divide-[#D8D6D0]">
                {recentCompletedAssessments.map((item) => (
                  <button
                    key={item.reportId || item.interviewId}
                    type="button"
                    onClick={() => navigate(`/interview-report/${item.interviewId}`)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#EBEAE6]/60 rounded-xl px-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1C1C1C] truncate">
                        {item.targetRole}
                      </p>
                      <p className="text-xs text-[#73716D] mt-0.5">
                        {item.interviewType} · {moment(item.completedAt).format("MMM D, YYYY")}
                      </p>
                    </div>
                    <div className="shrink-0">
                      <ScoreIndicator score={item.overallScore} kind="final" size="sm" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </ContentContainer>

      {/* Quick Create Domain Session Modal */}
      <Modal
        isOpen={openCreateModal}
        onClose={() => setOpenCreateModal(false)}
        hideHeader
      >
        <CreateSessionForm />
      </Modal>
    </AppShell>
  );
};

export default Dashboard;
