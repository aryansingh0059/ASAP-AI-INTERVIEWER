import React, { useContext, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LuArrowRight,
  LuBookOpen,
  LuCheck,
  LuFileText,
  LuLayers,
  LuMail,
  LuMic,
  LuSlidersHorizontal,
  LuVolume2,
  LuVolumeX,
} from "react-icons/lu";
import LOGO from "../assets/logo.svg";
import { APP_FEATURES } from "../utils/data";
import Modal from "../components/Modal";
import Login from "./Auth/Login";
import SignUp from "./Auth/SignUp";
import { UserContext } from "../context/userContext";
import ProfileInfoCard from "../components/Cards/ProfileInfoCard";

const HOW_IT_WORKS_STEPS = [
  {
    num: "01",
    title: "Choose Your Role or Upload a Resume",
    body: "Start from a target engineering stack or privately upload a PDF resume so questions anchor directly in your projects.",
  },
  {
    num: "02",
    title: "Configure Interview Round & Difficulty",
    body: "Set Technical, Behavioral, or Mixed formats along with Beginner, Intermediate, or Advanced difficulty and session length.",
  },
  {
    num: "03",
    title: "Practice Live by Voice or Text",
    body: "Answer one timed question at a time with browser speech recognition, spoken prompts, and adaptive follow-up questions.",
  },
  {
    num: "04",
    title: "Review Deterministic Rubric Feedback",
    body: "Inspect weighted criterion scores, evidence-based notes, missing concepts, and score progression across completed rounds.",
  },
];

const PRACTICE_PILLARS = [
  {
    num: "01",
    icon: LuBookOpen,
    title: "Domain & Stack Practice",
    body: "Generate structured technical Q&As, pin core concepts, write personal study notes, and drill deep-dive explanations.",
    targetPath: "/domain-practice",
    highlights: ["Role & experience targeting", "Concept deep-dive drawer", "Pin & save personal notes"],
  },
  {
    num: "02",
    icon: LuFileText,
    title: "Resume-Grounded Prep",
    body: "Extract verified projects and skills from your uploaded PDF resume to rehearse authentic experience-backed questions.",
    targetPath: "/resume-prep/new",
    highlights: ["Private PDF extraction", "Optional JD gap matching", "Follow-up question trails"],
  },
  {
    num: "03",
    icon: LuMic,
    title: "Interactive AI Mock Interview",
    body: "Simulate a timed conversational room with spoken AI questions, editable transcripts, adaptive follow-ups, and rubric reports.",
    targetPath: "/mock-interview/new",
    highlights: ["Voice & text response modes", "Server-enforced timer", "Weighted rubric assessment"],
  },
];

const ROLE_CATEGORIES = ["All Tracks", "Engineering", "Data & AI", "Architecture & Soft Skills"];

const INTERVIEW_ROLES = [
  {
    title: "Full Stack Engineer",
    category: "Engineering",
    focus: "React · Node.js · REST APIs · SQL / NoSQL",
    rounds: "Technical · Project Deep-Dive",
  },
  {
    title: "Backend Systems Engineer",
    category: "Engineering",
    focus: "Concurrency · Caching · Indexing · Queue Workers",
    rounds: "System Reliability · Databases",
  },
  {
    title: "Frontend UI Architect",
    category: "Engineering",
    focus: "React 19 · Accessibility · State · Rendering",
    rounds: "Component Design · Browser Perf",
  },
  {
    title: "GenAI & LLM Engineer",
    category: "Data & AI",
    focus: "Structured Outputs · RAG · Retrieval · Evaluation",
    rounds: "Applied AI · Reliability",
  },
  {
    title: "Data & Pipeline Engineer",
    category: "Data & AI",
    focus: "Query Tuning · Modeling · ETL · Schema Design",
    rounds: "Data Modeling · Scale",
  },
  {
    title: "Engineering Leadership & HR",
    category: "Architecture & Soft Skills",
    focus: "Trade-Offs · Ownership · Conflict Resolution",
    rounds: "Behavioral · Communication",
  },
];

/**
 * Minimal auto-playing showcase video frame with no native browser chrome
 * (no play/pause, timeline, fullscreen, or overflow menu) and a single speaker mute toggle.
 */
const DemoVideoFrame = ({ src, ariaLabel, captionTitle, captionDetail }) => {
  const videoRef = useRef(null);
  const [isMuted, setIsMuted] = useState(true);

  const handleToggleSound = () => {
    const nextMuted = !isMuted;
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
    setIsMuted(nextMuted);
  };

  return (
    <div className="rounded-3xl p-3 sm:p-4 neu-elevated border border-[#D8D6D0]">
      <div className="relative rounded-2xl overflow-hidden bg-[#1C1C1C] border border-[#D8D6D0]">
        <video
          ref={videoRef}
          src={src}
          autoPlay
          loop
          muted={isMuted}
          playsInline
          preload="metadata"
          disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()}
          className="w-full h-auto block select-none"
          aria-label={ariaLabel}
        />

        <button
          type="button"
          onClick={handleToggleSound}
          aria-label={isMuted ? "Turn sound on" : "Turn sound off"}
          aria-pressed={!isMuted}
          title={isMuted ? "Unmute sound" : "Mute sound"}
          className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-[#111111]/85 text-[#FDFCF9] border border-[#D8D6D0]/30 hover:bg-[#111111] flex items-center justify-center shadow-md cursor-pointer transition-colors"
        >
          {isMuted ? (
            <LuVolumeX className="text-base" aria-hidden="true" />
          ) : (
            <LuVolume2 className="text-base" aria-hidden="true" />
          )}
        </button>
      </div>
      <div className="px-2 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E5C58]">
        <span className="font-medium text-[#363636]">{captionTitle}</span>
        <span>{captionDetail}</span>
      </div>
    </div>
  );
};

const LandingPage = () => {
  const { user } = useContext(UserContext);
  const navigate = useNavigate();

  const [openAuthModal, setOpenAuthModal] = useState(false);
  const [currentPage, setCurrentPage] = useState("login");
  const [selectedRoleCategory, setSelectedRoleCategory] = useState("All Tracks");

  const handleCTA = (targetPath = "/dashboard") => {
    if (!user) {
      setOpenAuthModal(true);
    } else {
      navigate(targetPath);
    }
  };

  const visibleRoles =
    selectedRoleCategory === "All Tracks"
      ? INTERVIEW_ROLES
      : INTERVIEW_ROLES.filter((r) => r.category === selectedRoleCategory);

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#1C1C1C] overflow-x-clip">
      {/* Header */}
      <header className="border-b border-[#D8D6D0] bg-[#F5F4F0]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            className="flex items-center gap-2 sm:gap-2.5 text-left cursor-pointer shrink-0"
            onClick={() => navigate("/")}
          >
            <span className="w-9 h-9 rounded-xl neu-raised border border-[#D8D6D0] flex items-center justify-center shrink-0">
              <img src={LOGO} alt="ASAP AI Interviewer Logo" className="w-5 h-5" />
            </span>
            <span className="text-base sm:text-lg font-bold tracking-tight text-[#1C1C1C] font-editorial whitespace-nowrap">
              ASAP{" "}
              <span className="text-[#5E5C58] font-medium hidden sm:inline">AI Interviewer</span>
              <span className="text-[#5E5C58] font-medium sm:hidden">AI</span>
            </span>
          </button>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#5E5C58]">
            <a href="#how-it-works" className="hover:text-[#1C1C1C] transition-colors">
              How It Works
            </a>
            <a href="#practice-modes" className="hover:text-[#1C1C1C] transition-colors">
              Practice Modes
            </a>
            <a href="#roles" className="hover:text-[#1C1C1C] transition-colors">
              Roles &amp; Tracks
            </a>
            <button
              type="button"
              onClick={() => navigate("/contact")}
              className="hover:text-[#1C1C1C] transition-colors cursor-pointer"
            >
              Contact
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate("/contact")}
              className="md:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5C58] hover:text-[#1C1C1C] transition-colors cursor-pointer"
            >
              <LuMail className="text-sm" aria-hidden="true" />
              <span>Contact</span>
            </button>

            {user ? (
              <ProfileInfoCard />
            ) : (
              <button
                type="button"
                onClick={() => setOpenAuthModal(true)}
                className="h-9 sm:h-10 px-3.5 sm:px-5 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] transition-colors cursor-pointer whitespace-nowrap"
              >
                Login / Sign Up
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 sm:px-8">
        {/* Editorial Hero + Primary Video Showcase */}
        <section className="pt-12 sm:pt-16 pb-14 sm:pb-20 space-y-10">
          <div className="max-w-3xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full neu-inset border border-[#D8D6D0] text-[11px] font-semibold uppercase tracking-widest text-[#363636]">
              <span>AI Interview Practice Studio</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-[#1C1C1C] leading-[1.06] font-editorial">
              Rehearse real interviews.{" "}
              <span className="text-[#5E5C58] font-medium">
                Improve with every answer.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#5E5C58] leading-relaxed max-w-2xl mx-auto">
              Practice role-specific domain questions, anchor sessions directly in your uploaded resume, and complete timed voice or text mock interviews with transparent rubric feedback.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => handleCTA("/dashboard")}
                className="inline-flex items-center gap-2.5 h-12 px-7 rounded-2xl bg-[#111111] text-[#FDFCF9] text-sm font-semibold hover:bg-[#363636] transition-colors cursor-pointer"
              >
                <span>{user ? "Open Practice Studio" : "Start Practicing Free"}</span>
                <LuArrowRight className="text-base" aria-hidden="true" />
              </button>

              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 h-12 px-6 rounded-2xl border border-[#D8D6D0] neu-raised text-sm font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] transition-colors"
              >
                <span>See How It Works</span>
              </a>
            </div>
          </div>

          {/* Primary Video Container: Natural Aspect Ratio Preserved */}
          <div id="product-demo" className="max-w-5xl mx-auto">
            <DemoVideoFrame
              src="/hero-interview-demo.mp4"
              ariaLabel="Candidate practicing a live technical voice interview with ASAP AI Interviewer"
              captionTitle="Conversational Voice Mock Interview · Live Transcript Preview"
              captionDetail="Adaptive follow-ups · Spoken prompts · Self-reviewed transcripts"
            />
          </div>
        </section>

        {/* How It Works + Interactive Studio Walkthrough Video */}
        <section id="how-it-works" className="py-16 border-t border-[#D8D6D0] space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#5E5C58]">
                How It Works
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#1C1C1C] tracking-tight font-editorial">
                From setup to rubric evaluation in four structured steps
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleCTA("/mock-interview/new")}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#1C1C1C] underline underline-offset-4 hover:text-[#363636] cursor-pointer self-start md:self-auto"
            >
              <span>Launch Mock Interview Setup</span>
              <LuArrowRight aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* 4-Step Editorial Breakdown */}
            <div className="lg:col-span-5 space-y-3.5">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-2xl bg-[#FDFCF9] border border-[#D8D6D0] p-4 sm:p-5 neu-raised flex items-start gap-3.5"
                >
                  <span className="w-8 h-8 rounded-xl neu-inset border border-[#D8D6D0] text-xs font-bold font-editorial text-[#1C1C1C] flex items-center justify-center shrink-0 mt-0.5">
                    {step.num}
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[#1C1C1C] font-editorial">
                      {step.title}
                    </h3>
                    <p className="text-xs text-[#5E5C58] leading-relaxed">
                      {step.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Secondary Platform Showcase Video */}
            <div className="lg:col-span-7">
              <DemoVideoFrame
                src="/studio-analytics-demo.mp4"
                ariaLabel="Live interview simulator and rubric performance analytics walkthrough"
                captionTitle="Interview Simulator & Performance Rubric Walkthrough"
                captionDetail="Criterion scores · Skill trends · Question-by-question review"
              />
            </div>
          </div>
        </section>

        {/* Three Practice Modes Overview */}
        <section id="practice-modes" className="py-16 border-t border-[#D8D6D0] space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#5E5C58]">
              Three Independent Modes
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#1C1C1C] tracking-tight font-editorial">
              Built for focused concept review, resume alignment, and timed rehearsal
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PRACTICE_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.num}
                  className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="w-10 h-10 rounded-xl neu-inset border border-[#D8D6D0] text-[#1C1C1C] flex items-center justify-center">
                        <Icon className="text-lg" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-semibold text-[#5E5C58] font-editorial">
                        {item.num}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-base font-bold text-[#1C1C1C] font-editorial">
                        {item.title}
                      </h3>
                      <p className="text-sm text-[#5E5C58] leading-relaxed">{item.body}</p>
                    </div>

                    <ul className="space-y-1.5 pt-1">
                      {item.highlights.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex items-center gap-2 text-xs text-[#363636]"
                        >
                          <LuCheck className="text-xs text-[#1C1C1C] shrink-0" aria-hidden="true" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCTA(item.targetPath)}
                    className="w-full h-10 rounded-xl border border-[#D8D6D0] bg-[#EBEAE6] hover:bg-[#DFDDD7] text-xs font-semibold text-[#1C1C1C] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Explore Mode</span>
                    <LuArrowRight className="text-xs" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Role & Track Explorer */}
        <section id="roles" className="py-16 border-t border-[#D8D6D0] space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#5E5C58]">
                Roles &amp; Practice Tracks
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#1C1C1C] tracking-tight font-editorial">
                Tailor questions to the exact role and round you are preparing for
              </h2>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter role tracks">
              {ROLE_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={selectedRoleCategory === category}
                  onClick={() => setSelectedRoleCategory(category)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    selectedRoleCategory === category
                      ? "bg-[#111111] text-[#FDFCF9] border-[#111111]"
                      : "bg-[#EBEAE6] text-[#363636] border-[#D8D6D0] hover:bg-[#DFDDD7]"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleRoles.map((role) => (
              <div
                key={role.title}
                className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-5 neu-raised flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-[#EBEAE6] border border-[#D8D6D0] text-[#363636]">
                      <LuLayers className="text-[11px]" aria-hidden="true" />
                      {role.category}
                    </span>
                    <span className="text-[11px] text-[#5E5C58] font-medium">
                      {role.rounds}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#1C1C1C] font-editorial">
                    {role.title}
                  </h3>
                  <p className="text-xs text-[#5E5C58] leading-relaxed">{role.focus}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleCTA("/domain-practice")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1C1C] hover:underline underline-offset-4 cursor-pointer self-start"
                >
                  <span>Practice this track</span>
                  <LuArrowRight aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Platform Capabilities Grid */}
        <section className="py-16 border-t border-[#D8D6D0] space-y-8">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#5E5C58]">
              Platform Architecture
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#1C1C1C] tracking-tight font-editorial">
              Calm, reliable preparation from first note to final evaluation
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {APP_FEATURES.map((feature) => (
              <div
                key={feature.id}
                className="bg-[#FDFCF9] border border-[#D8D6D0] rounded-2xl p-6 space-y-2.5"
              >
                <span className="inline-block text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#EBEAE6] text-[#363636] border border-[#D8D6D0]">
                  {feature.id}
                </span>
                <h3 className="text-base font-bold text-[#1C1C1C] font-editorial">
                  {feature.title}
                </h3>
                <p className="text-sm text-[#5E5C58] leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Editorial Closing Strip */}
      <section className="bg-[#1C1C1C] text-[#FDFCF9] py-16 px-5 sm:px-8 mt-6">
        <div className="max-w-4xl mx-auto text-center space-y-4">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#C8BEB0]">
            <LuSlidersHorizontal aria-hidden="true" /> Ready When You Are
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight font-editorial">
            Start your next interview session in under a minute
          </h2>
          <p className="text-sm text-[#C8BEB0] max-w-lg mx-auto">
            Create your free workspace to generate stack questions, keep private resume contexts, and review rubric-scored mock interviews.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleCTA("/dashboard")}
              className="inline-flex items-center gap-2.5 h-12 px-8 rounded-2xl bg-[#FDFCF9] text-[#111111] text-sm font-bold hover:bg-[#EBEAE6] transition-colors cursor-pointer"
            >
              <span>{user ? "Go to Workspace" : "Get Started Free"}</span>
              <LuArrowRight className="text-base" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#F5F4F0] border-t border-[#D8D6D0] px-5 sm:px-8 py-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5E5C58]">
          <div className="flex items-center gap-2.5">
            <img src={LOGO} alt="" aria-hidden="true" className="w-4 h-4" />
            <span className="font-semibold text-[#1C1C1C]">ASAP AI Interviewer</span>
            <span>· Independent Practice Studio</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a href="#how-it-works" className="hover:text-[#1C1C1C] transition-colors">
              How It Works
            </a>
            <a href="#practice-modes" className="hover:text-[#1C1C1C] transition-colors">
              Practice Modes
            </a>
            <a href="#roles" className="hover:text-[#1C1C1C] transition-colors">
              Roles &amp; Tracks
            </a>
            <button
              type="button"
              onClick={() => navigate("/contact")}
              className="inline-flex items-center gap-1.5 font-semibold text-[#363636] hover:text-[#1C1C1C] cursor-pointer"
            >
              <LuMail className="text-sm" aria-hidden="true" />
              <span>Contact / Collaborate</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Auth Modal */}
      <Modal
        isOpen={openAuthModal}
        onClose={() => {
          setOpenAuthModal(false);
          setCurrentPage("login");
        }}
        hideHeader
      >
        <div>
          {currentPage === "login" && <Login setCurrentPage={setCurrentPage} />}
          {currentPage === "signup" && <SignUp setCurrentPage={setCurrentPage} />}
        </div>
      </Modal>
    </div>
  );
};

export default LandingPage;
