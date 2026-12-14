import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  LuArrowRight,
  LuBookOpen,
  LuBrainCircuit,
  LuCheck,
  LuLayers,
  LuSparkles,
} from "react-icons/lu";
import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import PageHeader from "../../components/ui/PageHeader";
import Input from "../../components/Inputs/Input";
import SpinnerLoader from "../../components/Loader/SpinnerLoader";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const QUICK_PRESETS = [
  {
    label: "Frontend React Engineer",
    role: "Frontend Developer",
    experience: "2",
    topicsToFocus: "React, TypeScript, State Management, Performance",
  },
  {
    label: "Backend Node.js Engineer",
    role: "Backend Engineer",
    experience: "3",
    topicsToFocus: "Node.js, Express, MongoDB, Redis Caching, REST APIs",
  },
  {
    label: "Full-Stack MERN Developer",
    role: "Full-Stack Engineer",
    experience: "2",
    topicsToFocus: "React, Node.js, MongoDB Schema Design, Authentication",
  },
];

const DomainPractice = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    role: "",
    experience: "",
    topicsToFocus: "",
    description: "",
  });
  const [recentDomainSessions, setRecentDomainSessions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const loadRecent = async () => {
      try {
        const res = await axiosInstance.get(API_PATHS.SESSION.GET_ALL);
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setRecentDomainSessions(
          list.filter((s) => (s?.mode || "domain") === "domain").slice(0, 4)
        );
      } catch {
        // non-blocking sidebar list
      }
    };
    loadRecent();
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleApplyPreset = (preset) => {
    setFormData((prev) => ({
      ...prev,
      role: preset.role,
      experience: preset.experience,
      topicsToFocus: preset.topicsToFocus,
    }));
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    const { role, experience, topicsToFocus, description } = formData;

    if (!role.trim() || !String(experience).trim() || !topicsToFocus.trim()) {
      setError("Please fill in role, years of experience, and focus topics.");
      return;
    }

    setError("");
    setIsLoading(true);

    try {
      const aiResponse = await axiosInstance.post(API_PATHS.AI.GENERATE_QUESTIONS, {
        role: role.trim(),
        experience: String(experience).trim(),
        topicsToFocus: topicsToFocus.trim(),
        numberOfQuestions: 10,
      });

      const generatedQuestions = aiResponse.data;
      const response = await axiosInstance.post(API_PATHS.SESSION.CREATE, {
        role: role.trim(),
        experience: String(experience).trim(),
        topicsToFocus: topicsToFocus.trim(),
        description: description.trim(),
        questions: generatedQuestions,
      });

      if (response.data?.session?._id) {
        toast.success("Domain practice session ready!");
        navigate(`/interview-prep/${response.data.session._id}`);
      }
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        "Could not generate domain questions. Please try again.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AppShell pageTitle="Domain & Stack Practice">
      <ContentContainer>
        <PageHeader
          breadcrumbs={[
            { label: "Overview", to: "/dashboard" },
            { label: "Domain Practice" },
          ]}
          title="Domain & Technology-Stack Practice"
          description="Generate focused technical interview Q&A tailored to your target role, experience level, and core stack—complete with detailed explanations and personal study notes."
          actions={
            <button
              type="button"
              onClick={() => navigate("/sessions")}
              className="h-10 px-4 rounded-xl border border-[#D8D6D0] neu-raised text-xs font-semibold text-[#1C1C1C] hover:bg-[#EBEAE6] cursor-pointer"
            >
              View Saved Sessions
            </button>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Step-based configuration */}
          <form
            onSubmit={handleCreateSession}
            className="lg:col-span-8 neu-elevated border border-[#D8D6D0] rounded-2xl p-6 sm:p-8 space-y-6"
          >
            {/* Step 1 */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#111111] text-[#FDFCF9] text-xs font-bold flex items-center justify-center">
                  1
                </span>
                <h2 className="text-sm font-bold text-[#1C1C1C]">
                  Choose a Stack Context (Optional Quick Presets)
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {QUICK_PRESETS.map((preset) => {
                  const selected =
                    formData.role === preset.role &&
                    formData.topicsToFocus === preset.topicsToFocus;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleApplyPreset(preset)}
                      className={`text-left p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                        selected
                          ? "neu-inset border-[#1C1C1C] text-[#1C1C1C]"
                          : "neu-raised border-[#D8D6D0] hover:bg-[#EBEAE6] text-[#363636]"
                      }`}
                    >
                      <p className="font-bold text-[#1C1C1C] truncate">{preset.label}</p>
                      <p className="text-[11px] text-[#73716D] mt-0.5 truncate">
                        {preset.topicsToFocus}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#D8D6D0]" />

            {/* Step 2 */}
            <div className="space-y-1">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-6 h-6 rounded-full bg-[#111111] text-[#FDFCF9] text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <h2 className="text-sm font-bold text-[#1C1C1C]">
                  Configure Role, Experience &amp; Focus Topics
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  value={formData.role}
                  onChange={({ target }) => handleChange("role", target.value)}
                  label="Target Role *"
                  placeholder="e.g., Backend Engineer, React Developer"
                  type="text"
                  required
                />

                <Input
                  value={formData.experience}
                  onChange={({ target }) => handleChange("experience", target.value)}
                  label="Years of Experience *"
                  placeholder="e.g., 1, 3, 5"
                  type="number"
                  min="0"
                  required
                />
              </div>

              <Input
                value={formData.topicsToFocus}
                onChange={({ target }) => handleChange("topicsToFocus", target.value)}
                label="Topics & Technologies to Focus On *"
                placeholder="e.g., React Hooks, Node.js Event Loop, SQL Indexing"
                type="text"
                required
              />

              <Input
                value={formData.description}
                onChange={({ target }) => handleChange("description", target.value)}
                label="Preparation Goals (Optional)"
                placeholder="e.g., Preparing for system design and backend rounds"
                type="text"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            {/* Step 3 */}
            <div className="border-t border-[#D8D6D0] pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-[#73716D] space-y-0.5">
                <p className="font-semibold text-[#1C1C1C]">
                  Ready to generate 10 role-tailored interview questions
                </p>
                <p>Includes suggested answers, concept breakdowns, pinning, and personal notes.</p>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isLoading ? (
                  <>
                    <SpinnerLoader />
                    <span>Generating Questions...</span>
                  </>
                ) : (
                  <>
                    <LuSparkles className="text-sm text-[#C8BEB0]" aria-hidden="true" />
                    <span>Start Practice Session</span>
                    <LuArrowRight className="text-sm" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right column: Configuration Summary & Recent Domain Sessions */}
          <div className="lg:col-span-4 space-y-5">
            <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl neu-inset border border-[#D8D6D0] text-[#1C1C1C] flex items-center justify-center shrink-0">
                  <LuBrainCircuit className="text-lg" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#1C1C1C]">What You Get</h3>
                  <p className="text-xs text-[#73716D]">Domain &amp; Stack Study Workspace</p>
                </div>
              </div>

              <ul className="space-y-2 text-xs text-[#363636]">
                <li className="flex items-start gap-2">
                  <LuCheck className="text-[#1C1C1C] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>10 structured technical Q&amp;As tailored to your experience</span>
                </li>
                <li className="flex items-start gap-2">
                  <LuCheck className="text-[#1C1C1C] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>On-demand deep-dive concept explanations drawer</span>
                </li>
                <li className="flex items-start gap-2">
                  <LuCheck className="text-[#1C1C1C] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Pin important questions and save personal study notes</span>
                </li>
              </ul>
            </div>

            {recentDomainSessions.length > 0 && (
              <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#1C1C1C] flex items-center gap-2">
                    <LuLayers className="text-[#73716D]" aria-hidden="true" />
                    Recent Domain Sessions
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigate("/sessions")}
                    className="text-xs font-semibold text-[#1C1C1C] hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                </div>

                <div className="space-y-2">
                  {recentDomainSessions.map((s) => (
                    <button
                      key={s._id}
                      type="button"
                      onClick={() => navigate(`/interview-prep/${s._id}`)}
                      className="w-full text-left p-3 rounded-xl border border-[#D8D6D0] neu-raised hover:bg-[#EBEAE6] transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-bold text-[#1C1C1C] truncate">{s.role}</p>
                      <p className="text-[11px] text-[#73716D] mt-0.5 truncate">
                        {s.topicsToFocus}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#73716D] mt-1">
                        <LuBookOpen className="text-[11px]" aria-hidden="true" />
                        {s.questions?.length || 0} questions
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </ContentContainer>
    </AppShell>
  );
};

export default DomainPractice;
