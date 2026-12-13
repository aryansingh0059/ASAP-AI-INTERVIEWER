import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import moment from "moment";
import toast from "react-hot-toast";
import {
  LuArrowLeft,
  LuAward,
  LuClock,
  LuFileText,
  LuMic,
  LuPlay,
  LuShieldCheck,
  LuSparkles,
} from "react-icons/lu";

import DashboardLayout from "../../components/layouts/DashboardLayout";
import SpinnerLoader from "../../components/Loader/SpinnerLoader";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];
const INTERVIEW_TYPES = ["Technical", "HR", "Behavioral", "Project-Based", "Mixed"];
const DURATIONS = [10, 15, 20, 30, 45, 60];
const LANGUAGES = ["English", "Hindi", "Spanish", "French", "German"];

const createIdempotencyKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `mi-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const STATUS_STYLES = {
  in_progress: "bg-black text-white",
  completed: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  expired: "bg-amber-50 text-amber-700 border border-amber-200",
  ended_early: "bg-gray-100 text-gray-700 border border-gray-200",
  failed: "bg-rose-50 text-rose-700 border border-rose-200",
};

const MockInterviewSetup = () => {
  const { user, loading: authLoading } = useContext(UserContext);
  const navigate = useNavigate();

  const [resumes, setResumes] = useState([]);
  const [pastInterviews, setPastInterviews] = useState([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);

  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [interviewType, setInterviewType] = useState("Mixed");
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [focusAreas, setFocusAreas] = useState("");
  const [language, setLanguage] = useState("English");
  const [customLanguage, setCustomLanguage] = useState("");
  const [interactionMode, setInteractionMode] = useState(() =>
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
      ? "voice"
      : "text"
  );

  const speechSttSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const [isStarting, setIsStarting] = useState(false);
  const [formError, setFormError] = useState("");
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/");
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadData = async () => {
      try {
        setIsLoadingInitial(true);
        const [resumeRes, interviewRes] = await Promise.all([
          axiosInstance.get(API_PATHS.RESUME.GET_ALL).catch(() => ({ data: { resumes: [] } })),
          axiosInstance.get(API_PATHS.MOCK_INTERVIEW.GET_ALL).catch(() => ({ data: { interviews: [] } })),
        ]);
        if (!active) return;

        const completedResumes = (resumeRes.data?.resumes || []).filter(
          (r) => r.processingStatus === "completed"
        );
        setResumes(completedResumes);
        setPastInterviews(interviewRes.data?.interviews || []);
      } finally {
        if (active) setIsLoadingInitial(false);
      }
    };

    loadData();
    return () => {
      active = false;
    };
  }, [user]);

  const selectedResume = useMemo(
    () => resumes.find((r) => r._id === selectedResumeId) || null,
    [resumes, selectedResumeId]
  );

  const handleSelectResume = (id) => {
    setSelectedResumeId(id);
    idempotencyKeyRef.current = createIdempotencyKey();
    const doc = resumes.find((r) => r._id === id);
    if (doc) {
      if (!targetRole && doc.targetRoleHint) {
        setTargetRole(doc.targetRoleHint);
      }
      const topics = doc.structuredAnalysis?.suggestedFocusTopics || [];
      if (!focusAreas && topics.length > 0) {
        setFocusAreas(topics.slice(0, 4).join(", "));
      }
    }
  };

  const handleStart = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!targetRole.trim()) {
      setFormError("Target job role is required.");
      return;
    }

    const finalLanguage =
      language === "Other" ? customLanguage.trim() : language.trim();
    if (!finalLanguage) {
      setFormError("Please specify an interview language.");
      return;
    }

    try {
      setIsStarting(true);
      const res = await axiosInstance.post(
        API_PATHS.MOCK_INTERVIEW.CREATE,
        {
          resumeId: selectedResumeId || null,
          targetRole: targetRole.trim(),
          difficulty,
          interviewType,
          durationMinutes: Number(durationMinutes),
          focusAreas: focusAreas.trim(),
          language: finalLanguage,
          interactionMode,
          idempotencyKey: idempotencyKeyRef.current,
        },
        { timeout: 60000 }
      );

      const interview = res.data?.interview;
      if (interview?._id) {
        toast.success("Interactive mock interview started!");
        navigate(`/mock-interview/${interview._id}`);
      }
    } catch (err) {
      setFormError(
        err?.response?.data?.message ||
          "Failed to initialize mock interview. Please try again."
      );
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="bg-black text-white">
        <div className="w-9/10 container mx-auto px-4 py-8">
          <button
            onClick={() => navigate("/dashboard")}
            className="inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white mb-4 transition-colors cursor-pointer"
          >
            <LuArrowLeft /> Back to Dashboard
          </button>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 bg-white/10 border border-white/10 rounded-full px-3 py-1 mb-2.5">
                <LuMic className="text-xs text-white/80" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-white/75">
                  Mode 3 · Stateful LangGraph Mock Interview
                </span>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
                Interactive AI Mock Interview
              </h1>
              <p className="text-sm text-white/55 mt-1 max-w-2xl">
                Practice one question at a time under a server-enforced timer with adaptive follow-ups and structured 6-axis evaluation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/resumes")}
              className="self-start md:self-auto inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold px-4 py-2.5 rounded-full transition-colors cursor-pointer"
            >
              <LuFileText className="text-sm" />
              Manage Resumes
            </button>
          </div>
        </div>
      </div>

      <div className="w-9/10 container mx-auto px-4 py-8 pb-20 grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Setup Form */}
        <form onSubmit={handleStart} className="lg:col-span-7 bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-bold text-black">Configure Live Assessment</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Suggested answers stay hidden during the session so you get realistic interview conditions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Target Job Role *
              </label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => {
                  setTargetRole(e.target.value);
                  idempotencyKeyRef.current = createIdempotencyKey();
                }}
                placeholder="e.g., Backend Engineer, Frontend Developer"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Optional Analyzed Resume
              </label>
              <select
                value={selectedResumeId}
                onChange={(e) => handleSelectResume(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-black"
              >
                <option value="">No resume (Role &amp; focus topics only)</option>
                {resumes.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.fileMetadata?.originalName || "Resume.pdf"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedResume && (
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 text-xs text-gray-600 flex items-start gap-2">
              <LuShieldCheck className="text-black shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-black">Grounded Context Active: </span>
                {selectedResume.structuredAnalysis?.candidateSummary ||
                  selectedResume.fileMetadata?.originalName}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Difficulty *
              </label>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTIES.map((level) => (
                  <button
                    type="button"
                    key={level}
                    onClick={() => setDifficulty(level)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      difficulty === level
                        ? "bg-black text-white border-black"
                        : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Strict Interview Timer *
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {DURATIONS.map((mins) => (
                  <button
                    type="button"
                    key={mins}
                    onClick={() => setDurationMinutes(mins)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      Number(durationMinutes) === mins
                        ? "bg-black text-white border-black"
                        : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Interview Type *
            </label>
            <div className="flex flex-wrap gap-2">
              {INTERVIEW_TYPES.map((type) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => setInterviewType(type)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    interviewType === type
                      ? "bg-black text-white border-black"
                      : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Focus Areas
              </label>
              <input
                type="text"
                value={focusAreas}
                onChange={(e) => setFocusAreas(e.target.value)}
                placeholder="e.g., REST APIs, Redis, React Hooks"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-black"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
                <option value="Other">Other</option>
              </select>
              {language === "Other" && (
                <input
                  type="text"
                  value={customLanguage}
                  onChange={(e) => setCustomLanguage(e.target.value)}
                  placeholder="Enter language"
                  className="mt-2 w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Interaction Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setInteractionMode("voice")}
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  interactionMode === "voice"
                    ? "bg-black text-white border-black"
                    : "bg-gray-50 text-gray-800 border-gray-200 hover:bg-gray-100"
                }`}
              >
                <div className="text-xs font-bold flex items-center justify-between">
                  <span>Voice + Transcript Room</span>
                  {!speechSttSupported && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      Text fallback
                    </span>
                  )}
                </div>
                <p className={`text-[11px] mt-1 ${interactionMode === "voice" ? "text-white/70" : "text-gray-500"}`}>
                  AI speaks questions, listens via mic (with permission), and lets you confirm transcripts.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setInteractionMode("text")}
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  interactionMode === "text"
                    ? "bg-black text-white border-black"
                    : "bg-gray-50 text-gray-800 border-gray-200 hover:bg-gray-100"
                }`}
              >
                <div className="text-xs font-bold">Text-Only Interview</div>
                <p className={`text-[11px] mt-1 ${interactionMode === "text" ? "text-white/70" : "text-gray-500"}`}>
                  Read questions and type responses directly without activating microphone capture.
                </p>
              </button>
            </div>
            {interactionMode === "voice" && (
              <p className="text-[11px] text-gray-500 mt-2">
                Privacy notice: Browser Speech Recognition may stream microphone audio to your browser vendor&apos;s remote speech service. ASAP AI Interviewer does not record or store raw audio.
              </p>
            )}
          </div>

          {formError && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
              {formError}
            </p>
          )}

          <div className="pt-2 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-[11px] text-gray-500 inline-flex items-center gap-1.5">
              <LuClock className="text-xs" />
              Server timer begins immediately when question 1 loads.
            </span>
            <button
              type="submit"
              disabled={isStarting}
              className="inline-flex items-center justify-center gap-2 bg-black text-white text-sm font-semibold px-6 py-3 rounded-full hover:bg-gray-800 disabled:opacity-50 transition-all cursor-pointer"
            >
              {isStarting ? <SpinnerLoader /> : <LuPlay />}
              {isStarting ? "Starting Interview..." : "Start Interactive Interview"}
            </button>
          </div>
        </form>

        {/* Recent Mock Interviews */}
        <div className="lg:col-span-5">
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-black">Recent Mock Interviews</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Resume active interviews or review completed scorecards.
                </p>
              </div>
              <LuAward className="text-lg text-gray-400" />
            </div>

            {isLoadingInitial ? (
              <div className="py-10 flex items-center justify-center text-xs text-gray-400 gap-2">
                <SpinnerLoader /> Loading history...
              </div>
            ) : pastInterviews.length === 0 ? (
              <div className="py-10 text-center bg-gray-50 border border-gray-100 rounded-xl px-4">
                <LuSparkles className="mx-auto text-xl text-gray-400 mb-2" />
                <p className="text-xs font-semibold text-gray-700">No mock interviews yet</p>
                <p className="text-[11px] text-gray-400 mt-1">
                  Configure and start your first timed LangGraph session on the left.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {pastInterviews.map((item) => {
                  const statusClass = STATUS_STYLES[item.status] || STATUS_STYLES.ended_early;
                  return (
                    <button
                      type="button"
                      key={item._id}
                      onClick={() => navigate(`/mock-interview/${item._id}`)}
                      className="w-full text-left p-3.5 rounded-xl border border-gray-200 hover:border-black transition-all cursor-pointer bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-black truncate">
                            {item.targetRole}
                          </p>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            {item.interviewType} · {item.difficulty} · {item.durationMinutes} min
                          </p>
                        </div>
                        <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full shrink-0 ${statusClass}`}>
                          {item.status === "in_progress"
                            ? "In Progress"
                            : item.status === "ended_early"
                            ? "Ended Early"
                            : item.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-gray-100 text-[11px] text-gray-500">
                        <span>{moment(item.createdAt).format("Do MMM, h:mm a")}</span>
                        {item.finalSummary ? (
                          <span className="font-bold text-black">
                            Score: {item.finalSummary.overallScore}/100
                          </span>
                        ) : (
                          <span className="font-semibold text-black">Resume →</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default MockInterviewSetup;
