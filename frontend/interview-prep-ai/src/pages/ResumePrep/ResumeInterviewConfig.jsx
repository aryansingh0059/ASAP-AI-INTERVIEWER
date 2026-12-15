import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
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

import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import PageHeader from "../../components/ui/PageHeader";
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
  analyzing_profile: "Extracting structured candidate profile...",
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
    <AppShell pageTitle="Resume-Based Practice">
      <ContentContainer>
        <PageHeader
          breadcrumbs={[
            { label: "Overview", to: "/dashboard" },
            { label: "Resume Practice" },
          ]}
          title="Resume-Based Practice Configuration"
          description="Ground tailored Q&A questions directly in your uploaded resume, projects, skills, and an optional job description."
          actions={
            <button
              type="button"
              onClick={() => navigate("/resumes")}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
            >
              <LuFileText className="text-sm text-[#363636]" aria-hidden="true" />
              <span>Manage Resumes</span>
            </button>
          }
        />

        <form onSubmit={handleCreateSession} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Step 1: Resume Selection & Inline Upload */}
          <div className="lg:col-span-5 space-y-5">
            <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#1C1C1C]">Step 1: Choose Interview Context</h2>
                  <p className="text-xs text-[#5E5C58] mt-0.5">
                    Select an analyzed resume or upload a new PDF.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInlineUpload((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1C1C] neu-raised hover:bg-[#EBEAE6] px-3 py-1.5 rounded-xl border border-[#D8D6D0] cursor-pointer"
                >
                  <LuUpload className="text-xs" aria-hidden="true" />
                  {showInlineUpload ? "Cancel" : "Upload New"}
                </button>
              </div>

              {showInlineUpload && (
                <div className="mb-5 p-4 rounded-xl neu-inset border border-dashed border-[#D8D6D0] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1C1C1C]">
                      Upload PDF Resume (max 5 MB)
                    </span>
                    <span className="text-[11px] text-[#5E5C58] inline-flex items-center gap-1">
                      <LuShieldCheck aria-hidden="true" /> Private
                    </span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    aria-label="Upload PDF resume file"
                    accept="application/pdf,.pdf"
                    onChange={handleInlineFileChange}
                    className="block w-full text-xs text-[#5E5C58] file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#111111] file:text-[#FDFCF9] hover:file:bg-[#363636] cursor-pointer"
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
                        aria-pressed={isSelected}
                        onClick={() => handleSelectResume(resume._id)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? "neu-inset border-[#1C1C1C]"
                            : "neu-raised border-[#D8D6D0] hover:bg-[#EBEAE6]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1C1C1C] truncate">
                              {resume.fileMetadata?.originalName || "Resume.pdf"}
                            </p>
                            <p className="text-[11px] text-[#5E5C58] mt-0.5">
                              {resume.structuredAnalysis?.experienceLevel || "Experience Not Specified"} ·{" "}
                              {projectCount} project{projectCount === 1 ? "" : "s"}
                            </p>
                          </div>
                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-[#111111] text-[#FDFCF9] flex items-center justify-center shrink-0">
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
            <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#1C1C1C]">
                  2. Configure Interview Session
                </h2>
                <p className="text-xs text-[#5E5C58] mt-0.5">
                  Customize depth, focus areas, language, and optional job description matching.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#363636] mb-1.5">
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
                    className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] neu-inset border border-[#D8D6D0] rounded-xl focus:border-[#1C1C1C] focus:bg-[#FDFCF9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#363636] mb-1.5">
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
                    className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] neu-inset border border-[#D8D6D0] rounded-xl focus:border-[#1C1C1C] focus:bg-[#FDFCF9]"
                  />
                </div>
              </div>

              {/* Difficulty & Question Count */}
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
                    Question Count *
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {QUESTION_COUNTS.map((cnt) => (
                      <button
                        type="button"
                        key={cnt}
                        aria-pressed={Number(questionCount) === cnt}
                        onClick={() => setQuestionCount(cnt)}
                        className={`py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          Number(questionCount) === cnt
                            ? "neu-inset border-[#1C1C1C] text-[#1C1C1C]"
                            : "neu-raised border-[#D8D6D0] text-[#5E5C58] hover:bg-[#EBEAE6]"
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

              {/* Preferred Duration & Language */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#363636] mb-1">
                    Preferred Duration (Study Preference)
                  </label>
                  <p className="text-[11px] text-[#5E5C58] mb-1.5 flex items-center gap-1">
                    <LuClock className="text-[11px]" /> Saved as self-paced target (no live countdown)
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {DURATIONS.map((mins) => (
                      <button
                        type="button"
                        key={mins}
                        aria-pressed={Number(preferredDurationMinutes) === mins}
                        onClick={() => setPreferredDurationMinutes(mins)}
                        className={`py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          Number(preferredDurationMinutes) === mins
                            ? "neu-inset border-[#1C1C1C] text-[#1C1C1C]"
                            : "neu-raised border-[#D8D6D0] text-[#5E5C58] hover:bg-[#EBEAE6]"
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="resume-config-language" className="block text-xs font-semibold text-[#363636] mb-1.5">
                    Interview Language
                  </label>
                  <select
                    id="resume-config-language"
                    aria-label="Interview Language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] border border-[#D8D6D0] rounded-xl neu-raised focus:border-[#1C1C1C]"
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
                      className="mt-2 w-full px-3.5 py-2 text-sm text-[#1C1C1C] bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl neu-inset focus:outline-none focus:border-[#1C1C1C]"
                    />
                  )}
                </div>
              </div>

              {/* Focus Areas */}
              <div>
                <label className="block text-xs font-semibold text-[#363636] mb-1.5">
                  Focus Areas
                </label>
                <input
                  type="text"
                  value={focusAreas}
                  onChange={(e) => setFocusAreas(e.target.value)}
                  placeholder="e.g., System Design, React Performance, Redis Caching"
                  className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl neu-inset focus:outline-none focus:border-[#1C1C1C]"
                />
                {selectedResume?.structuredAnalysis?.suggestedFocusTopics?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-[11px] text-[#5E5C58]">Suggestions:</span>
                    {selectedResume.structuredAnalysis.suggestedFocusTopics
                      .slice(0, 6)
                      .map((topic, idx) => (
                        <button
                          type="button"
                          key={idx}
                          onClick={() => addFocusSuggestion(topic)}
                          className="text-[11px] text-[#363636] bg-[#EBEAE6] hover:bg-[#DFDDD7] border border-[#D8D6D0] px-2.5 py-0.5 rounded-full cursor-pointer transition-colors"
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
                  <label className="text-xs font-semibold text-[#363636]">
                    Optional Job Description (JD Matching)
                  </label>
                  <span className="text-[11px] text-[#5E5C58]">
                    {jobDescription.length} / 6000
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  maxLength={6000}
                  placeholder="Paste target job requirements here to include role/JD-gap questions clearly distinguished from resume-grounded questions..."
                  className="w-full px-3.5 py-2.5 text-sm text-[#1C1C1C] bg-[#EBEAE6] border border-[#D8D6D0] rounded-xl neu-inset focus:outline-none focus:border-[#1C1C1C] resize-y"
                />
              </div>

              {activeSessionJob &&
                (activeSessionJob.generationStatus === "queued" ||
                  activeSessionJob.generationStatus === "processing") && (
                  <div className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-xl p-4 space-y-2 neu-raised">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#1C1C1C]">
                      <span className="inline-flex items-center gap-2">
                        <LuLoaderCircle className="animate-spin" />
                        {SESSION_STAGE_LABELS[activeSessionJob.generationStage] ||
                          "Generating personalized interview Q&A..."}
                      </span>
                      <span>{activeSessionJob.generationProgress ?? 0}%</span>
                    </div>
                    <div className="w-full bg-[#EBEAE6] h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-[#1C1C1C] h-full transition-all duration-300"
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

              {/* Step 3: Configuration Summary & Launch */}
              <div className="rounded-xl neu-inset border border-[#D8D6D0] p-4 space-y-2 text-xs">
                <p className="font-bold text-[#1C1C1C]">Step 3: Review &amp; Start Summary</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[#5E5C58]">
                  <span>Role: <strong className="text-[#1C1C1C]">{targetRole || "Not set"}</strong></span>
                  <span>Difficulty: <strong className="text-[#1C1C1C]">{difficulty}</strong></span>
                  <span>Type: <strong className="text-[#1C1C1C]">{interviewType}</strong></span>
                  <span>Questions: <strong className="text-[#1C1C1C]">{questionCount} · {preferredDurationMinutes}m ({language})</strong></span>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-[#D8D6D0]">
                <p className="text-xs text-[#5E5C58] flex items-center gap-1.5">
                  <LuLayers className="text-xs text-[#5E5C58]" aria-hidden="true" />
                  Resume questions remain strictly private to your account.
                </p>
                <button
                  type="submit"
                  disabled={isSubmitting || completedResumes.length === 0}
                  className="inline-flex items-center justify-center gap-2 bg-[#111111] text-[#FDFCF9] text-xs font-semibold h-11 px-6 rounded-xl hover:bg-[#363636] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSubmitting ? <SpinnerLoader /> : <LuSparkles className="text-[#C8BEB0]" aria-hidden="true" />}
                  {isSubmitting ? "Generating Practice Session..." : "Start Resume Practice"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </ContentContainer>
    </AppShell>
  );
};

export default ResumeInterviewConfig;
