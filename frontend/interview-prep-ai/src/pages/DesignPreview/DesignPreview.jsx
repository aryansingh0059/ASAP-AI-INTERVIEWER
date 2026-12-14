import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  LuArrowLeft,
  LuArrowRight,
  LuCheck,
  LuFileText,
  LuMic,
  LuPause,
  LuPlay,
  LuVolume2,
} from "react-icons/lu";

const PALETTE_SWATCHES = [
  { name: "Primary Canvas", hex: "#F5F4F0", role: "Workspace & Page Ground", text: "#1C1C1C" },
  { name: "Soft Surface", hex: "#EBEAE6", role: "Recessed Inputs & Secondary Panels", text: "#1C1C1C" },
  { name: "Elevated Surface", hex: "#FDFCF9", role: "Raised Tactile Cards & Sheets", text: "#1C1C1C" },
  { name: "Border Stone", hex: "#D8D6D0", role: "Hairline Structural Dividers", text: "#1C1C1C" },
  { name: "Warm Accent", hex: "#C8BEB0", role: "Sculptural Highlights & Active Markers", text: "#1C1C1C" },
  { name: "Secondary Text", hex: "#73716D", role: "Metadata & Descriptive Copy", text: "#FDFCF9" },
  { name: "Charcoal", hex: "#363636", role: "Secondary Controls & Charts", text: "#FDFCF9" },
  { name: "Primary Ink & CTA", hex: "#1C1C1C", role: "Headings & Body Contrast", text: "#FDFCF9" },
  { name: "Obsidian Action", hex: "#111111", role: "Solid Primary Buttons", text: "#FDFCF9" },
];

const ORB_STATES = [
  { key: "idle", label: "Idle", desc: "Calm resting presence awaiting prompt or click." },
  { key: "speaking", label: "Speaking", desc: "Synchronized concentric ripples active during AI speech playback." },
  { key: "listening", label: "Listening", desc: "Inset acoustic ring active while microphone speech recognition captures audio." },
  { key: "thinking", label: "Thinking", desc: "Measured sculptural cadence during turn evaluation & follow-up routing." },
  { key: "evaluating", label: "Evaluating", desc: "Weighted rubric aggregation running in background assessment queue." },
];

const neuRaised = {
  backgroundColor: "#F5F4F0",
  boxShadow:
    "6px 6px 14px rgba(0, 0, 0, 0.08), -6px -6px 14px rgba(255, 255, 255, 0.88)",
};

const neuElevated = {
  backgroundColor: "#FDFCF9",
  boxShadow:
    "8px 8px 18px rgba(0, 0, 0, 0.07), -6px -6px 16px rgba(255, 255, 255, 0.9)",
};

const neuInset = {
  backgroundColor: "#EBEAE6",
  boxShadow:
    "inset 4px 4px 8px rgba(0, 0, 0, 0.08), inset -4px -4px 8px rgba(255, 255, 255, 0.82)",
};

const DesignPreview = () => {
  const [orbState, setOrbState] = useState("idle");
  const [selectedDifficulty, setSelectedDifficulty] = useState("Intermediate");
  const [roleInput, setRoleInput] = useState("Staff Backend Engineer");
  const [sampleMode, setSampleMode] = useState("mock");

  return (
    <div
      className="min-h-screen text-[#1C1C1C]"
      style={{
        backgroundColor: "#F5F4F0",
        fontFamily: '"DM Sans", "Inter", system-ui, sans-serif',
      }}
    >
      {/* Minimal Header */}
      <header className="border-b border-[#D8D6D0] bg-[#F5F4F0]/95 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#73716D] hover:text-[#1C1C1C] transition-colors"
            >
              <LuArrowLeft aria-hidden="true" />
              <span>Return to App</span>
            </Link>
            <span className="text-[#D8D6D0]">|</span>
            <span
              className="text-sm font-bold tracking-tight text-[#1C1C1C]"
              style={{ fontFamily: '"Space Grotesk", "Manrope", sans-serif' }}
            >
              ASAP AI · Design Direction Preview
            </span>
          </div>

          <span className="text-[11px] font-medium px-3 py-1 rounded-full border border-[#D8D6D0] text-[#73716D] bg-[#FDFCF9]">
            Warm Monochromatic Soft UI
          </span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-12 space-y-16">
        {/* 1. Editorial Landing Hero & Preserved Video Composition */}
        <section className="space-y-8">
          <div className="max-w-3xl space-y-4">
            <p className="text-xs font-semibold tracking-widest uppercase text-[#73716D]">
              Editorial Hero Composition
            </p>
            <h1
              className="text-4xl sm:text-5xl font-bold tracking-tight text-[#1C1C1C] leading-[1.08]"
              style={{ fontFamily: '"Space Grotesk", "Manrope", sans-serif' }}
            >
              Prepare with precision.{" "}
              <span className="text-[#73716D] font-medium">
                Interview with calm clarity.
              </span>
            </h1>
            <p className="text-base text-[#73716D] leading-relaxed max-w-2xl">
              Domain Q&amp;A, resume-grounded preparation, and timed conversational interviews scored transparently against versioned rubrics—crafted in a calm, distraction-free studio.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                className="inline-flex items-center gap-2.5 h-12 px-7 rounded-2xl bg-[#111111] text-[#FDFCF9] text-sm font-semibold hover:bg-[#363636] transition-colors cursor-pointer"
                style={{
                  boxShadow:
                    "6px 6px 14px rgba(0,0,0,0.14), -4px -4px 10px rgba(255,255,255,0.6)",
                }}
              >
                <span>Start Mock Interview</span>
                <LuArrowRight aria-hidden="true" />
              </button>

              <button
                type="button"
                className="inline-flex items-center gap-2 h-12 px-6 rounded-2xl text-sm font-semibold text-[#1C1C1C] border border-[#D8D6D0] cursor-pointer transition-all hover:bg-[#EBEAE6]"
                style={neuRaised}
              >
                <span>Explore Practice Modes</span>
              </button>
            </div>
          </div>

          {/* Product Demonstration Video Frame (Natural Aspect Ratio Preserved, Matte Frame) */}
          <div
            className="rounded-3xl p-3 sm:p-4 border border-[#D8D6D0]"
            style={neuElevated}
          >
            <div className="rounded-2xl overflow-hidden bg-[#1C1C1C] border border-[#D8D6D0]">
              <video
                src="/Ai.mp4"
                controls
                muted
                playsInline
                preload="metadata"
                className="w-full h-auto block"
                aria-label="ASAP AI Interviewer product demonstration video preview"
              />
            </div>
            <div className="px-2 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#73716D]">
              <span>Product Walkthrough Frame · Natural aspect ratio preserved, zero decorative clutter</span>
              <span className="font-medium text-[#363636]">Ready for updated demo video asset</span>
            </div>
          </div>
        </section>

        {/* 2. Neutral Color System */}
        <section className="space-y-5">
          <div>
            <h2
              className="text-2xl font-bold text-[#1C1C1C] tracking-tight"
              style={{ fontFamily: '"Space Grotesk", "Manrope", sans-serif' }}
            >
              1. Warm Neutral Color System
            </h2>
            <p className="text-sm text-[#73716D] mt-1">
              Zero generic AI purples, indigos, or glowing gradients. Material depth replaces decorative color.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {PALETTE_SWATCHES.map((swatch) => (
              <div
                key={swatch.name}
                className="rounded-2xl p-3 border border-[#D8D6D0] space-y-2.5"
                style={neuElevated}
              >
                <div
                  className="h-14 rounded-xl border border-[#D8D6D0] flex items-end p-2.5"
                  style={{ backgroundColor: swatch.hex }}
                >
                  <span
                    className="text-[11px] font-mono font-semibold"
                    style={{ color: swatch.text }}
                  >
                    {swatch.hex}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-bold text-[#1C1C1C]">{swatch.name}</p>
                  <p className="text-[11px] text-[#73716D] leading-snug mt-0.5">
                    {swatch.role}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Sculptural AI Interviewer Orb (Real State Machine Preview) */}
        <section className="space-y-5">
          <div>
            <h2
              className="text-2xl font-bold text-[#1C1C1C] tracking-tight"
              style={{ fontFamily: '"Space Grotesk", "Manrope", sans-serif' }}
            >
              2. Sculptural AI Interviewer Identity
            </h2>
            <p className="text-sm text-[#73716D] mt-1">
              Click a live session state below to preview tactile monochromatic transitions without neon glows.
            </p>
          </div>

          <div
            className="rounded-3xl p-6 sm:p-8 border border-[#D8D6D0] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            style={neuElevated}
          >
            {/* Soft Sculptural Concentric Orb */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center py-6">
              <div
                className="relative w-48 h-48 rounded-full flex items-center justify-center transition-all duration-500"
                style={
                  orbState === "listening"
                    ? neuInset
                    : {
                        background:
                          "radial-gradient(circle at 32% 30%, #FDFCF9 0%, #EBEAE6 58%, #D8D6D0 100%)",
                        boxShadow:
                          "12px 12px 26px rgba(0, 0, 0, 0.11), -10px -10px 24px rgba(255, 255, 255, 0.92)",
                      }
                }
              >
                {/* Acoustic concentric ring */}
                <div
                  className={`w-36 h-36 rounded-full border transition-all duration-500 flex items-center justify-center ${
                    orbState === "speaking"
                      ? "border-[#1C1C1C]/40 scale-105"
                      : orbState === "listening"
                      ? "border-[#363636] scale-95"
                      : orbState === "thinking" || orbState === "evaluating"
                      ? "border-[#73716D] scale-100"
                      : "border-[#D8D6D0]"
                  }`}
                  style={
                    orbState === "speaking"
                      ? {
                          boxShadow:
                            "0 0 0 8px rgba(28, 28, 28, 0.04), inset 3px 3px 8px rgba(0,0,0,0.06)",
                        }
                      : undefined
                  }
                >
                  <div
                    className="w-24 h-24 rounded-full flex flex-col items-center justify-center border border-[#D8D6D0]"
                    style={
                      orbState === "speaking" || orbState === "evaluating"
                        ? { backgroundColor: "#1C1C1C", color: "#FDFCF9" }
                        : neuRaised
                    }
                  >
                    {orbState === "speaking" ? (
                      <LuVolume2 className="text-2xl" aria-hidden="true" />
                    ) : orbState === "listening" ? (
                      <LuMic className="text-2xl text-[#1C1C1C]" aria-hidden="true" />
                    ) : orbState === "thinking" || orbState === "evaluating" ? (
                      <LuPause className="text-xl" aria-hidden="true" />
                    ) : (
                      <LuPlay className="text-xl text-[#363636]" aria-hidden="true" />
                    )}
                    <span className="text-[10px] font-semibold uppercase tracking-widest mt-1">
                      {orbState}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#73716D] text-center mt-4 max-w-xs">
                {ORB_STATES.find((s) => s.key === orbState)?.desc}
              </p>
            </div>

            {/* Interactive Controls & State Selector */}
            <div className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap gap-2">
                {ORB_STATES.map((st) => {
                  const active = orbState === st.key;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOrbState(st.key)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border"
                      style={
                        active
                          ? {
                              ...neuInset,
                              borderColor: "#363636",
                              color: "#1C1C1C",
                            }
                          : {
                              ...neuRaised,
                              borderColor: "#D8D6D0",
                              color: "#73716D",
                            }
                      }
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl p-5 border border-[#D8D6D0] bg-[#F5F4F0] space-y-3">
                <div className="flex items-center justify-between text-xs text-[#73716D]">
                  <span className="font-semibold text-[#1C1C1C]">
                    Question 02 · Distributed Caching
                  </span>
                  <span className="font-mono font-semibold text-[#1C1C1C]">14:22 left</span>
                </div>
                <p className="text-base font-semibold text-[#1C1C1C] leading-relaxed">
                  How would you prevent a cache stampede when thousands of concurrent requests hit an expired key?
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Tactile Neumorphic Inputs, Pills & Mode Cards */}
        <section className="space-y-5">
          <div>
            <h2
              className="text-2xl font-bold text-[#1C1C1C] tracking-tight"
              style={{ fontFamily: '"Space Grotesk", "Manrope", sans-serif' }}
            >
              3. Tactile Soft UI Controls &amp; Surfaces
            </h2>
            <p className="text-sm text-[#73716D] mt-1">
              Softly recessed text fields paired with clear hairline boundaries and crisp pressed states.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recessed Inputs & Segmented Controls */}
            <div
              className="rounded-3xl p-6 border border-[#D8D6D0] space-y-5"
              style={neuElevated}
            >
              <h3 className="text-sm font-bold text-[#1C1C1C]">
                Recessed Input &amp; Tactile Segmented Toggle
              </h3>

              <div className="space-y-1.5">
                <label
                  htmlFor="preview-role-input"
                  className="block text-xs font-semibold text-[#363636]"
                >
                  Target Role
                </label>
                <input
                  id="preview-role-input"
                  type="text"
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl text-sm text-[#1C1C1C] border border-[#D8D6D0] focus:outline-2 focus:outline-[#1C1C1C]"
                  style={neuInset}
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#363636]">
                  Difficulty Calibration (Inset Selected State)
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {["Beginner", "Intermediate", "Advanced"].map((lvl) => {
                    const selected = selectedDifficulty === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedDifficulty(lvl)}
                        className="h-10 rounded-xl text-xs font-semibold border cursor-pointer transition-all"
                        style={
                          selected
                            ? { ...neuInset, borderColor: "#1C1C1C", color: "#1C1C1C" }
                            : { ...neuRaised, borderColor: "#D8D6D0", color: "#73716D" }
                        }
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Quiet Preparation Mode Card Preview */}
            <div
              className="rounded-3xl p-6 border border-[#D8D6D0] flex flex-col justify-between gap-5"
              style={neuElevated}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl p-1 border border-[#D8D6D0]" style={neuInset}>
                    {[
                      { id: "domain", label: "Domain" },
                      { id: "resume", label: "Resume" },
                      { id: "mock", label: "Mock Room" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSampleMode(tab.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all"
                        style={
                          sampleMode === tab.id
                            ? { backgroundColor: "#111111", color: "#FDFCF9" }
                            : { color: "#73716D" }
                        }
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#EBEAE6] text-[#363636] border border-[#D8D6D0]">
                    Monochrome Card
                  </span>
                </div>

                <h3 className="text-base font-bold text-[#1C1C1C]">
                  {sampleMode === "mock"
                    ? "Interactive AI Mock Interview"
                    : sampleMode === "resume"
                    ? "Resume-Based Practice"
                    : "Domain & Stack Practice"}
                </h3>
                <p className="text-xs text-[#73716D] leading-relaxed">
                  {sampleMode === "mock"
                    ? "Timed voice and text questioning with adaptive follow-ups and transparent rubric scoring."
                    : sampleMode === "resume"
                    ? "Generate questions grounded directly in your projects, technical skills, and target job description."
                    : "Build role-focused question sets with suggested answers, explanations, and study notes."}
                </p>

                <ul className="space-y-1.5 text-xs text-[#363636]">
                  <li className="flex items-center gap-2">
                    <LuCheck className="text-[#1C1C1C] shrink-0" aria-hidden="true" />
                    <span>High-contrast charcoal ink on warm #FDFCF9 stone surface</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <LuFileText className="text-[#1C1C1C] shrink-0" aria-hidden="true" />
                    <span>Zero multi-color badges or generic gradient clutter</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                className="w-full h-11 rounded-xl bg-[#111111] text-[#FDFCF9] text-xs font-semibold hover:bg-[#363636] transition-colors cursor-pointer"
              >
                Continue to {sampleMode === "mock" ? "Interview Setup" : "Configuration"}
              </button>
            </div>
          </div>
        </section>

        {/* 5. Monochromatic Data Visualization Preview */}
        <section className="space-y-5 pb-10">
          <div>
            <h2
              className="text-2xl font-bold text-[#1C1C1C] tracking-tight"
              style={{ fontFamily: '"Space Grotesk", "Manrope", sans-serif' }}
            >
              4. Monochromatic Analytics &amp; Assessment Report
            </h2>
            <p className="text-sm text-[#73716D] mt-1">
              Line style variations, clear markers, and grayscale bars communicate meaning without rainbow palettes.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div
              className="lg:col-span-7 rounded-3xl p-6 border border-[#D8D6D0] space-y-4"
              style={neuElevated}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#1C1C1C]">
                    Score Progression (Technical Rubric v1)
                  </h3>
                  <p className="text-xs text-[#73716D]">
                    Solid charcoal line = Overall · Dashed stone line = Answered Avg
                  </p>
                </div>
                <span className="text-lg font-bold text-[#1C1C1C] px-3 py-1 rounded-xl border border-[#D8D6D0] bg-[#EBEAE6]">
                  84 / 100
                </span>
              </div>

              <svg viewBox="0 0 560 175" className="w-full h-auto" role="img" aria-label="Monochromatic score trend preview">
                {[25, 50, 75, 100].map((tick) => {
                  const y = 140 - (tick / 100) * 115;
                  return (
                    <g key={tick}>
                      <line x1="36" y1={y} x2="540" y2={y} stroke="#D8D6D0" strokeDasharray="3 3" />
                      <text x="28" y={y + 4} textAnchor="end" fontSize="10" fill="#73716D">
                        {tick}
                      </text>
                    </g>
                  );
                })}
                {/* Secondary dashed dataset */}
                <path
                  d="M 60 88 L 175 72 L 290 66 L 405 52 L 515 41"
                  fill="none"
                  stroke="#73716D"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
                {/* Primary solid charcoal dataset */}
                <path
                  d="M 60 95 L 175 80 L 290 70 L 405 56 L 515 44"
                  fill="none"
                  stroke="#1C1C1C"
                  strokeWidth="2.5"
                />
                {[
                  [60, 95],
                  [175, 80],
                  [290, 70],
                  [405, 56],
                  [515, 44],
                ].map(([cx, cy], idx) => (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r="4.5"
                    fill="#1C1C1C"
                    stroke="#FDFCF9"
                    strokeWidth="2"
                  />
                ))}
              </svg>
            </div>

            <div
              className="lg:col-span-5 rounded-3xl p-6 border border-[#D8D6D0] space-y-4"
              style={neuElevated}
            >
              <h3 className="text-sm font-bold text-[#1C1C1C]">
                Weighted Criterion Breakdown
              </h3>
              <div className="space-y-3.5">
                {[
                  { label: "Technical Accuracy (35%)", score: 86, fill: "#1C1C1C" },
                  { label: "Conceptual Understanding (25%)", score: 82, fill: "#363636" },
                  { label: "Answer Relevance (15%)", score: 88, fill: "#525252" },
                  { label: "Problem-Solving (15%)", score: 78, fill: "#73716D" },
                  { label: "Communication (10%)", score: 85, fill: "#8C8982" },
                ].map((c) => (
                  <div key={c.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#363636]">{c.label}</span>
                      <span className="font-bold text-[#1C1C1C]">{c.score}/100</span>
                    </div>
                    <div
                      className="w-full h-2.5 rounded-full overflow-hidden border border-[#D8D6D0]"
                      style={neuInset}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${c.score}%`, backgroundColor: c.fill }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default DesignPreview;
