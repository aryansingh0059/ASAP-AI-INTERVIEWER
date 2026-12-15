import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  LuCheck,
  LuClock,
  LuFileText,
  LuHistory,
  LuMic,
  LuPlay,
  LuShieldCheck,
  LuSparkles,
} from "react-icons/lu";

import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import PageHeader from "../../components/ui/PageHeader";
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

const MockInterviewSetup = () => {
  const { user, loading: authLoading } = useContext(UserContext);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedResumeId = searchParams.get("resumeId") || "";

  const [resumes, setResumes] = useState([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);

  const [selectedResumeId, setSelectedResumeId] = useState(requestedResumeId);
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
        const resumeRes = await axiosInstance
          .get(API_PATHS.RESUME.GET_ALL)
          .catch(() => ({ data: { resumes: [] } }));
        if (!active) return;

        const completedResumes = (resumeRes.data?.resumes || []).filter(
          (r) => r.processingStatus === "completed"
        );
        setResumes(completedResumes);
        if (requestedResumeId) {
          const matched = completedResumes.find((r) => r._id === requestedResumeId);
          if (matched && !targetRole) {
            setTargetRole(matched.structuredAnalysis?.suggestedRoles?.[0] || "");
          }
        }
      } finally {
        if (active) setIsLoadingInitial(false);
      }
    };

    loadData();
    return () => {
      active = false;
    };
  }, [user, requestedResumeId, targetRole]);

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
    <AppShell pageTitle="AI Mock Interview Setup">
      <ContentContainer>
        <PageHeader
          breadcrumbs={[
            { label: "Overview", to: "/dashboard" },
            { label: "AI Mock Interview" },
          ]}
          title="Interactive AI Mock Interview"
          badge={
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-[#EBEAE6] text-[#1C1C1C] border border-[#D8D6D0] px-2.5 py-0.5 rounded-full">
              <LuMic className="text-xs" aria-hidden="true" /> Adaptive Voice &amp; Text
            </span>
          }
          description="Simulate a realistic one-question-at-a-time interview under a server-enforced timer, with adaptive follow-up questions and detailed rubric evaluation."
          actions={
            <>
              <button
                type="button"
                onClick={() => navigate("/interviews")}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
              >
                <LuHistory className="text-sm text-[#5E5C58]" aria-hidden="true" />
                <span>Interview History</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/resumes")}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
              >
                <LuFileText className="text-sm text-[#363636]" aria-hidden="true" />
                <span>My Resumes</span>
              </button>
            </>
          }
        />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Step 1 & 2: Setup Form */}
        <form onSubmit={handleStart} className="lg:col-span-8 neu-elevated border border-[#D8D6D0] rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#1C1C1C] font-editorial">Step 1 &amp; 2: Interview Context &amp; Preferences</h2>
            <p className="text-xs text-[#5E5C58] mt-0.5">
              Suggested answers stay hidden during the active interview so you get authentic assessment feedback.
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
                className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] neu-inset border border-[#D8D6D0] rounded-xl focus:border-[#1C1C1C] focus:bg-[#FDFCF9]"
              />
            </div>

            <div>
              <label htmlFor="mock-setup-resume" className="block text-xs font-semibold text-[#363636] mb-1.5">
                Optional Analyzed Resume
              </label>
              <select
                id="mock-setup-resume"
                aria-label="Optional Analyzed Resume"
                value={selectedResumeId}
                onChange={(e) => handleSelectResume(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] border border-[#D8D6D0] rounded-xl neu-raised focus:border-[#1C1C1C]"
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
            <div className="neu-inset border border-[#D8D6D0] rounded-xl p-3.5 text-xs text-[#5E5C58] flex items-start gap-2">
              <LuShieldCheck className="text-[#1C1C1C] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[#1C1C1C]">Grounded Context Active: </span>
                {selectedResume.structuredAnalysis?.candidateSummary ||
                  selectedResume.fileMetadata?.originalName}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#363636] mb-1.5">
                Difficulty *
              </label>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTIES.map((level) => (
                  <button
                    type="button"
                    key={level}
                    aria-pressed={difficulty === level}
                    onClick={() => setDifficulty(level)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      difficulty === level
                        ? "neu-inset border-[#1C1C1C] text-[#1C1C1C]"
                        : "neu-raised border-[#D8D6D0] text-[#5E5C58] hover:bg-[#EBEAE6]"
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#363636] mb-1.5">
                Strict Interview Timer *
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {DURATIONS.map((mins) => (
                  <button
                    type="button"
                    key={mins}
                    aria-pressed={Number(durationMinutes) === mins}
                    onClick={() => setDurationMinutes(mins)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      Number(durationMinutes) === mins
                        ? "neu-inset border-[#1C1C1C] text-[#1C1C1C]"
                        : "neu-raised border-[#D8D6D0] text-[#5E5C58] hover:bg-[#EBEAE6]"
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#363636] mb-1.5">
              Interview Type *
            </label>
            <div className="flex flex-wrap gap-2">
              {INTERVIEW_TYPES.map((type) => (
                <button
                  type="button"
                  key={type}
                  aria-pressed={interviewType === type}
                  onClick={() => setInterviewType(type)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    interviewType === type
                      ? "neu-inset border-[#1C1C1C] text-[#1C1C1C]"
                      : "neu-raised border-[#D8D6D0] text-[#5E5C58] hover:bg-[#EBEAE6]"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#363636] mb-1.5">
                Focus Areas
              </label>
              <input
                type="text"
                value={focusAreas}
                onChange={(e) => setFocusAreas(e.target.value)}
                placeholder="e.g., REST APIs, Redis, React Hooks"
                className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] neu-inset border border-[#D8D6D0] rounded-xl focus:border-[#1C1C1C] focus:bg-[#FDFCF9]"
              />
            </div>

            <div>
              <label htmlFor="mock-setup-language" className="block text-xs font-semibold text-[#363636] mb-1.5">
                Language
              </label>
              <select
                id="mock-setup-language"
                aria-label="Interview Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] border border-[#D8D6D0] rounded-xl neu-raised focus:border-[#1C1C1C]"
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
                aria-pressed={interactionMode === "voice"}
                onClick={() => setInteractionMode("voice")}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  interactionMode === "voice"
                    ? "bg-[#1C1C1C] text-[#FDFCF9] border-[#1C1C1C]"
                    : "neu-raised text-[#1C1C1C] border-[#D8D6D0] hover:bg-[#EBEAE6]"
                }`}
              >
                <div className="text-xs font-bold flex items-center justify-between">
                  <span>Voice + Transcript Room</span>
                  {!speechSttSupported && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                      Text fallback
                    </span>
                  )}
                </div>
                <p className={`text-[11px] mt-1 ${interactionMode === "voice" ? "text-[#C8BEB0]" : "text-[#5E5C58]"}`}>
                  AI speaks questions, listens via mic (with permission), and lets you confirm transcripts.
                </p>
              </button>

              <button
                type="button"
                aria-pressed={interactionMode === "text"}
                onClick={() => setInteractionMode("text")}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  interactionMode === "text"
                    ? "bg-[#1C1C1C] text-[#FDFCF9] border-[#1C1C1C]"
                    : "neu-raised text-[#1C1C1C] border-[#D8D6D0] hover:bg-[#EBEAE6]"
                }`}
              >
                <div className="text-xs font-bold">Text-Only Interview</div>
                <p className={`text-[11px] mt-1 ${interactionMode === "text" ? "text-[#C8BEB0]" : "text-[#5E5C58]"}`}>
                  Read questions and type responses directly without activating microphone capture.
                </p>
              </button>
            </div>
            {interactionMode === "voice" && (
              <p className="text-[11px] text-[#5E5C58] mt-2">
                Privacy notice: Browser Speech Recognition may stream microphone audio to your browser vendor&apos;s remote speech service. ASAP AI Interviewer does not record or store raw audio.
              </p>
            )}
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
              {formError}
            </p>
          )}

          <div className="pt-2 border-t border-[#D8D6D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-[11px] text-[#5E5C58] inline-flex items-center gap-1.5">
              <LuClock className="text-xs" />
              Server timer begins immediately when question 1 loads.
            </span>
            <button
              type="submit"
              disabled={isStarting}
              className="inline-flex items-center justify-center gap-2 bg-[#111111] text-[#FDFCF9] text-sm font-semibold px-6 h-11 rounded-xl hover:bg-[#363636] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isStarting ? <SpinnerLoader /> : <LuPlay />}
              {isStarting ? "Starting Interview..." : "Start Interactive Interview"}
            </button>
          </div>
        </form>

        {/* Step 3: Configuration Review & Assessment Info */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-[#1C1C1C] text-[#FDFCF9] border border-[#363636] rounded-2xl p-6 shadow-md space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#363636] text-[#C8BEB0] flex items-center justify-center shrink-0">
                <LuSparkles className="text-lg" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold font-editorial">Step 3: Review &amp; Start</h2>
                <p className="text-xs text-[#C8BEB0]">Session Summary</p>
              </div>
            </div>

            {isLoadingInitial ? (
              <div className="py-4 flex items-center gap-2 text-xs text-[#C8BEB0]">
                <SpinnerLoader /> Loading resumes...
              </div>
            ) : (
              <dl className="space-y-2.5 text-xs border-t border-[#363636] pt-3">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#C8BEB0]">Target Role</dt>
                  <dd className="font-semibold text-[#FDFCF9] text-right truncate max-w-[180px]">
                    {targetRole.trim() || "Required on left"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#C8BEB0]">Resume Context</dt>
                  <dd className="font-semibold text-[#FDFCF9] text-right truncate max-w-[180px]">
                    {selectedResume ? selectedResume.fileMetadata?.originalName : "General Role"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#C8BEB0]">Format &amp; Difficulty</dt>
                  <dd className="font-semibold text-[#FDFCF9]">
                    {interviewType} · {difficulty}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#C8BEB0]">Timer &amp; Input</dt>
                  <dd className="font-semibold text-[#FDFCF9]">
                    {durationMinutes} min · {interactionMode === "voice" ? "Voice + Text" : "Text Only"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#C8BEB0]">Language</dt>
                  <dd className="font-semibold text-[#FDFCF9]">
                    {language === "Other" ? customLanguage.trim() || "Custom" : language}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#1C1C1C]">What Happens Next</h3>
            <ul className="space-y-2 text-xs text-[#5E5C58]">
              <li className="flex items-start gap-2">
                <LuCheck className="text-[#1C1C1C] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Questions adapt with follow-ups based on your answers.</span>
              </li>
              <li className="flex items-start gap-2">
                <LuCheck className="text-[#1C1C1C] shrink-0 mt-0.5" aria-hidden="true" />
                <span>All progress auto-saves so you can reconnect anytime.</span>
              </li>
              <li className="flex items-start gap-2">
                <LuCheck className="text-[#1C1C1C] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Finishing triggers a full weighted assessment report.</span>
              </li>
            </ul>

            <button
              type="button"
              onClick={() => navigate("/interviews")}
              className="w-full h-9 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer mt-2"
            >
              View Past Interviews →
            </button>
          </div>
        </div>
      </div>
      </ContentContainer>
    </AppShell>
  );
};

export default MockInterviewSetup;
