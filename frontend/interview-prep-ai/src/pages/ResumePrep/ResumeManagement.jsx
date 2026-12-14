import React, { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import moment from "moment";
import toast from "react-hot-toast";
import {
  LuArrowLeft,
  LuAward,
  LuBriefcase,
  LuCheck,
  LuCircleAlert,
  LuCode,
  LuDatabase,
  LuFileText,
  LuFolderGit2,
  LuGraduationCap,
  LuLayers,
  LuLoaderCircle,
  LuMic,
  LuPencil,
  LuQuote,
  LuRefreshCw,
  LuShieldCheck,
  LuSparkles,
  LuTrash2,
  LuUpload,
  LuX,
} from "react-icons/lu";

import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import PageHeader from "../../components/ui/PageHeader";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import StatusBadge from "../../components/ui/StatusBadge";
import EmptyState from "../../components/ui/EmptyState";
import SpinnerLoader from "../../components/Loader/SpinnerLoader";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ACTIVE_JOB_STORAGE_KEY = "asap_active_resume_job_id";
const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 60;

const STAGE_LABELS = {
  queued: "Queued for background processing...",
  retrieving_resume: "Retrieving secure PDF resume...",
  extracting_text: "Extracting readable text from PDF...",
  sanitizing_content: "Redacting contact info & preparing document...",
  analyzing_profile: "Extracting structured skills, projects & experience...",
  saving_results: "Validating & saving resume profile...",
  completed: "Analysis completed",
  failed: "Processing failed",
};

const formatBytes = (bytes) => {
  if (!bytes) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

const parseCommaList = (text) =>
  String(text || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const SkillGroup = ({ iconNode, title, items }) => {
  if (!items || items.length === 0) return null;
  return (
    <div className="bg-gray-50 border border-gray-100 rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-7 h-7 rounded-lg bg-black text-white flex items-center justify-center">
          {iconNode}
        </div>
        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700">
          {title}
        </h4>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item, idx) => (
          <span
            key={`${title}-${idx}`}
            className="text-xs font-medium text-gray-800 bg-white border border-gray-200 px-2.5 py-1 rounded-full"
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  );
};

const ResumeManagement = () => {
  const { user, loading: authLoading } = useContext(UserContext);
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const pollTimerRef = useRef(null);
  const pollAttemptsRef = useRef(0);

  const [resumes, setResumes] = useState([]);
  const [selectedResume, setSelectedResume] = useState(null);
  const [isLoadingList, setIsLoadingList] = useState(true);

  const [selectedFile, setSelectedFile] = useState(null);
  const [targetRole, setTargetRole] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    candidateSummary: "",
    experienceLevel: "",
    estimatedExperienceYears: "",
    technicalSkills: "",
    programmingLanguages: "",
    frameworksAndLibraries: "",
    databases: "",
    suggestedFocusTopics: "",
  });

  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/");
    }
  }, [authLoading, user, navigate]);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    pollAttemptsRef.current = 0;
  };

  useEffect(() => () => stopPolling(), []);

  const applyStatusUpdate = (statusPayload) => {
    if (!statusPayload?.resumeId) return;
    const updatedResume = statusPayload.resume || null;

    setResumes((prev) =>
      prev.map((item) => {
        if (item._id !== statusPayload.resumeId) return item;
        return updatedResume
          ? updatedResume
          : {
              ...item,
              processingStatus: statusPayload.processingStatus,
              processingStage: statusPayload.processingStage,
              processingProgress: statusPayload.processingProgress,
              processingError: statusPayload.processingError,
              jobId: statusPayload.jobId || item.jobId,
            };
      })
    );

    setSelectedResume((prev) => {
      if (!prev || prev._id !== statusPayload.resumeId) return prev;
      return updatedResume
        ? updatedResume
        : {
            ...prev,
            processingStatus: statusPayload.processingStatus,
            processingStage: statusPayload.processingStage,
            processingProgress: statusPayload.processingProgress,
            processingError: statusPayload.processingError,
            jobId: statusPayload.jobId || prev.jobId,
          };
    });
  };

  const pollOnce = async (resumeId) => {
    try {
      const response = await axiosInstance.get(API_PATHS.RESUME.GET_STATUS(resumeId));
      const statusData = response.data;
      applyStatusUpdate(statusData);

      if (statusData.processingStatus === "completed") {
        stopPolling();
        setPollTimedOut(false);
        localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
        toast.success("Resume analyzed and saved!");
        return;
      }

      if (statusData.processingStatus === "failed") {
        stopPolling();
        setPollTimedOut(false);
        localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
        toast.error(statusData.processingError?.message || "Resume processing failed.");
        return;
      }

      pollAttemptsRef.current += 1;
      if (pollAttemptsRef.current >= MAX_POLL_ATTEMPTS) {
        stopPolling();
        setPollTimedOut(true);
        return;
      }

      pollTimerRef.current = setTimeout(() => pollOnce(resumeId), POLL_INTERVAL_MS);
    } catch (error) {
      console.error("Failed to poll resume status:", error);
      pollAttemptsRef.current += 1;
      if (pollAttemptsRef.current >= MAX_POLL_ATTEMPTS) {
        stopPolling();
        setPollTimedOut(true);
        return;
      }
      pollTimerRef.current = setTimeout(() => pollOnce(resumeId), POLL_INTERVAL_MS);
    }
  };

  const startPolling = (resumeId) => {
    if (!resumeId) return;
    stopPolling();
    setPollTimedOut(false);
    localStorage.setItem(ACTIVE_JOB_STORAGE_KEY, resumeId);
    pollTimerRef.current = setTimeout(() => pollOnce(resumeId), 400);
  };

  const fetchResumes = async () => {
    try {
      setIsLoadingList(true);
      const response = await axiosInstance.get(API_PATHS.RESUME.GET_ALL);
      const list = response.data?.resumes || [];
      setResumes(list);

      const savedActiveId = localStorage.getItem(ACTIVE_JOB_STORAGE_KEY);
      const activeItem =
        list.find(
          (r) =>
            r._id === savedActiveId &&
            (r.processingStatus === "queued" || r.processingStatus === "processing")
        ) ||
        list.find(
          (r) => r.processingStatus === "queued" || r.processingStatus === "processing"
        );

      if (savedActiveId && !activeItem) {
        localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
      }

      setSelectedResume((prev) => {
        if (activeItem) return activeItem;
        if (prev) {
          const updated = list.find((r) => r._id === prev._id);
          if (updated) return updated;
        }
        return list[0] || null;
      });

      if (activeItem) {
        startPolling(activeItem._id);
      }
    } catch (error) {
      console.error("Failed to fetch resumes:", error);
    } finally {
      setIsLoadingList(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchResumes();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const populateEditForm = (resume) => {
    const analysis = resume?.structuredAnalysis || {};
    setEditForm({
      candidateSummary: analysis.candidateSummary || "",
      experienceLevel: analysis.experienceLevel || "",
      estimatedExperienceYears:
        analysis.estimatedExperienceYears !== null &&
        analysis.estimatedExperienceYears !== undefined
          ? String(analysis.estimatedExperienceYears)
          : "",
      technicalSkills: (analysis.technicalSkills || []).join(", "),
      programmingLanguages: (analysis.programmingLanguages || []).join(", "),
      frameworksAndLibraries: (analysis.frameworksAndLibraries || []).join(", "),
      databases: (analysis.databases || []).join(", "),
      suggestedFocusTopics: (analysis.suggestedFocusTopics || []).join(", "),
    });
  };

  const validateClientFile = (file) => {
    if (!file) return "Please select a PDF resume file.";
    const isPdfMime =
      file.type === "application/pdf" || file.type === "application/x-pdf";
    const isPdfExt = file.name?.toLowerCase().endsWith(".pdf");
    if (!isPdfMime && !isPdfExt) {
      return "Unsupported file format. Only PDF files (.pdf) are allowed.";
    }
    if (file.size === 0) {
      return "The selected PDF file is empty.";
    }
    if (file.size > MAX_FILE_BYTES) {
      return "File exceeds the 5 MB upload limit.";
    }
    return "";
  };

  const handleFilePicked = (file) => {
    setUploadError("");
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationErr = validateClientFile(file);
    if (validationErr) {
      setSelectedFile(null);
      setUploadError(validationErr);
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    const validationErr = validateClientFile(selectedFile);
    if (validationErr) {
      setUploadError(validationErr);
      return;
    }

    setUploadError("");
    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append("resume", selectedFile);
      if (targetRole.trim()) formData.append("targetRole", targetRole.trim());
      if (experienceLevel.trim()) {
        formData.append("experienceLevel", experienceLevel.trim());
      }

      const response = await axiosInstance.post(API_PATHS.RESUME.UPLOAD, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const created = response.data?.resume;
      if (created) {
        setResumes((prev) => {
          const exists = prev.some((item) => item._id === created._id);
          return exists
            ? prev.map((item) => (item._id === created._id ? created : item))
            : [created, ...prev];
        });
        setSelectedResume(created);
        setIsEditing(false);
        setSelectedFile(null);
        setTargetRole("");
        setExperienceLevel("");
        if (fileInputRef.current) fileInputRef.current.value = "";

        if (created.processingStatus === "completed") {
          toast.success("Resume analyzed and saved!");
        } else {
          toast.success(
            response.data?.deduplicated
              ? "Resume is already queued for processing."
              : "Resume queued for background analysis."
          );
          startPolling(created._id);
        }
      }
    } catch (error) {
      const msg =
        error.response?.data?.message ||
        "Failed to upload and queue resume. Please try again.";
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRetryResume = async (resumeId) => {
    if (!resumeId) return;
    setIsRetrying(true);
    try {
      const response = await axiosInstance.post(API_PATHS.RESUME.RETRY(resumeId));
      applyStatusUpdate(response.data);
      toast.success("Resume re-queued for background processing.");
      startPolling(resumeId);
    } catch (error) {
      const msg = error.response?.data?.message || "Failed to retry resume processing.";
      toast.error(msg);
    } finally {
      setIsRetrying(false);
    }
  };

  const handleStartEdit = () => {
    if (!selectedResume) return;
    populateEditForm(selectedResume);
    setIsEditing(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!selectedResume) return;

    if (!editForm.candidateSummary.trim()) {
      toast.error("Candidate summary cannot be empty.");
      return;
    }

    setIsSavingEdit(true);
    try {
      const yearsNum =
        editForm.estimatedExperienceYears.trim() === ""
          ? null
          : Number(editForm.estimatedExperienceYears);

      const payload = {
        candidateSummary: editForm.candidateSummary.trim(),
        experienceLevel: editForm.experienceLevel.trim() || "Not Specified",
        estimatedExperienceYears: Number.isFinite(yearsNum) ? yearsNum : null,
        technicalSkills: parseCommaList(editForm.technicalSkills),
        programmingLanguages: parseCommaList(editForm.programmingLanguages),
        frameworksAndLibraries: parseCommaList(editForm.frameworksAndLibraries),
        databases: parseCommaList(editForm.databases),
        suggestedFocusTopics: parseCommaList(editForm.suggestedFocusTopics),
      };

      const response = await axiosInstance.patch(
        API_PATHS.RESUME.UPDATE(selectedResume._id),
        payload
      );

      const updated = response.data?.resume;
      if (updated) {
        setResumes((prev) =>
          prev.map((item) => (item._id === updated._id ? updated : item))
        );
        setSelectedResume(updated);
        setIsEditing(false);
        toast.success("Resume profile updated.");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update resume.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await axiosInstance.delete(API_PATHS.RESUME.DELETE(deleteTarget._id));
      toast.success("Resume deleted.");
      const remaining = resumes.filter((r) => r._id !== deleteTarget._id);
      setResumes(remaining);
      if (selectedResume?._id === deleteTarget._id) {
        setSelectedResume(remaining[0] || null);
        setIsEditing(false);
      }
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete resume.");
    }
  };

  const analysis = selectedResume?.structuredAnalysis || {};

  return (
    <AppShell pageTitle="My Resumes">
      <ContentContainer>
        <PageHeader
          breadcrumbs={[
            { label: "Overview", to: "/dashboard" },
            { label: "My Resumes" },
          ]}
          title="My Resumes"
          badge={
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#EBEAE6] text-[#1C1C1C] border border-[#D8D6D0] px-2.5 py-0.5 rounded-full">
              <LuShieldCheck className="text-xs" aria-hidden="true" /> Private Storage
            </span>
          }
          description="Upload a text-based PDF resume (up to 5 MB) to extract structured skills, projects, and grounded evidence for tailored interview practice."
        />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LEFT COLUMN: Upload + Resume List */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {/* Upload Card */}
              <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-5">
                <h2 className="text-base font-bold text-[#1C1C1C] mb-1 flex items-center gap-2 font-editorial">
                  <LuUpload className="text-sm text-[#363636]" aria-hidden="true" /> Upload PDF Resume
                </h2>
                <p className="text-xs text-[#73716D] mb-4">
                  Contact details are redacted before AI analysis. Files remain private to your account.
                </p>

                <form onSubmit={handleUploadSubmit} className="flex flex-col gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    aria-label="Select PDF resume file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                  />

                  <div
                    role="button"
                    tabIndex={0}
                    aria-label="Upload PDF resume dropzone"
                    onClick={() => !isUploading && fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if ((e.key === "Enter" || e.key === " ") && !isUploading) {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (!isUploading) {
                        handleFilePicked(e.dataTransfer.files?.[0] || null);
                      }
                    }}
                    className="border-2 border-dashed border-[#D8D6D0] hover:border-[#1C1C1C] rounded-2xl p-5 text-center cursor-pointer neu-inset hover:bg-[#F5F4F0] transition-all"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#111111] text-[#FDFCF9] flex items-center justify-center mx-auto mb-2.5">
                      <LuFileText className="text-base" aria-hidden="true" />
                    </div>
                    {selectedFile ? (
                      <div>
                        <p className="text-xs font-bold text-[#1C1C1C] truncate">
                          {selectedFile.name}
                        </p>
                        <p className="text-[11px] text-[#73716D] mt-0.5">
                          {formatBytes(selectedFile.size)} · Ready to analyze
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs font-semibold text-[#1C1C1C]">
                          Click to browse or drop PDF here
                        </p>
                        <p className="text-[11px] text-[#73716D] mt-0.5">
                          PDF only · Up to 5 MB
                        </p>
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    aria-label="Target role hint (optional)"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="Target role hint (optional, e.g. Backend Engineer)"
                    className="w-full text-xs text-[#1C1C1C] placeholder:text-[#73716D] neu-inset rounded-xl px-3.5 py-2.5 border border-[#D8D6D0] focus:border-[#1C1C1C] focus:bg-[#FDFCF9]"
                  />

                  <input
                    type="text"
                    aria-label="Experience level hint (optional)"
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                    placeholder="Experience hint (optional, e.g. 2 years)"
                    className="w-full text-xs text-[#1C1C1C] placeholder:text-[#73716D] neu-inset rounded-xl px-3.5 py-2.5 border border-[#D8D6D0] focus:border-[#1C1C1C] focus:bg-[#FDFCF9]"
                  />

                  {uploadError && (
                    <div className="flex items-start gap-2 text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
                      <LuCircleAlert className="text-sm shrink-0 mt-0.5" />
                      <span>{uploadError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isUploading || !selectedFile}
                    className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isUploading ? (
                      <>
                        <SpinnerLoader />
                        Extracting &amp; Analyzing...
                      </>
                    ) : (
                      <>
                        <LuSparkles className="text-sm" />
                        Analyze Resume
                      </>
                    )}
                  </button>
                </form>
              </div>

              {/* Saved Resumes List */}
              <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold text-[#1C1C1C]">Saved Resumes</h2>
                  <span className="text-[11px] text-[#73716D] font-medium">
                    {resumes.length} total
                  </span>
                </div>

                {isLoadingList ? (
                  <div className="py-8 flex justify-center">
                    <SpinnerLoader />
                  </div>
                ) : resumes.length === 0 ? (
                  <EmptyState
                    icon={<LuFileText className="text-lg" />}
                    title="No resumes yet"
                    description="Upload your first PDF resume above to unlock personalized interview preparation."
                  />
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {resumes.map((item) => {
                      const active = selectedResume?._id === item._id;
                      return (
                        <div
                          key={item._id}
                          className={`p-3 rounded-xl border transition-all flex items-start justify-between gap-2 ${
                            active
                              ? "neu-inset border-[#1C1C1C]"
                              : "neu-raised border-[#D8D6D0] hover:bg-[#EBEAE6]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedResume(item);
                              setIsEditing(false);
                            }}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2 mb-0.5">
                              <p className="text-xs font-bold text-[#1C1C1C] truncate">
                                {item.fileMetadata?.originalName || "resume.pdf"}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <StatusBadge status={item.processingStatus || "completed"} />
                              <span className="text-[11px] text-[#73716D]">
                                {formatBytes(item.fileMetadata?.sizeBytes)}
                                {item.fileMetadata?.pageCount
                                  ? ` · ${item.fileMetadata.pageCount}p`
                                  : ""}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#73716D] mt-1">
                              {item.createdAt
                                ? moment(item.createdAt).format("MMM D, YYYY")
                                : ""}
                            </p>
                          </button>

                          <button
                            type="button"
                            aria-label={`Delete ${item.fileMetadata?.originalName || "resume"}`}
                            title="Delete resume"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1.5 text-[#73716D] hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
                          >
                            <LuTrash2 className="text-sm" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Analysis Preview & Correction */}
            <div className="lg:col-span-8">
              {!selectedResume ? (
                <EmptyState
                  icon={<LuFileText className="text-2xl" />}
                  title="No Resume Selected"
                  description="Upload a PDF resume on the left to view extracted skills, projects, experience, and grounded evidence."
                />
              ) : (
                <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 flex flex-col gap-6">
                  {/* Top Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-black">
                          {selectedResume.fileMetadata?.originalName}
                        </h2>
                        <span className="text-[11px] font-semibold bg-black text-white px-2.5 py-0.5 rounded-full">
                          {analysis.experienceLevel || "Not Specified"}
                        </span>
                        {analysis.estimatedExperienceYears !== null &&
                          analysis.estimatedExperienceYears !== undefined && (
                            <span className="text-[11px] font-semibold bg-gray-100 text-gray-700 px-2.5 py-0.5 rounded-full">
                              ~{analysis.estimatedExperienceYears} yrs exp
                            </span>
                          )}
                      </div>
                      <p className="text-xs text-gray-400 mt-1">
                        PII Redacted: {selectedResume.piiRedacted ? "Yes" : "No"} ·
                        Analysis {selectedResume.analysisVersion || "v1"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedResume.processingStatus === "completed" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/resume-prep/new?resumeId=${selectedResume._id}`)
                            }
                            className="flex items-center gap-1.5 text-xs font-semibold neu-raised border border-[#D8D6D0] hover:bg-[#EBEAE6] text-[#1C1C1C] px-3.5 py-2 rounded-xl cursor-pointer transition-colors"
                          >
                            <LuSparkles className="text-xs text-[#363636]" aria-hidden="true" /> Start Resume Practice
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/mock-interview/new?resumeId=${selectedResume._id}`)
                            }
                            className="flex items-center gap-1.5 text-xs font-semibold bg-[#111111] hover:bg-[#363636] text-[#FDFCF9] px-3.5 py-2 rounded-xl cursor-pointer transition-colors"
                          >
                            <LuMic className="text-xs text-[#C8BEB0]" aria-hidden="true" /> Start Mock Interview
                          </button>
                        </>
                      )}
                      {selectedResume.processingStatus === "completed" &&
                        (!isEditing ? (
                          <button
                            type="button"
                            onClick={handleStartEdit}
                            className="flex items-center gap-1.5 text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-black px-3.5 py-2 rounded-xl cursor-pointer transition-colors"
                          >
                            <LuPencil className="text-xs" /> Edit Details
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsEditing(false)}
                            className="flex items-center gap-1.5 text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 px-3.5 py-2 rounded-xl cursor-pointer"
                          >
                            <LuX className="text-xs" /> Cancel
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Async Queued / Processing State */}
                  {(selectedResume.processingStatus === "queued" ||
                    selectedResume.processingStatus === "processing") && (
                    <div className="bg-gray-50 border border-gray-200 rounded-2xl p-6 flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <LuLoaderCircle className="text-lg text-black animate-spin" />
                          <div>
                            <p className="text-sm font-bold text-black">
                              {STAGE_LABELS[selectedResume.processingStage] ||
                                "Processing resume in background..."}
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              Background analysis in progress · Safe to refresh this page
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-black bg-white border border-gray-200 px-3 py-1 rounded-full">
                          {selectedResume.processingProgress ?? 0}%
                        </span>
                      </div>

                      <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-black transition-all duration-300"
                          style={{ width: `${selectedResume.processingProgress ?? 0}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>
                          {pollTimedOut
                            ? "Background worker is still taking longer than expected. Click Check Status to refresh."
                            : "Polling background worker status..."}
                        </span>
                        <button
                          type="button"
                          onClick={() => startPolling(selectedResume._id)}
                          className="inline-flex items-center gap-1.5 font-semibold text-black hover:underline cursor-pointer"
                        >
                          <LuRefreshCw className="text-xs" /> Check Status
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Failed State with Retry Control */}
                  {selectedResume.processingStatus === "failed" && (
                    <div className="bg-red-50 border border-red-200 rounded-2xl p-6 flex flex-col gap-3">
                      <div className="flex items-start gap-2.5 text-red-700">
                        <LuCircleAlert className="text-lg shrink-0 mt-0.5" />
                        <div>
                          <h3 className="text-sm font-bold">Resume Processing Failed</h3>
                          <p className="text-xs mt-1">
                            {selectedResume.processingError?.message ||
                              "An error occurred while processing this resume."}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          disabled={isRetrying}
                          onClick={() => handleRetryResume(selectedResume._id)}
                          className="btn-small disabled:opacity-50"
                        >
                          {isRetrying ? (
                            <SpinnerLoader />
                          ) : (
                            <LuRefreshCw className="text-xs" />
                          )}
                          Retry Analysis
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Edit Form or Read View (only when completed) */}
                  {selectedResume.processingStatus === "completed" && isEditing ? (
                    <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                          Candidate Summary
                        </label>
                        <textarea
                          rows={3}
                          value={editForm.candidateSummary}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              candidateSummary: e.target.value,
                            }))
                          }
                          className="w-full mt-1.5 text-sm text-black bg-gray-50 rounded-xl px-3.5 py-2.5 border border-gray-200 outline-none focus:border-black focus:bg-white"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Experience Level
                          </label>
                          <input
                            type="text"
                            value={editForm.experienceLevel}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                experienceLevel: e.target.value,
                              }))
                            }
                            className="w-full mt-1.5 text-sm text-black bg-gray-50 rounded-xl px-3.5 py-2.5 border border-gray-200 outline-none focus:border-black focus:bg-white"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Estimated Years
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="60"
                            step="0.5"
                            value={editForm.estimatedExperienceYears}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                estimatedExperienceYears: e.target.value,
                              }))
                            }
                            className="w-full mt-1.5 text-sm text-black bg-gray-50 rounded-xl px-3.5 py-2.5 border border-gray-200 outline-none focus:border-black focus:bg-white"
                          />
                        </div>
                      </div>

                      {[
                        { key: "technicalSkills", label: "Technical Skills (comma-separated)" },
                        { key: "programmingLanguages", label: "Programming Languages (comma-separated)" },
                        { key: "frameworksAndLibraries", label: "Frameworks & Libraries (comma-separated)" },
                        { key: "databases", label: "Databases (comma-separated)" },
                        { key: "suggestedFocusTopics", label: "Suggested Focus Topics (comma-separated)" },
                      ].map((field) => (
                        <div key={field.key}>
                          <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            {field.label}
                          </label>
                          <input
                            type="text"
                            value={editForm[field.key]}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            className="w-full mt-1.5 text-sm text-black bg-gray-50 rounded-xl px-3.5 py-2.5 border border-gray-200 outline-none focus:border-black focus:bg-white"
                          />
                        </div>
                      ))}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={isSavingEdit}
                          className="btn-small disabled:opacity-50"
                        >
                          {isSavingEdit ? (
                            <SpinnerLoader />
                          ) : (
                            <LuCheck className="text-sm" />
                          )}
                          Save Corrections
                        </button>
                      </div>
                    </form>
                  ) : selectedResume.processingStatus === "completed" ? (
                    <>
                      {/* Summary */}
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                          Candidate Summary
                        </h3>
                        <p className="text-sm text-gray-700 leading-relaxed">
                          {analysis.candidateSummary}
                        </p>
                      </div>

                      {/* Skills Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <SkillGroup
                          iconNode={<LuSparkles className="text-xs" />}
                          title="Technical Skills"
                          items={analysis.technicalSkills}
                        />
                        <SkillGroup
                          iconNode={<LuCode className="text-xs" />}
                          title="Programming Languages"
                          items={analysis.programmingLanguages}
                        />
                        <SkillGroup
                          iconNode={<LuLayers className="text-xs" />}
                          title="Frameworks & Libraries"
                          items={analysis.frameworksAndLibraries}
                        />
                        <SkillGroup
                          iconNode={<LuDatabase className="text-xs" />}
                          title="Databases"
                          items={analysis.databases}
                        />
                      </div>

                      {/* Projects */}
                      {analysis.projects?.length > 0 && (
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-1.5">
                            <LuFolderGit2 /> Projects
                          </h3>
                          <div className="grid grid-cols-1 gap-3">
                            {analysis.projects.map((proj, idx) => (
                              <div
                                key={idx}
                                className="border border-gray-100 bg-gray-50 rounded-2xl p-4"
                              >
                                <h4 className="text-sm font-bold text-black">
                                  {proj.name}
                                </h4>
                                {proj.description && (
                                  <p className="text-xs text-gray-600 mt-1">
                                    {proj.description}
                                  </p>
                                )}
                                {proj.highlights?.length > 0 && (
                                  <ul className="list-disc pl-4 mt-2 space-y-1 text-xs text-gray-700">
                                    {proj.highlights.map((h, i) => (
                                      <li key={i}>{h}</li>
                                    ))}
                                  </ul>
                                )}
                                {proj.technologies?.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                                    {proj.technologies.map((tech, i) => (
                                      <span
                                        key={i}
                                        className="text-[11px] bg-white border border-gray-200 px-2 py-0.5 rounded-full text-gray-700"
                                      >
                                        {tech}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {proj.evidence && (
                                  <p className="mt-2.5 text-[11px] text-gray-500 italic flex items-start gap-1.5">
                                    <LuQuote className="shrink-0 mt-0.5" />
                                    “{proj.evidence}”
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Work Experience & Internships */}
                      {(analysis.workExperience?.length > 0 ||
                        analysis.internships?.length > 0) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {analysis.workExperience?.length > 0 && (
                            <div>
                              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2.5 flex items-center gap-1.5">
                                <LuBriefcase /> Work Experience
                              </h3>
                              <div className="space-y-2.5">
                                {analysis.workExperience.map((exp, idx) => (
                                  <div
                                    key={idx}
                                    className="bg-gray-50 border border-gray-100 rounded-xl p-3.5"
                                  >
                                    <p className="text-xs font-bold text-black">
                                      {exp.role} · {exp.company}
                                    </p>
                                    {exp.duration && (
                                      <p className="text-[11px] text-gray-400">
                                        {exp.duration}
                                      </p>
                                    )}
                                    {exp.highlights?.length > 0 && (
                                      <ul className="list-disc pl-4 mt-1.5 space-y-0.5 text-[11px] text-gray-600">
                                        {exp.highlights.map((h, i) => (
                                          <li key={i}>{h}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {analysis.internships?.length > 0 && (
                            <div>
                              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2.5 flex items-center gap-1.5">
                                <LuBriefcase /> Internships
                              </h3>
                              <div className="space-y-2.5">
                                {analysis.internships.map((intern, idx) => (
                                  <div
                                    key={idx}
                                    className="bg-gray-50 border border-gray-100 rounded-xl p-3.5"
                                  >
                                    <p className="text-xs font-bold text-black">
                                      {intern.role} · {intern.organization}
                                    </p>
                                    {intern.duration && (
                                      <p className="text-[11px] text-gray-400">
                                        {intern.duration}
                                      </p>
                                    )}
                                    {intern.highlights?.length > 0 && (
                                      <ul className="list-disc pl-4 mt-1.5 space-y-0.5 text-[11px] text-gray-600">
                                        {intern.highlights.map((h, i) => (
                                          <li key={i}>{h}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Education, Certifications, Achievements */}
                      {(analysis.education?.length > 0 ||
                        analysis.certifications?.length > 0 ||
                        analysis.achievements?.length > 0) && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          {analysis.education?.length > 0 && (
                            <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
                                <LuGraduationCap /> Education
                              </h3>
                              <ul className="space-y-2 text-xs text-gray-700">
                                {analysis.education.map((edu, i) => (
                                  <li key={i}>
                                    <p className="font-semibold text-black">{edu.degree}</p>
                                    <p className="text-gray-500">{edu.institution}</p>
                                    {edu.period && (
                                      <p className="text-[11px] text-gray-400">{edu.period}</p>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {analysis.certifications?.length > 0 && (
                            <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
                                <LuAward /> Certifications
                              </h3>
                              <ul className="space-y-1.5 text-xs text-gray-700">
                                {analysis.certifications.map((c, i) => (
                                  <li key={i}>
                                    <span className="font-semibold text-black">{c.name}</span>
                                    {c.issuer ? ` — ${c.issuer}` : ""}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {analysis.achievements?.length > 0 && (
                            <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
                                <LuSparkles /> Achievements
                              </h3>
                              <ul className="list-disc pl-4 space-y-1 text-xs text-gray-700">
                                {analysis.achievements.map((a, i) => (
                                  <li key={i}>{a.title}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Evidence & Focus Topics */}
                      {analysis.suggestedFocusTopics?.length > 0 && (
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                            Suggested Focus Topics
                          </h3>
                          <div className="flex flex-wrap gap-1.5">
                            {analysis.suggestedFocusTopics.map((topic, idx) => (
                              <span
                                key={idx}
                                className="text-xs font-semibold text-white bg-black px-3 py-1 rounded-full"
                              >
                                {topic}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {analysis.evidence?.length > 0 && (
                        <div className="border-t border-gray-100 pt-4">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2.5 flex items-center gap-1.5">
                            <LuQuote /> Grounded Source Evidence
                          </h3>
                          <div className="space-y-2">
                            {analysis.evidence.map((ev, idx) => (
                              <div
                                key={idx}
                                className="text-xs bg-gray-50 border border-gray-100 rounded-xl px-3.5 py-2.5"
                              >
                                <span className="font-semibold text-black">{ev.claim}:</span>{" "}
                                <span className="text-gray-500 italic">“{ev.sourceQuote}”</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </div>
      </ContentContainer>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Resume?"
        message={`Are you sure you want to permanently delete "${
          deleteTarget?.fileMetadata?.originalName || "this resume"
        }"?`}
        confirmLabel="Delete Resume"
      />
    </AppShell>
  );
};

export default ResumeManagement;
