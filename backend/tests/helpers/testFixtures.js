const fs = require("fs");
const path = require("path");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const { ChatGroq } = require("@langchain/groq");

const startIsolatedMongo = async () => {
  const cacheDir = path.resolve(__dirname, "../../node_modules/.cache/mongodb-memory-server");
  let systemBinary;
  if (fs.existsSync(cacheDir)) {
    const pattern =
      process.platform === "win32"
        ? /^mongod.*\.exe$/i
        : /^mongod-.*-(linux|debian|ubuntu|alpine)[^.]*$/i;
    const bin = fs.readdirSync(cacheDir).find((f) => pattern.test(f));
    if (bin) systemBinary = path.join(cacheDir, bin);
  }
  return MongoMemoryServer.create(systemBinary ? { binary: { systemBinary } } : undefined);
};

const buildSyntheticPdfBuffer = (
  text = "Aryan Candidate Senior Backend Engineer 4 years experience Node.js Express React MongoDB Redis BullMQ Docker. Project Distributed Queue Engine reduced latency by 45 percent."
) => {
  const safeText = String(text).replace(/[()\\]/g, " ");
  const stream = `BT /F1 12 Tf 50 750 Td (${safeText}) Tj ET`;
  const objs = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj + "\n";
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
};

const VALID_1X1_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

/**
 * Generates schema-valid JSON matching the exact prompt type invoked through
 * LangChain ChatGoogleGenerativeAI / ChatGroq so full AI pipelines execute
 * deterministically offline.
 */
const buildDeterministicAiJson = (messages) => {
  const combined = (Array.isArray(messages) ? messages : [])
    .map((m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content || "")))
    .join("\n");

  // 1. Assessment report evaluation (reportProcessingService)
  if (/turnAssessments/i.test(combined) && /suggestedImprovedAnswer/i.test(combined)) {
    const idMatches = [...combined.matchAll(/"questionId"\s*:\s*"([^"]+)"/g)].map((m) => m[1]);
    const qIds = idMatches.length > 0 ? idMatches : ["q1"];
    return JSON.stringify({
      executiveSummary: "Candidate demonstrated solid backend fundamentals and clear reasoning.",
      technicalStrengths: ["Strong understanding of caching and indexing strategies."],
      areasForImprovement: ["Elaborate further on failure recovery edge cases."],
      missingConcepts: ["Cache stampede singleflight mitigation"],
      learningRecommendations: [
        {
          topic: "Redis Concurrency Control",
          reason: "Briefly mentioned TTLs without detailing lock coalescing.",
          priority: "medium",
          suggestedPractice: "Implement cache-aside with in-flight request deduplication.",
        },
      ],
      turnAssessments: qIds.map((questionId) => ({
        questionId,
        criterionScores: {
          technicalAccuracy: 84,
          conceptualUnderstanding: 80,
          answerRelevance: 86,
          problemSolvingAbility: 78,
          communicationClarity: 85,
        },
        insufficientEvidence: false,
        feedback: "Clear answer covering core architecture principles cleanly.",
        strengths: ["Mentioned TTL and cache invalidation"],
        missingConcepts: ["Read-replica lag edge cases"],
        suggestedImprovedAnswer:
          "Combine Redis cache-aside with jittered TTLs, singleflight request coalescing, and write-through invalidation.",
      })),
    });
  }

  // 2. Mode 3 turn evaluation
  if (/evidenceBasedFeedback/i.test(combined) && /suggestedFollowUpAction/i.test(combined)) {
    return JSON.stringify({
      technicalAccuracy: 82,
      conceptualUnderstanding: 80,
      relevance: 85,
      completeness: 76,
      problemSolving: 79,
      communicationClarity: 84,
      evidenceBasedFeedback: "Good explanation grounded in Redis caching mechanics.",
      strengths: ["Structured explanation of caching strategy"],
      gaps: ["Could expand on eviction policies"],
      suggestedFollowUpAction: "follow_up",
    });
  }

  // 3. Mode 3 initial / follow-up / next-topic question generation
  if (/interactive senior technical interviewer/i.test(combined) && /Single concise, clear interview question/i.test(combined)) {
    const isFollowUp = /Adaptive Follow-Up Context/i.test(combined);
    return JSON.stringify({
      question: isFollowUp
        ? "How would you prevent a cache stampede if a hot key expires concurrently?"
        : "How would you design a Redis cache-aside layer for a high-throughput API?",
      topic: "Redis Caching",
      category: "Technical",
      resumeSection: "General Role",
      evidence: "",
      isResumeGrounded: false,
    });
  }

  // 4. Mode 3 final summary
  if (/hiring committee reviewer/i.test(combined) && /overallScore/i.test(combined)) {
    return JSON.stringify({
      overallScore: 81,
      strengths: ["Clear systems thinking"],
      improvements: ["Include concrete failure-mode metrics"],
      summary: "Solid performance across system caching and backend architecture topics.",
    });
  }

  // 5. Mode 2 Resume Structured Analysis
  if (/extracting a strictly evidence-grounded candidate profile/i.test(combined)) {
    return JSON.stringify({
      candidateSummary: "Backend Software Engineer experienced in Node.js, React, MongoDB, and Redis.",
      experienceLevel: "Mid-Level",
      estimatedExperienceYears: 4,
      technicalSkills: ["REST APIs", "Distributed Queues"],
      programmingLanguages: ["JavaScript", "TypeScript"],
      frameworksAndLibraries: ["Node.js", "Express", "React"],
      databases: ["MongoDB", "Redis"],
      projects: [
        {
          name: "Distributed Queue Engine",
          description: "Built worker pipeline with BullMQ and Redis.",
          technologies: ["Node.js", "BullMQ", "Redis"],
          highlights: ["Reduced latency by 45 percent"],
          evidence: "Project Distributed Queue Engine reduced latency by 45 percent.",
        },
      ],
      workExperience: [
        {
          role: "Backend Software Engineer",
          company: "Tech Studio",
          duration: "4 years",
          highlights: ["Engineered resilient API services"],
          technologies: ["Node.js", "Express", "MongoDB"],
          evidence: "4 years experience Node.js Express React MongoDB Redis BullMQ Docker.",
        },
      ],
      internships: [],
      education: [{ degree: "B.Tech Computer Science", institution: "University", period: "", evidence: "" }],
      certifications: [],
      achievements: [{ title: "Reduced latency by 45 percent", evidence: "reduced latency by 45 percent" }],
      evidence: [
        {
          claim: "4 years backend experience",
          sourceQuote: "4 years experience Node.js Express React MongoDB Redis BullMQ Docker.",
          section: "workExperience",
        },
      ],
    });
  }

  // 6. Mode 2 Personalized Resume Questions
  if (/personalized interview questions/i.test(combined) && /isResumeGrounded/i.test(combined)) {
    return JSON.stringify([
      {
        question: "In your Distributed Queue Engine project, how did BullMQ handle retries cleanly?",
        category: "Project-Based",
        difficulty: "Intermediate",
        resumeSection: "Projects",
        evidence: "Project Distributed Queue Engine reduced latency by 45 percent.",
        isResumeGrounded: true,
        answer: "BullMQ uses exponential backoff and idempotent job IDs on a noeviction Redis instance.",
        explanation: "Separating queue Redis from cache Redis avoids premature job eviction.",
        followUpQuestions: ["What happens if Redis disconnects mid-job?"],
      },
      {
        question: "How do you structure MongoDB indexes for multi-user query isolation?",
        category: "Technical",
        difficulty: "Intermediate",
        resumeSection: "Experience",
        evidence: "Node.js Express React MongoDB Redis BullMQ Docker",
        isResumeGrounded: true,
        answer: "Compound indexes leading with userId ensure isolated queries avoid full collection scans.",
        explanation: "Index cardinality and ownership filtering protect latency and data isolation.",
        followUpQuestions: ["How do you monitor slow queries?"],
      },
    ]);
  }

  // 7. Mode 1 Concept Explanation
  if (/generate explanations for a given interview question/i.test(combined)) {
    return JSON.stringify({
      title: "Redis Cache-Aside Pattern",
      explanation: "The application checks Redis first, populates from MongoDB on misses, and avoids stale state with TTLs.",
    });
  }

  // 8. Default: Mode 1 Question Array
  return JSON.stringify([
    {
      question: "How does Node.js handle non-blocking asynchronous I/O on the event loop?",
      answer: "Libuv delegates I/O operations and schedules resolved callbacks cleanly through event-loop phases.",
    },
    {
      question: "Why should BullMQ queues use Redis maxmemory-policy set to noeviction?",
      answer: "Evicting queue keys causes silent job loss and broken retry/state guarantees.",
    },
  ]);
};

const installDeterministicAiMocks = () => {
  const origGeminiInvoke = ChatGoogleGenerativeAI.prototype.invoke;
  const origGroqInvoke = ChatGroq.prototype.invoke;

  ChatGoogleGenerativeAI.prototype.invoke = async function mockInvoke(messages) {
    return { content: buildDeterministicAiJson(messages) };
  };
  ChatGroq.prototype.invoke = async function mockGroqInvoke(messages) {
    return { content: buildDeterministicAiJson(messages) };
  };

  return () => {
    ChatGoogleGenerativeAI.prototype.invoke = origGeminiInvoke;
    ChatGroq.prototype.invoke = origGroqInvoke;
  };
};

const installDeterministicCloudinaryMock = ({ failWithError = null } = {}) => {
  const { cloudinary } = require("../../config/cloudinary");
  const origUpload = cloudinary.uploader.upload;
  const origDestroy = cloudinary.uploader.destroy;

  cloudinary.uploader.upload = async (_source, options = {}) => {
    if (failWithError) throw failWithError;
    return {
      public_id: `${options.folder || "mock"}/mock-${Date.now()}`,
      secure_url: `https://res.cloudinary.com/mock-cloud/image/upload/v1/${options.folder || "mock"}/avatar.png`,
    };
  };
  cloudinary.uploader.destroy = async () => ({ result: "ok" });

  return () => {
    cloudinary.uploader.upload = origUpload;
    cloudinary.uploader.destroy = origDestroy;
  };
};

module.exports = {
  startIsolatedMongo,
  buildSyntheticPdfBuffer,
  VALID_1X1_PNG_BUFFER,
  buildDeterministicAiJson,
  installDeterministicAiMocks,
  installDeterministicCloudinaryMock,
};
