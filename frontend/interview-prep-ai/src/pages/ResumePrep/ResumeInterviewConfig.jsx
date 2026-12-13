import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  LuArrowLeft,
  LuCheck,
  LuCircleAlert,
  LuClock,
  LuFileText,
  LuLayers,
  LuLoaderCircle,
  LuRefreshCw,
  LuShieldCheck,
  LuSparkles,
  LuUpload,
} from "react-icons/lu";

import DashboardLayout from "../../components/layouts/DashboardLayout";
import SpinnerLoader from "../../components/Loader/SpinnerLoader";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];
const INTERVIEW_TYPES = ["Technical", "HR", "Behavioral", "Project-Based", "Mixed"];
const DURATIONS = [10, 20, 30, 45, 60];
const QUESTION_COUNTS = [5, 10, 15, 20, 25];
const LANGUAGES = ["English", "Hindi", "Spanish", "French", "German"];

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 60;
const ACTIVE_SESSION_JOB_KEY = "asap_active_resume_session_id";
const ACTIVE_RESUME_JOB_KEY = "asap_active_resume_upload_for_config_id";

const RESUME_STAGE_LABELS = {
  queued: "Queued for background resume analysis...",
  retrieving_resume: "Retrieving secure PDF resume...",
  extracting_text: "Extracting text from PDF...",
  sanitizing_content: "Redacting PII & guarding untrusted text...",
  analyzing_profile: "Running LangChain resume profiling...",
  saving_results: "Validating & saving analysis...",
  completed: "Resume ready for personalized prep!",
  failed: "Resume analysis failed",
};

const SESSION_STAGE_LABELS = {
  queued: "Queued for background question generation...",
  preparing_context: "Preparing grounded resume context...",
  generating_questions: "Generating personalized Q&A via AI...",
  saving_questions: "Validating & saving interview questions...",
  completed: "Interview session ready!",
  failed: "Question generation failed",
};

const createIdempotencyKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `rs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const ResumeInterviewConfig = () => {
  const { user, loading: authLoading } = useContext(UserContext);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedResumeId = searchParams.get("resumeId") || "";

  const [resumes, setResumes] = useState([]);
  const [isLoadingResumes, setIsLoadingResumes] = useState(true);

  const [selectedResumeId, setSelectedResumeId] = useState(requestedResumeId);
  const [targetRole, setTargetRole] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [interviewType, setInterviewType] = useState("Mixed");
  const [preferredDurationMinutes, setPreferredDurationMinutes] = useState(30);
  const [questionCount, setQuestionCount] = useState(10);
  const [focusAreas, setFocusAreas] = useState("");
  const [language, setLanguage] = useState("English");
  const [customLanguage, setCustomLanguage] = useState("");
  const [jobDescription, setJobDescription] = useState("");

  // Inline upload state
  const [showInlineUpload, setShowInlineUpload] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [isUploadingResume, setIsUploadingResume] = useState(false);
  const [activeResumeJob, setActiveResumeJob] = useState(null);

  // Submission & async session generation polling state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeSessionJob, setActiveSessionJob] = useState(null);
  const [formError, setFormError] = useState("");

  const resumePollRef = useRef(null);
  const sessionPollRef = useRef(null);
  const fileInputRef = useRef(null);
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  const completedResumes = useMemo(
    () => resumes.filter((r) => r.processingStatus === "completed"),
    [resumes]
  );

  const selectedResume = useMemo(
    () => completedResumes.find((r) => r._id === selectedResumeId) || null,
    [completedResumes, selectedResumeId]
  );

  const clearTimer = (ref) => {
    if (ref.current) {
      clearTimeout(ref.current);
      ref.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimer(resumePollRef);
      clearTimer(sessionPollRef);
    };
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/");
    }
  }, [authLoading, user, navigate]);

  const applyResumeDefaults = (resumeDoc) => {
    if (!resumeDoc) return;
    const analysis = resumeDoc.structuredAnalysis || {};
    if (!targetRole && resumeDoc.targetRoleHint) {
      setTargetRole(resumeDoc.targetRoleHint);
    }
    if (!experienceLevel) {
      if (Number.isFinite(analysis.estimatedExperienceYears)) {
        setExperienceLevel(String(analysis.estimatedExperienceYears));
      } else if (analysis.experienceLevel && analysis.experienceLevel !== "Not Specified") {
        setExperienceLevel(analysis.experienceLevel);
      } else if (resumeDoc.experienceHint) {
        setExperienceLevel(resumeDoc.experienceHint);
      }
    }
    if (!focusAreas && Array.isArray(analysis.suggestedFocusTopics) && analysis.suggestedFocusTopics.length > 0) {
      setFocusAreas(analysis.suggestedFocusTopics.slice(0, 4).join(", "));
    }
  };

  const fetchResumes = async () => {
    try {
      setIsLoadingResumes(true);
      const res = await axiosInstance.get(API_PATHS.RESUME.GET_ALL);
      const list = Array.isArray(res.data?.resumes) ? res.data.resumes : [];
      setResumes(list);

      const completed = list.filter((r) => r.processingStatus === "completed");
      if (completed.length > 0) {
        const match =
          (requestedResumeId && completed.find((r) => r._id === requestedResumeId)) ||
          (selectedResumeId && completed.find((r) => r._id === selectedResumeId)) ||
          completed[0];
        setSelectedResumeId(match._id);
        applyResumeDefaults(match);
      }
    } catch {
      toast.error("Failed to load resumes.");
    } finally {
      setIsLoadingResumes(false);
    }
  };

  const pollResumeUploadStatus = (resumeId, attempt = 0) => {
    clearTimer(resumePollRef);
    if (attempt >= MAX_POLL_ATTEMPTS) {
      toast.error("Resume analysis is taking longer than expected. Check Resume Management.");
      return;
    }

    resumePollRef.current = setTimeout(async () => {
      try {
        const res = await axiosInstance.get(API_PATHS.RESUME.GET_STATUS(resumeId));
        const statusData = res.data;
        setActiveResumeJob(statusData);

        if (statusData.processingStatus === "completed") {
          localStorage.removeItem(ACTIVE_RESUME_JOB_KEY);
          toast.success("Resume analyzed and selected!");
          setShowInlineUpload(false);
          setUploadFile(null);
          await fetchResumes();
          setSelectedResumeId(resumeId);
          if (statusData.resume) applyResumeDefaults(statusData.resume);
          return;
        }

        if (statusData.processingStatus === "failed") {
          localStorage.removeItem(ACTIVE_RESUME_JOB_KEY);
          toast.error(statusData.processingError?.message || "Resume analysis failed.");
          return;
        }

        pollResumeUploadStatus(resumeId, attempt + 1);
      } catch {
        pollResumeUploadStatus(resumeId, attempt + 1);
      }
    }, POLL_INTERVAL_MS);
  };

  const pollSessionGenerationStatus = (sessionId, attempt = 0) => {
    clearTimer(sessionPollRef);
    if (attempt >= MAX_POLL_ATTEMPTS) {
      setFormError("Question generation is still running. Open the session to continue waiting.");
      setIsSubmitting(false);
      return;
    }

    sessionPollRef.current = setTimeout(async () => {
      try {
        const res = await axiosInstance.get(API_PATHS.RESUME_SESSION.GET_STATUS(sessionId));
        const statusData = res.data;
        setActiveSessionJob(statusData);

        if (statusData.generationStatus === "completed") {
          localStorage.removeItem(ACTIVE_SESSION_JOB_KEY);
          toast.success("Personalized interview questions ready!");
          navigate(`/interview-prep/${sessionId}`);
          return;
        }

        if (statusData.generationStatus === "failed") {
          localStorage.removeItem(ACTIVE_SESSION_JOB_KEY);
          setIsSubmitting(false);
          setFormError(
            statusData.generationError?.message ||
              "Failed to generate personalized questions. You can retry."
          );
          return;
        }

        pollSessionGenerationStatus(sessionId, attempt + 1);
      } catch {
        pollSessionGenerationStatus(sessionId, attempt + 1);
      }
    }, POLL_INTERVAL_MS);
  };

  useEffect(() => {
    if (!user) return;
    fetchResumes();

    const savedResumeJobId = localStorage.getItem(ACTIVE_RESUME_JOB_KEY);
    if (savedResumeJobId) {
      setShowInlineUpload(true);
      pollResumeUploadStatus(savedResumeJobId, 0);
    }

    const savedSessionJobId = localStorage.getItem(ACTIVE_SESSION_JOB_KEY);
    if (savedSessionJobId) {
      axiosInstance
        .get(API_PATHS.RESUME_SESSION.GET_STATUS(savedSessionJobId))
        .then((res) => {
          const data = res.data;
          if (data?.generationStatus === "queued" || data?.generationStatus === "processing") {
            setActiveSessionJob(data);
            setIsSubmitting(true);
            pollSessionGenerationStatus(savedSessionJobId, 0);
          } else {
            localStorage.removeItem(ACTIVE_SESSION_JOB_KEY);
          }
        })
        .catch(() => {
          localStorage.removeItem(ACTIVE_SESSION_JOB_KEY);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSelectResume = (id) => {
    setSelectedResumeId(id);
    idempotencyKeyRef.current = createIdempotencyKey();
    const doc = completedResumes.find((r) => r._id === id);
    if (doc) {
      const analysis = doc.structuredAnalysis || {};
      if (doc.targetRoleHint) setTargetRole(doc.targetRoleHint);
      if (Number.isFinite(analysis.estimatedExperienceYears)) {
        setExperienceLevel(String(analysis.estimatedExperienceYears));
      } else if (analysis.experienceLevel && analysis.experienceLevel !== "Not Specified") {
        setExperienceLevel(analysis.experienceLevel);
      }
      if (Array.isArray(analysis.suggestedFocusTopics) && analysis.suggestedFocusTopics.length > 0) {
        setFocusAreas(analysis.suggestedFocusTopics.slice(0, 4).join(", "));
      }
    }
  };

  const handleInlineFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Only PDF resumes are supported.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error("PDF exceeds the 5 MB limit.");
      return;
    }
    setUploadFile(file);
  };

  const handleInlineUploadSubmit = async () => {
    if (!uploadFile) {
      toast.error("Choose a PDF file to upload.");
      return;
    }
    try {
      setIsUploadingResume(true);
      const formData = new FormData();
      formData.append("resume", uploadFile);
      if (targetRole.trim()) formData.append("targetRole", targetRole.trim());
      if (experienceLevel.trim()) formData.append("experienceLevel", experienceLevel.trim());

      const res = await axiosInstance.post(API_PATHS.RESUME.UPLOAD, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const data = res.data;
      setActiveResumeJob(data);
      if (data.processingStatus === "completed" && data.resumeId) {
        toast.success("Resume analyzed!");
        await fetchResumes();
        setSelectedResumeId(data.resumeId);
        setShowInlineUpload(false);
        return;
      }

      if (data.resumeId) {
        localStorage.setItem(ACTIVE_RESUME_JOB_KEY, data.resumeId);
        pollResumeUploadStatus(data.resumeId, 0);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to upload resume.");
    } finally {
      setIsUploadingResume(false);
    }
  };

  const addFocusSuggestion = (topic) => {
    const existing = focusAreas
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!existing.some((item) => item.toLowerCase() === topic.toLowerCase())) {
      setFocusAreas([...existing, topic].join(", ").slice(0, 500));
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!selectedResumeId) {
      setFormError("Select an analyzed resume or upload a new PDF resume first.");
      return;
    }
    if (!targetRole.trim()) {
      setFormError("Target job role is required.");
      return;
    }
    if (!experienceLevel.trim()) {
      setFormError("Experience level is required.");
      return;
    }
    const finalLanguage =
      language === "Other" ? customLanguage.trim() : language.trim();
    if (!finalLanguage) {
      setFormError("Please specify an interview language.");
      return;
    }
    if (jobDescription.length > 6000) {
      setFormError("Job description cannot exceed 6000 characters.");
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await axiosInstance.post(
        API_PATHS.RESUME_SESSION.CREATE,
        {
          resumeId: selectedResumeId,
          targetRole: targetRole.trim(),
          experienceLevel: experienceLevel.trim(),
          difficulty,
          interviewType,
          preferredDurationMinutes: Number(preferredDurationMinutes),
          questionCount: Number(questionCount),
          focusAreas: focusAreas.trim(),
          language: finalLanguage,
          jobDescription: jobDescription.trim(),
          idempotencyKey: idempotencyKeyRef.current,
        },
        {
          timeout: 65000,
        }
      );

      const data = res.data;
      if (data?.generationStatus === "completed" && data?.sessionId) {
        localStorage.removeItem(ACTIVE_SESSION_JOB_KEY);
        toast.success("Personalized interview session created!");
        navigate(`/interview-prep/${data.sessionId}`);
        return;
      }

      if (data?.sessionId) {
        setActiveSessionJob(data);
        localStorage.setItem(ACTIVE_SESSION_JOB_KEY, data.sessionId);
        pollSessionGenerationStatus(data.sessionId, 0);
      }
    } catch (err) {
      setIsSubmitting(false);
      setFormError(
        err?.response?.data?.message ||
          "Could not generate personalized interview questions. Please try again."
      );
    }
  };

  const handleRetryActiveSession = async () => {
    if (!activeSessionJob?.sessionId) return;
    try {
      setFormError("");
      setIsSubmitting(true);
      const res = await axiosInstance.post(
        API_PATHS.RESUME_SESSION.RETRY(activeSessionJob.sessionId),
        {},
        { timeout: 65000 }
      );
      const data = res.data;
      if (data?.generationStatus === "completed") {
        localStorage.removeItem(ACTIVE_SESSION_JOB_KEY);
        navigate(`/interview-prep/${activeSessionJob.sessionId}`);
        return;
      }
      setActiveSessionJob(data);
      localStorage.setItem(ACTIVE_SESSION_JOB_KEY, activeSessionJob.sessionId);
      pollSessionGenerationStatus(activeSessionJob.sessionId, 0);
    } catch (err) {
      setIsSubmitting(false);
      setFormError(err?.response?.data?.message || "Retry failed.");
    }
  };

  const resumeSkillsPreview = useMemo(() => {
    if (!selectedResume?.structuredAnalysis) return [];
    const a = selectedResume.structuredAnalysis;
    return [
      ...(a.programmingLanguages || []),
      ...(a.frameworksAndLibraries || []),
      ...(a.databases || []),
      ...(a.technicalSkills || []),
    ].slice(0, 12);
  }, [selectedResume]);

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
                <LuSparkles className="text-xs text-white/80" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-white/75">
                  Mode 2 · Personalized Interview Config
                </span>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
                Resume-Based Interview Preparation
              </h1>
              <p className="text-sm text-white/55 mt-1 max-w-2xl">
                Ground every interview question in your actual projects, work history, skills, and target job description.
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

      <div className="w-9/10 container mx-auto px-4 py-8 pb-20">
        <form onSubmit={handleCreateSession} className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          {/* Left Column: Resume Selection & Inline Upload */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-black">1. Choose Analyzed Resume</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Pick a completed resume or upload a new PDF.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInlineUpload((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-black bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-full border border-gray-200 cursor-pointer"
                >
                  <LuUpload className="text-xs" />
                  {showInlineUpload ? "Cancel Upload" : "Upload New"}
                </button>
              </div>

              {showInlineUpload && (
                <div className="mb-5 p-4 rounded-xl bg-gray-50 border border-dashed border-gray-300 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-800">
                      Inline PDF Resume Upload (max 5 MB)
                    </span>
                    <span className="text-[11px] text-gray-400 inline-flex items-center gap-1">
                      <LuShieldCheck /> PII Guarded
                    </span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleInlineFileChange}
                    className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-black file:text-white hover:file:bg-gray-800 cursor-pointer"
                  />
                  {uploadFile && (
                    <p className="text-xs text-gray-700">
                      Selected: <span className="font-semibold">{uploadFile.name}</span>
                    </p>
                  )}

                  {activeResumeJob &&
                    (activeResumeJob.processingStatus === "queued" ||
                      activeResumeJob.processingStatus === "processing") && (
                      <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold text-black">
                          <span className="inline-flex items-center gap-1.5">
                            <LuLoaderCircle className="animate-spin" />
                            {RESUME_STAGE_LABELS[activeResumeJob.processingStage] ||
                              "Analyzing resume..."}
                          </span>
                          <span>{activeResumeJob.processingProgress ?? 0}%</span>
                        </div>
                        <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-black h-full transition-all duration-300"
                            style={{ width: `${activeResumeJob.processingProgress ?? 0}%` }}
                          />
                        </div>
                      </div>
                    )}

                  <button
                    type="button"
                    disabled={!uploadFile || isUploadingResume}
                    onClick={handleInlineUploadSubmit}
                    className="w-full py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                  >
                    {isUploadingResume ? "Uploading PDF..." : "Upload & Analyze Resume"}
                  </button>
                </div>
              )}

              {isLoadingResumes ? (
                <div className="py-8 flex items-center justify-center text-xs text-gray-500 gap-2">
                  <SpinnerLoader /> Loading your resumes...
                </div>
              ) : completedResumes.length === 0 ? (
                <div className="text-center py-8 bg-gray-50 rounded-xl border border-gray-100 px-4">
                  <LuFileText className="mx-auto text-2xl text-gray-400 mb-2" />
                  <p className="text-xs font-semibold text-gray-700">No analyzed resumes yet</p>
                  <p className="text-[11px] text-gray-500 mt-1 mb-3">
                    Upload a PDF resume above or in Resume Management to continue.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowInlineUpload(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold bg-black text-white px-4 py-2 rounded-full cursor-pointer"
                  >
                    <LuUpload className="text-xs" /> Upload PDF Now
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {completedResumes.map((resume) => {
                    const isSelected = resume._id === selectedResumeId;
                    const projectCount = resume.structuredAnalysis?.projects?.length || 0;
                    return (
                      <button
                        type="button"
                        key={resume._id}
                        onClick={() => handleSelectResume(resume._id)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? "border-black bg-gray-50 ring-1 ring-black/10"
                            : "border-gray-200 bg-white hover:border-gray-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-black truncate">
                              {resume.fileMetadata?.originalName || "Resume.pdf"}
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              {resume.structuredAnalysis?.experienceLevel || "Experience Not Specified"} ·{" "}
                              {projectCount} project{projectCount === 1 ? "" : "s"}
                            </p>
                          </div>
                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-black text-white flex items-center justify-center shrink-0">
                              <LuCheck className="text-xs" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedResume && (
                <div className="mt-5 pt-4 border-t border-gray-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                    Verified Resume Context Preview
                  </p>
                  <p className="text-xs text-gray-600 leading-relaxed mb-3">
                    {selectedResume.structuredAnalysis?.candidateSummary}
                  </p>
                  {resumeSkillsPreview.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {resumeSkillsPreview.map((skill, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] font-medium bg-gray-100 text-gray-800 px-2.5 py-0.5 rounded-full border border-gray-200"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Interview Configuration */}
          <div className="lg:col-span-7">
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-base font-bold text-black">
                  2. Configure Interview Session
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Customize depth, focus areas, language, and optional job description matching.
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
                    placeholder="e.g., Full Stack Engineer, Backend Developer"
                    className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Experience Level *
                  </label>
                  <input
                    type="text"
                    value={experienceLevel}
                    onChange={(e) => {
                      setExperienceLevel(e.target.value);
                      idempotencyKeyRef.current = createIdempotencyKey();
                    }}
                    placeholder="e.g., 2, Mid-Level, Fresher"
                    className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              {/* Difficulty & Question Count */}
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
                    Question Count *
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {QUESTION_COUNTS.map((cnt) => (
                      <button
                        type="button"
                        key={cnt}
                        onClick={() => setQuestionCount(cnt)}
                        className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          Number(questionCount) === cnt
                            ? "bg-black text-white border-black"
                            : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interview Type */}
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

              {/* Preferred Duration & Language */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Preferred Duration (Study Preference)
                  </label>
                  <p className="text-[11px] text-gray-400 mb-1.5 flex items-center gap-1">
                    <LuClock className="text-[11px]" /> Saved as self-paced target (no live countdown)
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {DURATIONS.map((mins) => (
                      <button
                        type="button"
                        key={mins}
                        onClick={() => setPreferredDurationMinutes(mins)}
                        className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          Number(preferredDurationMinutes) === mins
                            ? "bg-black text-white border-black"
                            : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Interview Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-black"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                  {language === "Other" && (
                    <input
                      type="text"
                      value={customLanguage}
                      onChange={(e) => setCustomLanguage(e.target.value)}
                      placeholder="Specify language"
                      className="mt-2 w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                    />
                  )}
                </div>
              </div>

              {/* Focus Areas */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Focus Areas
                </label>
                <input
                  type="text"
                  value={focusAreas}
                  onChange={(e) => setFocusAreas(e.target.value)}
                  placeholder="e.g., System Design, React Performance, Redis Caching"
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                />
                {selectedResume?.structuredAnalysis?.suggestedFocusTopics?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-[11px] text-gray-400">Suggestions:</span>
                    {selectedResume.structuredAnalysis.suggestedFocusTopics
                      .slice(0, 6)
                      .map((topic, idx) => (
                        <button
                          type="button"
                          key={idx}
                          onClick={() => addFocusSuggestion(topic)}
                          className="text-[11px] text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-0.5 rounded-full cursor-pointer"
                        >
                          + {topic}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Optional Job Description */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-gray-700">
                    Optional Job Description (JD Matching)
                  </label>
                  <span className="text-[11px] text-gray-400">
                    {jobDescription.length} / 6000
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  maxLength={6000}
                  placeholder="Paste target job requirements here to include role/JD-gap questions clearly distinguished from resume-grounded questions..."
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black resize-y"
                />
              </div>

              {activeSessionJob &&
                (activeSessionJob.generationStatus === "queued" ||
                  activeSessionJob.generationStatus === "processing") && (
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-black">
                      <span className="inline-flex items-center gap-2">
                        <LuLoaderCircle className="animate-spin" />
                        {SESSION_STAGE_LABELS[activeSessionJob.generationStage] ||
                          "Generating personalized interview Q&A..."}
                      </span>
                      <span>{activeSessionJob.generationProgress ?? 0}%</span>
                    </div>
                    <div className="w-full bg-gray-200 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-black h-full transition-all duration-300"
                        style={{ width: `${activeSessionJob.generationProgress ?? 0}%` }}
                      />
                    </div>
                  </div>
                )}

              {formError && (
                <div className="flex items-start justify-between gap-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-xs">
                  <div className="flex items-start gap-2">
                    <LuCircleAlert className="text-base shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                  {activeSessionJob?.sessionId && (
                    <button
                      type="button"
                      onClick={handleRetryActiveSession}
                      className="inline-flex items-center gap-1 font-semibold underline shrink-0 cursor-pointer"
                    >
                      <LuRefreshCw className="text-xs" /> Retry
                    </button>
                  )}
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-gray-100">
                <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
                  <LuLayers className="text-xs" />
                  Resume Q&amp;A is private and never shared via public caches.
                </p>
                <button
                  type="submit"
                  disabled={isSubmitting || completedResumes.length === 0}
                  className="inline-flex items-center justify-center gap-2 bg-black text-white text-sm font-semibold px-6 py-3 rounded-full hover:bg-gray-800 disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isSubmitting ? <SpinnerLoader /> : <LuSparkles />}
                  {isSubmitting ? "Generating Personalized Prep..." : "Generate Personalized Prep"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
};

export default ResumeInterviewConfig;
