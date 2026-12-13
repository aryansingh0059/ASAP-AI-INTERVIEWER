import React, { useEffect, useRef, useState } from 'react'
import { LuPlus, LuBrainCircuit, LuLayoutList, LuBookOpen, LuPin, LuBriefcase, LuFileText, LuMic, LuSparkles } from "react-icons/lu";
import { CARD_BG } from "../../utils/data";
import toast from "react-hot-toast";
import DashboardLayout from '../../components/layouts/DashboardLayout';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../../utils/axiosInstance';
import { API_PATHS } from '../../utils/apiPaths';
import SummaryCard from '../../components/Cards/SummaryCard';
import moment from "moment";
import Modal from '../../components/Modal';
import CreateSessionForm from './CreateSessionForm';
import DeleteAlertContent from '../../components/DeleteAlertContent';


const Dashboard = () => {
  const navigate = useNavigate();
  const videoRef = useRef(null);

  const [openCreateModal, setOpenCreateModal] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [modeFilter, setModeFilter] = useState("all");
  const [isVideoLoaded, setIsVideoLoaded] = useState(false);
  const [stats, setStats] = useState({
    totalSessions: 0,
    totalQuestions: 0,
    totalPinnedQuestions: 0,
    rolesPracticed: [],
  });

  const [openDeleteAlert, setOpenDeleteAlert] = useState({
    open: false,
    data: null,
  });

  const fetchAllSessions = async () => {
    try {
      const response = await axiosInstance.get(API_PATHS.SESSION.GET_ALL);
      setSessions(response.data);
    } catch (error) {
      console.error("Error fetching session data:", error);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await axiosInstance.get(API_PATHS.SESSION.GET_STATS);
      if (response.data?.success) {
        setStats(response.data.stats);
      }
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  };

  const deleteSession = async (sessionData) => {
    try {
      await axiosInstance.delete(API_PATHS.SESSION.DELETE(sessionData?._id));
      toast.success("Session Deleted Successfully");
      setOpenDeleteAlert({ open: false, data: null });
      fetchAllSessions();
    } catch (error) {
      console.error("Error deleting session data:", error);
    }
  };

  useEffect(() => {
    fetchAllSessions();
    fetchStats();
  }, []);

  // Ensure video loops perfectly
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    const playVideo = () => video.play().catch(() => {});
    playVideo();
    video.addEventListener('ended', playVideo);
    return () => video.removeEventListener('ended', playVideo);
  }, []);

  return (
    <DashboardLayout>
      <div className="w-full min-h-screen bg-white">

        {/* ─── Hero / Video Section ─── */}
        <section className="relative w-full overflow-hidden bg-black">
          {/* Ambient glow */}
          <div className="absolute inset-0 pointer-events-none z-0">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-white/5 blur-[120px] rounded-full" />
          </div>

          {/* Video */}
          <div className="relative z-10 flex items-center justify-center px-4 py-8 md:py-12">
            <div
              className="relative w-full max-w-5xl rounded-2xl overflow-hidden video-glow animate-fade-in-up"
              style={{ aspectRatio: '16/9' }}
            >
              {/* Overlay gradient for premium look */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-black/10 z-10 pointer-events-none rounded-2xl" />

              {/* Loading placeholder */}
              {!isVideoLoaded && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-gray-950 rounded-2xl">
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-white/80 animate-spin" />
                    <span className="text-white/50 text-xs tracking-widest uppercase">Loading</span>
                  </div>
                </div>
              )}

              <video
                ref={videoRef}
                src="/Ai.mp4"
                autoPlay
                loop
                muted
                playsInline
                onCanPlay={() => setIsVideoLoaded(true)}
                className={`w-full h-full object-cover rounded-2xl transition-opacity duration-700 ${isVideoLoaded ? 'opacity-100' : 'opacity-0'}`}
              />

              {/* Bottom caption bar */}
              <div className="absolute bottom-0 left-0 right-0 z-20 p-4 flex items-center gap-2 bg-gradient-to-t from-black/70 to-transparent">
                <div className="flex items-center gap-2 text-white/90 text-xs font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  AI Interview Assistant · Live Preview
                </div>
              </div>
            </div>
          </div>

          {/* Stats strip */}
          <div className="relative z-10 border-t border-white/10 grid grid-cols-3 divide-x divide-white/10">
            {[
              { label: 'AI-Powered', value: 'Questions' },
              { label: 'Real-time', value: 'Feedback' },
              { label: 'Smart', value: 'Preparation' },
            ].map((stat, i) => (
              <div key={i} className={`flex flex-col items-center py-4 animate-fade-in-up`} style={{ animationDelay: `${i * 0.1 + 0.2}s`, opacity: 0 }}>
                <span className="text-white text-sm font-bold">{stat.value}</span>
                <span className="text-white/40 text-[11px] tracking-wide uppercase mt-0.5">{stat.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ─── Stats Bar ─── */}
        <section className="w-full bg-gradient-to-r from-gray-950 via-gray-900 to-gray-950 border-b border-white/10">
          <div className="container mx-auto px-4 py-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                {
                  icon: <LuLayoutList className="text-xl" />,
                  label: "Total Sessions",
                  value: stats.totalSessions,
                  color: "text-blue-400",
                  bg: "bg-blue-400/10",
                },
                {
                  icon: <LuBookOpen className="text-xl" />,
                  label: "Total Questions",
                  value: stats.totalQuestions,
                  color: "text-emerald-400",
                  bg: "bg-emerald-400/10",
                },
                {
                  icon: <LuPin className="text-xl" />,
                  label: "Pinned Questions",
                  value: stats.totalPinnedQuestions,
                  color: "text-yellow-400",
                  bg: "bg-yellow-400/10",
                },
                {
                  icon: <LuBriefcase className="text-xl" />,
                  label: "Roles Practiced",
                  value: stats.rolesPracticed?.length || 0,
                  color: "text-purple-400",
                  bg: "bg-purple-400/10",
                },
              ].map((stat, i) => (
                <div
                  key={i}
                  className="flex items-center gap-4 bg-white/5 hover:bg-white/8 border border-white/10 rounded-2xl px-5 py-4 transition-all duration-200 animate-fade-in-up"
                  style={{ animationDelay: `${i * 0.08}s`, opacity: 0 }}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${stat.bg} ${stat.color} shrink-0`}>
                    {stat.icon}
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white leading-none">{stat.value}</p>
                    <p className="text-white/40 text-xs mt-1 font-medium tracking-wide">{stat.label}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── Sessions Section ─── */}
        <section className="w-9/10 container mx-auto px-4 pt-10 pb-28">

          {/* ─── Interview Modes Hub (Mode 1, Mode 2, Reserved Mode 3) ─── */}
          <div className="mb-10 animate-fade-in-up">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-black tracking-tight">Interview Preparation Modes</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Choose domain-focused Q&amp;A, personalized resume-grounded prep, or upcoming voice mock interviews.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Mode 1: Existing Domain-Based Prep */}
              <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="w-9 h-9 rounded-xl bg-gray-100 text-black flex items-center justify-center">
                      <LuBrainCircuit className="text-lg" />
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-full">
                      Mode 1 · Classic
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-black">Domain &amp; Stack Prep</h3>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    Generate tailored role, experience, and technology-stack Q&amp;A sessions with deep concept explanations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenCreateModal(true)}
                  className="mt-4 w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-black text-white py-2.5 px-4 rounded-xl hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  <LuPlus className="text-sm" /> Start Domain Prep
                </button>
              </div>

              {/* Mode 2: New Resume-Based Prep */}
              <div className="bg-white border border-black/20 rounded-2xl p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center">
                      <LuFileText className="text-lg" />
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-black px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                      <LuSparkles className="text-[10px]" /> Mode 2 · Personalized
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-black">Resume-Based Prep</h3>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    Upload a PDF resume, choose difficulty &amp; interview type, and practice questions grounded in your projects.
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate("/resume-prep/new")}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-black text-white py-2.5 px-3 rounded-xl hover:bg-gray-800 transition-colors cursor-pointer"
                  >
                    <LuSparkles className="text-xs" /> Configure Prep
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/resumes")}
                    className="text-xs font-semibold bg-gray-100 text-black py-2.5 px-3 rounded-xl border border-gray-200 hover:bg-gray-200 transition-colors cursor-pointer"
                  >
                    Resumes
                  </button>
                </div>
              </div>

              {/* Mode 3: Interactive AI Mock Interview (Phase 6A Text Mode Live) */}
              <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center">
                      <LuMic className="text-lg" />
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-black px-2.5 py-0.5 rounded-full">
                      Mode 3 · Live Mock
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-black">Interactive AI Interview</h3>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    Timed, one-question-at-a-time adaptive LangGraph interview with follow-ups and 6-axis scoring.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/mock-interview/new")}
                  className="mt-4 w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-black text-white py-2.5 px-4 rounded-xl hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  <LuMic className="text-xs" /> Start Mock Interview
                </button>
              </div>
            </div>
          </div>

          {/* Section header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 animate-fade-in-up-delay-1">
            <div>
              <h2 className="text-2xl font-bold text-black tracking-tight">Your Sessions</h2>
              <p className="text-gray-400 text-sm mt-1">
                {sessions.length === 0
                  ? 'No sessions yet — create your first one'
                  : `${sessions.length} session${sessions.length > 1 ? 's' : ''} ready to practice`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Mode filter tabs */}
              <div className="inline-flex items-center bg-gray-100 p-1 rounded-full border border-gray-200">
                {[
                  { key: "all", label: "All" },
                  { key: "domain", label: "Domain" },
                  { key: "resume", label: "Resume" },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setModeFilter(tab.key)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
                      modeFilter === tab.key
                        ? "bg-black text-white"
                        : "text-gray-600 hover:text-black"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                className="flex items-center gap-2 bg-gray-100 text-black text-sm font-semibold px-4 py-2.5 rounded-full border border-gray-200 hover:bg-gray-200 transition-all duration-200 cursor-pointer"
                onClick={() => navigate("/resume-prep/new")}
              >
                <LuFileText className="text-base" />
                <span>Resume Prep</span>
              </button>
              <button
                className="hidden md:flex items-center gap-2 bg-black text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-gray-800 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                onClick={() => setOpenCreateModal(true)}
              >
                <LuPlus className="text-base" />
                New Session
              </button>
            </div>
          </div>

          {/* Empty state */}
          {sessions.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24 animate-fade-in-up-delay-2">
              <div className="w-20 h-20 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-center mb-5 animate-float shadow-md">
                <LuBrainCircuit className="text-3xl text-gray-300" />
              </div>
              <h3 className="text-lg font-semibold text-gray-800 mb-2">No sessions yet</h3>
              <p className="text-gray-400 text-sm text-center max-w-xs mb-6 leading-relaxed">
                Create your first AI interview session and start practicing with personalized questions.
              </p>
              <button
                className="flex items-center gap-2 bg-black text-white text-sm font-semibold px-6 py-2.5 rounded-full hover:bg-gray-800 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 cursor-pointer"
                onClick={() => setOpenCreateModal(true)}
              >
                <LuPlus className="text-base" />
                Create Session
              </button>
            </div>
          )}

          {/* Session cards grid */}
          {sessions.length > 0 && (() => {
            const visibleSessions =
              modeFilter === "all"
                ? sessions
                : sessions.filter((s) => (s?.mode || "domain") === modeFilter);

            if (visibleSessions.length === 0) {
              return (
                <div className="text-center py-14 bg-gray-50 border border-gray-100 rounded-2xl">
                  <p className="text-sm font-semibold text-gray-700">
                    No {modeFilter === "resume" ? "Resume Prep" : "Domain Prep"} sessions yet
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    Switch tabs above or start a new session.
                  </p>
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
                {visibleSessions.map((data, index) => (
                  <div
                    key={data?._id}
                    className="animate-fade-in-up"
                    style={{ animationDelay: `${index * 0.07 + 0.15}s`, opacity: 0 }}
                  >
                    <SummaryCard
                      colors={CARD_BG[index % CARD_BG.length]}
                      mode={data?.mode || "domain"}
                      interviewConfig={data?.interviewConfig}
                      generationStatus={data?.generationStatus}
                      role={data?.role || ""}
                      topicsToFocus={data?.topicsToFocus || ""}
                      experience={data?.experience || "-"}
                      questions={data?.questions?.length || "-"}
                      description={data?.description || ""}
                      lastUpdated={
                        data?.updatedAt
                          ? moment(data.updatedAt).format("Do MMM YYYY")
                          : ""
                      }
                      onSelect={() => navigate(`/interview-prep/${data?._id}`)}
                      onDelete={() => setOpenDeleteAlert({ open: true, data })}
                    />
                  </div>
                ))}
              </div>
            );
          })()}
        </section>

        {/* ─── FAB ─── */}
        <button
          className='flex items-center justify-center gap-2.5 bg-black text-sm font-semibold text-white px-6 py-3 rounded-full hover:bg-gray-800 transition-all duration-200 cursor-pointer shadow-xl hover:shadow-2xl hover:-translate-y-1 active:translate-y-0 fixed bottom-8 right-6 z-40 md:hidden'
          onClick={() => setOpenCreateModal(true)}
        >
          <LuPlus className='text-xl text-white' />
          <span className='hidden sm:inline'>Add New</span>
        </button>
      </div>

      {/* ─── Modals ─── */}
      <Modal
        isOpen={openCreateModal}
        onClose={() => setOpenCreateModal(false)}
        hideHeader
      >
        <div>
          <CreateSessionForm />
        </div>
      </Modal>

      <Modal
        isOpen={openDeleteAlert?.open}
        onClose={() => setOpenDeleteAlert({ open: false, data: null })}
        title="Delete Alert"
      >
        <div className="w-[30vw]">
          <DeleteAlertContent
            content="Are you sure you want to delete this session detail?"
            onDelete={() => deleteSession(openDeleteAlert.data)}
          />
        </div>
      </Modal>
    </DashboardLayout>
  );
};

export default Dashboard;
