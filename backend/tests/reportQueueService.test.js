const test = require("node:test");
const assert = require("node:assert/strict");

const { createReportProcessingService } = require("../services/assessment/reportProcessingService");
const { createMockInterviewService } = require("../services/interview/mockInterviewService");
const { createInMemoryCheckpointer } = require("../services/interview/interviewCheckpointer");
const AssessmentReport = require("../models/AssessmentReport");

const USER_A = "65f1a2b3c4d5e6f7a8b9c001";
const USER_B = "65f1a2b3c4d5e6f7a8b9c002";

const makeModelStore = (initial = []) => {
  const rows = initial.map((x) => ({ ...x }));
  let seq = 1;

  const matchesFilter = (row, filter = {}) =>
    Object.entries(filter).every(([k, v]) => {
      if (v === undefined) return true;
      return String(row[k]) === String(v);
    });

  const wrap = (raw) => ({
    ...raw,
    toObject() {
      const { toObject: _t, save: _s, ...rest } = this;
      return JSON.parse(JSON.stringify(rest));
    },
    async save() {
      const idx = rows.findIndex((r) => String(r._id) === String(this._id));
      const copy = this.toObject();
      if (idx === -1) rows.push(copy);
      else rows[idx] = copy;
      return this;
    },
  });

  function Model(data = {}) {
    return wrap({
      _id: `65f1a2b3c4d5e6f7a8b9a${String(seq++).padStart(3, "0")}`,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    });
  }

  Model._rows = rows;
  Model.findById = async (id) => {
    const found = rows.find((r) => String(r._id) === String(id));
    return found ? wrap(found) : null;
  };
  Model.findOneAndUpdate = async (filter, update) => {
    const found = rows.find((r) => String(r._id) === String(filter._id));
    if (!found) return null;
    if (update?.$set) Object.assign(found, update.$set);
    return wrap(found);
  };
  Model.updateOne = async (filter, update) => {
    const found = rows.find((r) => String(r._id) === String(filter._id));
    if (found && update?.$set) Object.assign(found, update.$set);
    return { modifiedCount: found ? 1 : 0 };
  };
  Model.findOne = async (filter) => {
    const found = rows.find((r) => matchesFilter(r, filter));
    return found ? wrap(found) : null;
  };
  Model.countDocuments = async (filter) => rows.filter((r) => matchesFilter(r, filter)).length;
  Model.find = (filter = {}) => {
    const filtered = () => rows.filter((r) => matchesFilter(r, filter));
    const chain = {
      _data: null,
      sort() { return chain; },
      select() { return chain; },
      populate() { return chain; },
      lean() { return chain; },
      then(resolve, reject) {
        return Promise.resolve(filtered().map((r) => wrap(r))).then(resolve, reject);
      },
    };
    return chain;
  };

  return Model;
};

const sampleAI = () => ({
  generateStructuredOutput: async () => ({
    data: {
      turnAssessments: [
        {
          questionId: "q-1",
          criterionScores: {
            technicalAccuracy: 80,
            conceptualUnderstanding: 80,
            answerRelevance: 80,
            problemSolvingAbility: 80,
            communicationClarity: 80,
          },
          insufficientEvidence: false,
          feedback: "Clear answer.",
          strengths: ["Structured framing"],
          missingConcepts: [],
          suggestedImprovedAnswer: "Add complexity bounds.",
        },
      ],
      technicalStrengths: ["Good fundamentals"],
      areasForImprovement: ["Deepen edge cases"],
      missingConcepts: [],
      learningRecommendations: [
        {
          topic: "Distributed Locking",
          reason: "Briefly referenced.",
          priority: "low",
          suggestedPractice: "Review Redlock caveats.",
        },
      ],
      executiveSummary: "Solid technical session.",
    },
  }),
});

test("createAndEnqueueReport enforces ownership, deduplicates, and sends minimal BullMQ job payload", async () => {
  const ReportModel = makeModelStore();
  const InterviewModel = makeModelStore([
    {
      _id: "65f1a2b3c4d5e6f7a8b9d001",
      user: USER_A,
      targetRole: "Backend Engineer",
      difficulty: "Intermediate",
      interviewType: "Technical",
      status: "completed",
      startedAt: new Date("2026-12-14T10:00:00.000Z"),
      completedAt: new Date("2026-12-14T10:15:00.000Z"),
      turns: [
        {
          questionId: "q-1",
          index: 1,
          topic: "Node.js",
          questionText: "Explain the Node event loop.",
          answerText: "Timers, pending callbacks, poll, check, close phases.",
          skipped: false,
        },
      ],
    },
    {
      _id: "65f1a2b3c4d5e6f7a8b9d002",
      user: USER_A,
      targetRole: "Backend Engineer",
      interviewType: "Technical",
      status: "in_progress",
      turns: [],
    },
  ]);

  const enqueuedJobs = [];
  const service = createReportProcessingService({
    AssessmentReportModel: ReportModel,
    MockInterviewModel: InterviewModel,
    SessionModel: makeModelStore(),
    ResumeModel: makeModelStore(),
    aiService: sampleAI(),
    isQueueReadyFn: () => true,
    enqueueJobFn: async ({ jobId, ...payload }) => {
      enqueuedJobs.push({ payload, jobId });
      return { id: jobId };
    },
    getQueueJobFn: async () => ({ id: "report-65f1a2b3c4d5e6f7a8b9d001", getState: async () => "waiting" }),
    env: { QUEUE_REPORTS_ENABLED: "true" },
  });

  // Cross-user forbidden
  await assert.rejects(
    () =>
      service.createAndEnqueueReport({
        interviewId: "65f1a2b3c4d5e6f7a8b9d001",
        userId: USER_B,
      }),
    (err) => err.code === "FORBIDDEN" && err.statusCode === 403
  );

  // Active interview rejected
  await assert.rejects(
    () =>
      service.createAndEnqueueReport({
        interviewId: "65f1a2b3c4d5e6f7a8b9d002",
        userId: USER_A,
      }),
    (err) => err.code === "INTERVIEW_STILL_ACTIVE" && err.statusCode === 409
  );

  // First enqueue succeeds with minimal ID-only payload
  const first = await service.createAndEnqueueReport({
    interviewId: "65f1a2b3c4d5e6f7a8b9d001",
    userId: USER_A,
  });
  assert.equal(first.status, "queued");
  assert.equal(enqueuedJobs.length, 1);
  assert.deepEqual(Object.keys(enqueuedJobs[0].payload).sort(), [
    "interviewId",
    "reportId",
    "userId",
  ]);

  // Duplicate submission returns existing queued record without new BullMQ job
  const second = await service.createAndEnqueueReport({
    interviewId: "65f1a2b3c4d5e6f7a8b9d001",
    userId: USER_A,
  });
  assert.equal(second.deduplicated, true);
  assert.equal(enqueuedJobs.length, 1);
});

test("executeReportJob updates progress, completes report, and marks exhausted errors safely", async () => {
  const ReportModel = makeModelStore();
  const InterviewModel = makeModelStore([
    {
      _id: "65f1a2b3c4d5e6f7a8b9d005",
      user: USER_A,
      targetRole: "Backend Engineer",
      difficulty: "Intermediate",
      interviewType: "Technical",
      status: "completed",
      startedAt: new Date("2026-12-14T10:00:00.000Z"),
      completedAt: new Date("2026-12-14T10:08:00.000Z"),
      turns: [
        {
          questionId: "q-1",
          index: 1,
          topic: "Caching",
          questionText: "What is cache invalidation?",
          answerText: "Removing stale cache keys after source writes.",
          skipped: false,
        },
      ],
    },
  ]);

  const service = createReportProcessingService({
    AssessmentReportModel: ReportModel,
    MockInterviewModel: InterviewModel,
    SessionModel: makeModelStore(),
    ResumeModel: makeModelStore(),
    boundedWorkerAIServiceFactory: sampleAI,
    isQueueReadyFn: () => true,
    enqueueJobFn: async (_p, jobId) => ({ id: jobId }),
    getQueueJobFn: async () => null,
    env: { QUEUE_REPORTS_ENABLED: "true" },
  });

  const queued = await service.createAndEnqueueReport({
    interviewId: "65f1a2b3c4d5e6f7a8b9d005",
    userId: USER_A,
  });

  const progressEvents = [];
  const execResult = await service.executeReportJob({
    reportId: queued.reportId,
    interviewId: "65f1a2b3c4d5e6f7a8b9d005",
    userId: USER_A,
    attemptsMade: 1,
    useWorkerBudget: true,
    reportProgress: async (p) => progressEvents.push(p),
  });

  assert.equal(execResult.status, "completed");
  assert.equal(execResult.report.report.overallScore, 80);
  assert.equal(execResult.report.report.educationalDisclaimer, AssessmentReport.EDUCATIONAL_PRACTICE_DISCLAIMER);
  assert.ok(progressEvents.some((e) => e.stage === "scoring_turns" && e.progress === 50));
  assert.ok(progressEvents.some((e) => e.stage === "completed" && e.progress === 100));

  // Verify exhausted failure marking on a queued report
  const failingDoc = await new ReportModel({
    user: USER_A,
    interview: "65f1a2b3c4d5e6f7a8b9d099",
    targetRole: "Backend",
    rubricId: "technical",
    rubricVersion: "tech-v1",
    status: "processing",
  }).save();

  const failedDTO = await service.markReportJobExhausted({
    reportId: failingDoc._id,
    code: "RATE_LIMIT",
    message: "Provider quota exhausted.",
  });
  assert.equal(failedDTO.status, "failed");
  assert.equal(failedDTO.processingError.code, "RATE_LIMIT");
});

test("getDashboardAnalytics segments prep modes and groups score trends strictly by rubricVersion", async () => {
  const SessionModel = makeModelStore([
    { _id: "s1", user: USER_A, mode: "domain", questions: [{ isPinned: true }, { isPinned: false }] },
    { _id: "s2", user: USER_A, mode: "resume", questions: [{ isPinned: false }] },
  ]);
  const ResumeModel = makeModelStore([
    { _id: "res1", user: USER_A, processingStatus: "completed" },
  ]);
  const InterviewModel = makeModelStore([
    {
      _id: "i1",
      user: USER_A,
      targetRole: "Backend Engineer",
      interviewType: "Technical",
      difficulty: "Intermediate",
      durationMinutes: 20,
      status: "completed",
      startedAt: new Date("2026-12-10T10:00:00Z"),
      completedAt: new Date("2026-12-10T10:15:00Z"),
    },
    {
      _id: "i2",
      user: USER_A,
      targetRole: "Backend Engineer",
      interviewType: "Technical",
      difficulty: "Intermediate",
      durationMinutes: 20,
      status: "completed",
      startedAt: new Date("2026-12-11T10:00:00Z"),
      completedAt: new Date("2026-12-11T10:15:00Z"),
    },
    {
      _id: "i3",
      user: USER_A,
      targetRole: "Engineering Lead",
      interviewType: "Behavioral",
      difficulty: "Intermediate",
      durationMinutes: 20,
      status: "completed",
      startedAt: new Date("2026-12-12T10:00:00Z"),
      completedAt: new Date("2026-12-12T10:10:00Z"),
    },
  ]);

  const ReportModel = makeModelStore([
    {
      _id: "r1",
      user: USER_A,
      interview: "i1",
      targetRole: "Backend Engineer",
      interviewType: "Technical",
      rubricId: "technical",
      rubricVersion: "tech-v1",
      status: "completed",
      completedAt: new Date("2026-12-10T10:15:30Z"),
      report: {
        overallScore: 65,
        answeredAverageScore: 65,
        answeredCount: 2,
        skippedCount: 0,
        topicCoverage: [{ topic: "Redis", questionsAsked: 2, answeredCount: 2, skippedCount: 0, averageScore: 65 }],
      },
    },
    {
      _id: "r2",
      user: USER_A,
      interview: "i2",
      targetRole: "Backend Engineer",
      interviewType: "Technical",
      rubricId: "technical",
      rubricVersion: "tech-v1",
      status: "completed",
      completedAt: new Date("2026-12-11T10:15:30Z"),
      report: {
        overallScore: 85,
        answeredAverageScore: 85,
        answeredCount: 2,
        skippedCount: 0,
        topicCoverage: [{ topic: "Redis", questionsAsked: 2, answeredCount: 2, skippedCount: 0, averageScore: 85 }],
      },
    },
    {
      _id: "r3",
      user: USER_A,
      interview: "i3",
      targetRole: "Engineering Lead",
      interviewType: "Behavioral",
      rubricId: "behavioral",
      rubricVersion: "behavioral-v1",
      status: "completed",
      completedAt: new Date("2026-12-12T10:10:30Z"),
      report: {
        overallScore: 90,
        answeredAverageScore: 90,
        answeredCount: 2,
        skippedCount: 0,
        topicCoverage: [{ topic: "Ownership", questionsAsked: 2, answeredCount: 2, skippedCount: 0, averageScore: 90 }],
      },
    },
  ]);

  const service = createReportProcessingService({
    AssessmentReportModel: ReportModel,
    MockInterviewModel: InterviewModel,
    SessionModel,
    ResumeModel,
    aiService: sampleAI(),
  });

  const analytics = await service.getDashboardAnalytics({ userId: USER_A });

  assert.equal(analytics.domainPrep.totalSessions, 1);
  assert.equal(analytics.domainPrep.totalQuestions, 2);
  assert.equal(analytics.domainPrep.pinnedQuestions, 1);

  assert.equal(analytics.resumePrep.totalSessions, 1);
  assert.equal(analytics.resumePrep.analyzedResumes, 1);

  assert.equal(analytics.interactiveInterviews.total, 3);
  assert.equal(analytics.assessments.completedReports, 3);

  // Two distinct rubric groups; never blended together
  assert.equal(analytics.assessments.rubricGroups.length, 2);
  const techGroup = analytics.assessments.rubricGroups.find((g) => g.rubricVersion === "tech-v1");
  const behGroup = analytics.assessments.rubricGroups.find((g) => g.rubricVersion === "behavioral-v1");
  assert.equal(techGroup.count, 2);
  assert.equal(techGroup.averageScore, 75);
  assert.equal(techGroup.deltaFromFirst, 20);
  assert.equal(behGroup.count, 1);
  assert.equal(behGroup.deltaFromFirst, 0);

  const redisTopic = analytics.assessments.topicPerformance.find((t) => t.topic === "Redis");
  assert.equal(redisTopic.averageScore, 75);
});

test("mockInterviewService.endInterview triggers reportService hook on interview completion", async () => {
  const ReportModel = makeModelStore();
  const InterviewModel = makeModelStore([
    {
      _id: "65f1a2b3c4d5e6f7a8b9e010",
      user: USER_A,
      threadId: "thread-xyz",
      targetRole: "Backend Engineer",
      difficulty: "Intermediate",
      interviewType: "Technical",
      status: "in_progress",
      startedAt: new Date(Date.now() - 60_000),
      deadlineAt: new Date(Date.now() + 600_000),
      processedIdempotencyKeys: [],
      inFlightRequestId: null,
      inFlightSince: null,
      turns: [],
    },
  ]);

  let hookCalledWith = null;
  const mockReportService = {
    async createAndEnqueueReport(args) {
      hookCalledWith = args;
      return {
        reportId: "rep-1",
        status: "queued",
        processingStage: "queued",
        processingProgress: 10,
      };
    },
  };

  const interviewService = createMockInterviewService({
    MockInterviewModel: InterviewModel,
    ResumeModel: makeModelStore(),
    cacheService: {
      acquireLock: async () => ({ skipped: true, acquired: false }),
      releaseLock: async () => {},
      del: async () => {},
      getJson: async () => null,
      setJson: async () => {},
    },
    getCheckpointerFn: async () => createInMemoryCheckpointer(),
    reportService: mockReportService,
    AssessmentReportModel: ReportModel,
  });

  const ended = await interviewService.endInterview({
    interviewId: "65f1a2b3c4d5e6f7a8b9e010",
    userId: USER_A,
  });

  assert.equal(ended.interview.status, "ended_early");
  assert.ok(hookCalledWith);
  assert.equal(String(hookCalledWith.interviewId), "65f1a2b3c4d5e6f7a8b9e010");
  assert.equal(ended.reportStatus.status, "queued");
});
