import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom';
import moment from "moment";
import { AnimatePresence , motion } from "framer-motion";
import {
  LuCircleAlert,
  LuEye,
  LuEyeOff,
  LuListCollapse,
  LuLoaderCircle,
  LuRefreshCw,
} from 'react-icons/lu';
import SpinnerLoader from "../../components/Loader/SpinnerLoader";
import { toast } from "react-hot-toast";
import DashboardLayout from '../../components/layouts/DashboardLayout';
import RoleInfoHeader from './components/RoleInfoHeader';
import axiosInstance from '../../utils/axiosInstance';
import { API_PATHS } from '../../utils/apiPaths';
import QuestionCard from '../../components/Cards/QuestionCard';
import AIResponsePreview from './components/AIResponsePreview';
import Drawer from '../../components/Drawer';
import SkeletonLoader from '../../components/Loader/SkeletonLoader';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorState from '../../components/ui/ErrorState';
import ContentContainer from '../../components/ui/ContentContainer';

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 60;

const MotionDiv = motion.div;

const GENERATION_STAGE_LABELS = {
  queued: "Queued for background personalized question generation...",
  preparing_context: "Preparing grounded resume context...",
  generating_questions: "Generating personalized interview Q&A...",
  saving_questions: "Validating & saving personalized questions...",
  completed: "Completed",
  failed: "Question generation failed",
};

const InterviewPrep = () => {
  const { sessionId } = useParams();

  const [sessionData, setSessionData] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const [openLeanMoreDrawer, setOpenLeanMoreDrawer] = useState(false);
  const [explanation, setExplanation] = useState(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState("");
  const [isUpdateLoader, setIsUpdateLoader] = useState(false);

  // Mode 2 Resume Prep UI Controls
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [difficultyFilter, setDifficultyFilter] = useState("All");
  const [groundingFilter, setGroundingFilter] = useState("All");
  const [showAllAnswers, setShowAllAnswers] = useState(true);
  const [regenStatus, setRegenStatus] = useState(null);

  const statusPollRef = useRef(null);

  const clearPollTimer = () => {
    if (statusPollRef.current) {
      clearTimeout(statusPollRef.current);
      statusPollRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearPollTimer();
  }, []);

  const pollResumeSessionStatus = (id, attempt = 0) => {
    clearPollTimer();
    if (attempt >= MAX_POLL_ATTEMPTS) return;

    statusPollRef.current = setTimeout(async () => {
      try {
        const res = await axiosInstance.get(API_PATHS.RESUME_SESSION.GET_STATUS(id));
        const statusData = res.data;
        setRegenStatus(statusData);
        if (statusData?.session) {
          setSessionData(statusData.session);
        }

        if (statusData?.generationStatus === "completed") {
          setIsUpdateLoader(false);
          toast.success("Personalized interview questions updated!");
          return;
        }
        if (statusData?.generationStatus === "failed") {
          setIsUpdateLoader(false);
          toast.error(statusData.generationError?.message || "Generation failed.");
          return;
        }

        pollResumeSessionStatus(id, attempt + 1);
      } catch {
        pollResumeSessionStatus(id, attempt + 1);
      }
    }, POLL_INTERVAL_MS);
  };

  // Fetch session data by session id
  const fetchSessionDetailsById = async () => {
    setInitialError("");
    try {
      const response = await axiosInstance.get(
        API_PATHS.SESSION.GET_ONE(sessionId)
      );

      if(response.data && response.data.session){
        const fetched = response.data.session;
        setSessionData(fetched);
        if (
          fetched.mode === "resume" &&
          (fetched.generationStatus === "queued" || fetched.generationStatus === "processing")
        ) {
          setRegenStatus({
            generationStatus: fetched.generationStatus,
            generationStage: fetched.generationStage,
            generationProgress: fetched.generationProgress,
          });
          pollResumeSessionStatus(fetched._id, 0);
        } else {
          setRegenStatus(null);
        }
      }
    } catch (error) {
      setInitialError(
        error?.response?.data?.message || "Failed to load practice session."
      );
    } finally {
      setIsInitialLoading(false);
    }
  };

  // Generate Concept Explanation
  const generateConceptExplanation = async (question) => {
    try{
      setErrorMsg("");
      setExplanation(null);

      setIsLoading(true);
      setOpenLeanMoreDrawer(true);

      const response = await axiosInstance.post(
        API_PATHS.AI.GENERATE_EXPLANATION,
        {
          question,
        }
      );

      if(response.data){
        setExplanation(response.data);
      }
    }catch (error){
      setExplanation(null);
      setErrorMsg("Failed to generate explanation, try again later");
      console.error("Error:", error);
    }finally{
      setIsLoading(false);
    }
  };

  // Pin Question (updates local state cleanly without refetching entire session)
  const toggleQuestionPinStatus = async (questionId) => {
    try {
      const response = await axiosInstance.post(
        API_PATHS.QUESTION.PIN(questionId)
      );
      const updated = response.data?.question;
      if (updated) {
        setSessionData((prev) =>
          prev
            ? {
                ...prev,
                questions: (prev.questions || []).map((q) =>
                  q._id === questionId ? { ...q, isPinned: updated.isPinned } : q
                ),
              }
            : prev
        );
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to update pin status");
    }
  };

  // Save Personal Note (updates local state cleanly without refetching entire session)
  const handleSaveQuestionNote = async (questionId, note) => {
    try {
      const response = await axiosInstance.post(
        API_PATHS.QUESTION.UPDATE_NOTE(questionId),
        { note }
      );
      const updated = response.data?.question;
      if (updated) {
        toast.success("Note saved");
        setSessionData((prev) =>
          prev
            ? {
                ...prev,
                questions: (prev.questions || []).map((q) =>
                  q._id === questionId ? { ...q, note: updated.note } : q
                ),
              }
            : prev
        );
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to save note");
    }
  };

  // Mode 1: Add more questions to a domain session
  const uploadMoreQuestions = async () => {
    try{
      setIsUpdateLoader(true);

      const aiResponse = await axiosInstance.post(
        API_PATHS.AI.GENERATE_QUESTIONS,
        {
          role: sessionData?.role,
          experience: sessionData?.experience,
          topicsToFocus: sessionData?.topicsToFocus,
          numberOfQuestions: 10,
        }
      );

      const generatedQuestions = aiResponse.data;

      const response = await axiosInstance.post(
        API_PATHS.QUESTION.ADD_TO_SESSION,
        {
          sessionId,
          questions: generatedQuestions,
        }
      );

      if(response.data){
        toast.success("Added More Q&A!!");
        fetchSessionDetailsById();
      }

    }catch(error){
      toast.error(
        error?.response?.data?.message || "Something went wrong. Please try again."
      );
    }finally{
      setIsUpdateLoader(false);
    }
  };

  // Mode 2: Append or replace unpinned resume-based questions
  const handleRegenerateResumeQuestions = async (mode = "append", count = 5) => {
    try {
      setIsUpdateLoader(true);
      const response = await axiosInstance.post(
        API_PATHS.RESUME_SESSION.REGENERATE(sessionId),
        { mode, questionCount: count },
        { timeout: 65000 }
      );
      const data = response.data;
      if (data?.generationStatus === "completed" && data?.session) {
        setSessionData(data.session);
        setRegenStatus(null);
        setIsUpdateLoader(false);
        toast.success(
          mode === "replace"
            ? "Replaced unpinned questions with a fresh batch!"
            : "Added personalized questions!"
        );
        return;
      }

      setRegenStatus(data);
      pollResumeSessionStatus(sessionId, 0);
    } catch (error) {
      setIsUpdateLoader(false);
      toast.error(
        error?.response?.data?.message || "Failed to regenerate personalized questions."
      );
    }
  };

  const handleRetryFailedGeneration = async () => {
    try {
      setIsUpdateLoader(true);
      const response = await axiosInstance.post(
        API_PATHS.RESUME_SESSION.RETRY(sessionId),
        {},
        { timeout: 65000 }
      );
      const data = response.data;
      if (data?.generationStatus === "completed" && data?.session) {
        setSessionData(data.session);
        setRegenStatus(null);
        setIsUpdateLoader(false);
        toast.success("Questions generated!");
        return;
      }
      setRegenStatus(data);
      pollResumeSessionStatus(sessionId, 0);
    } catch (error) {
      setIsUpdateLoader(false);
      toast.error(error?.response?.data?.message || "Retry failed.");
    }
  };

  useEffect(() => {
    if(sessionId){
      fetchSessionDetailsById();
    }

    return () => {};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const isResumeMode = sessionData?.mode === "resume";

  const availableCategories = useMemo(() => {
    const set = new Set(["All"]);
    for (const q of sessionData?.questions || []) {
      if (q?.category) set.add(q.category);
    }
    return Array.from(set);
  }, [sessionData?.questions]);

  const availableDifficulties = useMemo(() => {
    const set = new Set(["All"]);
    for (const q of sessionData?.questions || []) {
      if (q?.difficulty) set.add(q.difficulty);
    }
    return Array.from(set);
  }, [sessionData?.questions]);

  const displayedQuestions = useMemo(() => {
    const list = sessionData?.questions || [];
    if (!isResumeMode) return list;

    return list.filter((q) => {
      if (categoryFilter !== "All" && q?.category !== categoryFilter) return false;
      if (difficultyFilter !== "All" && q?.difficulty !== difficultyFilter) return false;
      if (groundingFilter === "grounded" && !q?.isResumeGrounded) return false;
      if (groundingFilter === "role" && q?.isResumeGrounded) return false;
      return true;
    });
  }, [sessionData?.questions, isResumeMode, categoryFilter, difficultyFilter, groundingFilter]);

  if (isInitialLoading && !sessionData) {
    return (
      <DashboardLayout pageTitle="Practice Workspace">
        <ContentContainer>
          <LoadingSkeleton rows={4} variant="page" label="Loading practice session" />
        </ContentContainer>
      </DashboardLayout>
    );
  }

  if (initialError && !sessionData) {
    return (
      <DashboardLayout pageTitle="Practice Workspace">
        <ContentContainer narrow>
          <ErrorState
            title="Could not open practice session"
            message={initialError}
            onRetry={() => {
              setIsInitialLoading(true);
              fetchSessionDetailsById();
            }}
          />
        </ContentContainer>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout pageTitle={sessionData?.role || "Practice Workspace"}>
      <RoleInfoHeader
        role = {sessionData?.role || ""}
        topicsToFocus = {sessionData?.topicsToFocus || ""}
        experience = {sessionData?.experience || "-"}
        questions = {sessionData?.questions?.length || "-"}
        description = {sessionData?.description || ""}
        mode = {sessionData?.mode || "domain"}
        interviewConfig = {sessionData?.interviewConfig || null}
        resumeSnapshot = {sessionData?.resumeSnapshot || null}
        lastUpdated = {
          sessionData?.updatedAt
           ? moment(sessionData.updatedAt).format("Do MMM YYYY")
           : ""
        }
      />

      <div className='w-9/10 container mx-auto pt-6 pb-10 px-4 md:px-0'>
        <div className='flex flex-wrap items-center justify-between gap-3 mb-5'>
          <h2 className='text-lg font-bold text-black tracking-tight'>Interview Q &amp; A</h2>
          <div className='flex flex-wrap items-center gap-2'>
            {isResumeMode && (
              <button
                type='button'
                onClick={() => setShowAllAnswers((prev) => !prev)}
                className='inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1C1C] bg-[#EBEAE6] hover:bg-[#DFDDD7] border border-[#D8D6D0] px-3.5 py-1.5 rounded-full cursor-pointer transition-colors'
              >
                {showAllAnswers ? <LuEyeOff className='text-xs' /> : <LuEye className='text-xs' />}
                {showAllAnswers ? "Hide All Answers" : "Show All Answers"}
              </button>
            )}
            <span className='text-xs text-[#73716D] font-medium bg-[#EBEAE6] border border-[#D8D6D0] px-3 py-1 rounded-full'>
              {displayedQuestions.length}
              {isResumeMode && displayedQuestions.length !== (sessionData?.questions?.length || 0)
                ? ` of ${sessionData?.questions?.length || 0}`
                : ""}{" "}
              questions
            </span>
          </div>
        </div>

        {/* Mode 2 async progress or failed banner */}
        {isResumeMode &&
          (sessionData?.generationStatus === "queued" ||
            sessionData?.generationStatus === "processing" ||
            regenStatus?.generationStatus === "queued" ||
            regenStatus?.generationStatus === "processing") && (
            <div className='mb-5 bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-4 space-y-2 neu-elevated'>
              <div className='flex items-center justify-between text-xs font-semibold text-[#1C1C1C]'>
                <span className='inline-flex items-center gap-2'>
                  <LuLoaderCircle className='animate-spin' />
                  {GENERATION_STAGE_LABELS[
                    regenStatus?.generationStage || sessionData?.generationStage
                  ] || "Generating personalized questions..."}
                </span>
                <span>
                  {regenStatus?.generationProgress ?? sessionData?.generationProgress ?? 0}%
                </span>
              </div>
              <div className='w-full bg-[#EBEAE6] h-1.5 rounded-full overflow-hidden'>
                <div
                  className='bg-[#1C1C1C] h-full transition-all duration-300'
                  style={{
                    width: `${
                      regenStatus?.generationProgress ?? sessionData?.generationProgress ?? 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

        {isResumeMode && sessionData?.generationStatus === "failed" && (
          <div className='mb-5 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4 flex items-center justify-between gap-3'>
            <div className='flex items-start gap-2 text-xs'>
              <LuCircleAlert className='text-base shrink-0 mt-0.5' />
              <span>
                {sessionData?.generationError?.message ||
                  "Question generation failed for this session."}
              </span>
            </div>
            <button
              type='button'
              disabled={isUpdateLoader}
              onClick={handleRetryFailedGeneration}
              className='inline-flex items-center gap-1.5 text-xs font-semibold bg-rose-700 text-white px-3.5 py-1.5 rounded-full hover:bg-rose-800 cursor-pointer shrink-0'
            >
              <LuRefreshCw className='text-xs' /> Retry
            </button>
          </div>
        )}

        {/* Mode 2 Category, Difficulty & Grounding Filter Bar */}
        {isResumeMode && (sessionData?.questions?.length || 0) > 0 && (
          <div className='mb-6 bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 neu-raised'>
            <div className='flex flex-wrap items-center gap-1.5'>
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type='button'
                  onClick={() => setCategoryFilter(cat)}
                  className={`text-xs font-semibold px-3 py-1 rounded-full border transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#111111] text-[#FDFCF9] border-[#111111]'
                      : 'bg-[#EBEAE6] text-[#363636] border-[#D8D6D0] hover:bg-[#DFDDD7]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className='flex flex-wrap items-center gap-2'>
              <select
                value={groundingFilter}
                onChange={(e) => setGroundingFilter(e.target.value)}
                aria-label='Filter by grounding'
                className='text-xs font-medium bg-[#EBEAE6] text-[#1C1C1C] border border-[#D8D6D0] rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#1C1C1C]'
              >
                <option value='All'>All Sources</option>
                <option value='grounded'>Resume-Grounded</option>
                <option value='role'>General Role / JD</option>
              </select>

              {availableDifficulties.length > 2 && (
                <select
                  value={difficultyFilter}
                  onChange={(e) => setDifficultyFilter(e.target.value)}
                  aria-label='Filter by difficulty'
                  className='text-xs font-medium bg-[#EBEAE6] text-[#1C1C1C] border border-[#D8D6D0] rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#1C1C1C]'
                >
                  {availableDifficulties.map((d) => (
                    <option key={d} value={d}>
                      {d === "All" ? "All Difficulties" : d}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        )}

        <div className='grid grid-cols-12 gap-4 mb-10'>
          <div className='col-span-12'>
            <AnimatePresence>
              {displayedQuestions.map((data, index) => {
                return (
                  <MotionDiv
                    key={data._id || index}
                    initial={{ opacity: 0, y: -20}}
                    animate={{ opacity: 1, y: 0}}
                    exit={{ opacity: 0, scale: 0.95}}
                    transition={{
                      duration: 0.4,
                      type: "spring",
                      stiffness: 100,
                      delay: index*0.05,
                      damping: 15,
                    }}
                    layout
                    layoutId={`question-${data._id || index}`}
                  >
                    <>
                      <QuestionCard
                        question={data?.question}
                        answer={data?.answer}
                        onLearnMore={() =>
                          generateConceptExplanation(data.question)
                        }
                        isPinned={data?.isPinned}
                        onTogglePin={() => toggleQuestionPinStatus(data._id)}
                        isResumeMode={isResumeMode}
                        category={data?.category}
                        difficulty={data?.difficulty}
                        resumeSection={data?.resumeSection}
                        evidence={data?.evidence}
                        isResumeGrounded={Boolean(data?.isResumeGrounded)}
                        explanation={data?.explanation}
                        followUpQuestions={data?.followUpQuestions || []}
                        note={data?.note || ""}
                        onSaveNote={(noteText) => handleSaveQuestionNote(data._id, noteText)}
                        defaultShowAnswer={showAllAnswers}
                      />

                      {!isLoading &&
                        displayedQuestions.length == index + 1 && (
                          <div className='flex flex-wrap items-center justify-center gap-3 mt-6 mb-4'>
                            {isResumeMode ? (
                              <>
                                <button
                                  type='button'
                                  className='flex items-center gap-2 text-sm text-[#FDFCF9] font-semibold bg-[#111111] px-5 py-2.5 rounded-full hover:bg-[#2A2A2A] transition-all duration-200 cursor-pointer shadow-sm disabled:opacity-50'
                                  disabled={isLoading || isUpdateLoader}
                                  onClick={() => handleRegenerateResumeQuestions("append", 5)}
                                >
                                  {isUpdateLoader ? <SpinnerLoader /> : <LuListCollapse className='text-base' />}
                                  Append 5 More
                                </button>
                                <button
                                  type='button'
                                  className='flex items-center gap-2 text-sm text-[#1C1C1C] font-semibold bg-[#EBEAE6] border border-[#D8D6D0] px-5 py-2.5 rounded-full hover:bg-[#DFDDD7] transition-all duration-200 cursor-pointer disabled:opacity-50'
                                  disabled={isLoading || isUpdateLoader}
                                  onClick={() => handleRegenerateResumeQuestions("replace", 5)}
                                >
                                  <LuRefreshCw className='text-sm' />
                                  Replace Unpinned
                                </button>
                              </>
                            ) : (
                              <button
                                className='flex items-center gap-2.5 text-sm text-[#FDFCF9] font-semibold bg-[#111111] px-6 py-2.5 rounded-full hover:bg-[#2A2A2A] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer shadow-sm'
                                disabled={isLoading || isUpdateLoader}
                                onClick={uploadMoreQuestions}
                              >
                                {isUpdateLoader ? (
                                  <SpinnerLoader />
                                ) : (
                                  <LuListCollapse className='text-base'/>
                                )}{" "}
                                Load More Questions
                              </button>
                            )}
                          </div>
                        )
                      }

                    </>
                  </MotionDiv>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        <div>
          <Drawer
            isOpen={openLeanMoreDrawer}
            onClose={() => setOpenLeanMoreDrawer(false)}
            title={!isLoading && explanation?.title ? explanation.title : "Concept Explanation"}
          >
            {errorMsg && (
              <p className='flex gap-2 text-sm text-amber-600 font-medium'>
                <LuCircleAlert className='mt-1' /> {errorMsg}
              </p>
            )}
            {isLoading && <SkeletonLoader/>}
            {!isLoading && explanation && (
              <AIResponsePreview content={explanation?.explanation} />
            )}
          </Drawer>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default InterviewPrep
