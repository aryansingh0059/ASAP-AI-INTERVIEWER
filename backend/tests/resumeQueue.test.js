const test = require("node:test");
const assert = require("node:assert/strict");
const { UnrecoverableError } = require("bullmq");

const {
  getQueueProducerOptions,
  getQueueWorkerOptions,
  verifyQueueRedisPolicy,
} = require("../config/redis");
const {
  getResumeQueueJobOptions,
  getResumeExecutionBudget,
} = require("../queues/queueConfig");
const { enqueueResumeJob } = require("../queues/resumeQueue");
const { createResumeProcessingService } = require("../services/resume/resumeProcessingService");
const { createResumeController } = require("../controllers/resumeController");
const { createResumeWorker } = require("../workers/resumeWorker");
const { ResumeProcessingError } = require("../services/resume/resumeErrors");
const { AIServiceError, ErrorCategory } = require("../services/ai/errorClassifier");

const buildSyntheticPdf = (label = "Node.js TypeScript MongoDB Redis Resume Content") => {
  const stream = `BT\n/F1 12 Tf\n72 720 Td (${label} - built scalable APIs and distributed workers) Tj\nET`;
  const objs = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offs = [0];
  for (const o of objs) {
    offs.push(Buffer.byteLength(pdf, "utf8"));
    pdf += o;
  }
  const xref = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offs.length; i += 1) {
    pdf += `${String(offs[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
};

const createInMemoryResumeModel = () => {
  let seq = 1;
  const records = [];

  const attachMethods = (raw) => {
    const doc = {
      ...raw,
      toObject() {
        const { toObject: _t, save: _s, deleteOne: _d, ...rest } = this;
        return { ...rest };
      },
      async save() {
        const idx = records.findIndex((r) => String(r._id) === String(this._id));
        const clean = this.toObject();
        if (idx === -1) records.push(clean);
        else records[idx] = clean;
        return this;
      },
      async deleteOne() {
        const idx = records.findIndex((r) => String(r._id) === String(this._id));
        if (idx !== -1) records.splice(idx, 1);
      },
    };
    return doc;
  };

  function Model(initial) {
    const idHex = `507f1f77bcf86cd79943${String(seq++).padStart(4, "0")}`;
    return attachMethods({
      _id: idHex,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...initial,
    });
  }

  Model._records = records;

  Model.findOne = async (query) => {
    const found = records.find((r) => {
      if (query.user && String(r.user) !== String(query.user)) return false;
      if (
        query["fileMetadata.sha256"] &&
        r.fileMetadata?.sha256 !== query["fileMetadata.sha256"]
      ) {
        return false;
      }
      if (query.processingStatus?.$in) {
        return query.processingStatus.$in.includes(r.processingStatus);
      }
      return true;
    });
    return found ? attachMethods(found) : null;
  };

  Model.findById = (id) => {
    const run = async () => {
      const found = records.find((r) => String(r._id) === String(id));
      return found ? attachMethods(found) : null;
    };
    const p = run();
    p.select = () => p;
    return p;
  };

  Model.find = ({ user }) => ({
    sort: () => ({
      select: async () =>
        records
          .filter((r) => String(r.user) === String(user))
          .map(attachMethods),
    }),
  });

  return Model;
};

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

const validAnalysisPayload = {
  candidateSummary: "Backend engineer experienced with Node.js, Redis, and BullMQ.",
  experienceLevel: "Mid-Level",
  estimatedExperienceYears: 3,
  technicalSkills: ["Distributed Queues", "REST APIs"],
  programmingLanguages: ["JavaScript", "TypeScript"],
  frameworksAndLibraries: ["Express"],
  databases: ["MongoDB", "Redis"],
  projects: [],
  workExperience: [],
  internships: [],
  education: [],
  certifications: [],
  achievements: [],
  evidence: [
    {
      claim: "Built scalable APIs and distributed workers",
      sourceQuote: "built scalable APIs and distributed workers",
      section: "projects",
    },
  ],
  suggestedFocusTopics: ["BullMQ", "Redis"],
};

test("Separates queue producer vs worker Redis connections and checks noeviction policy", async () => {
  const env = {
    REDIS_URL: "redis://127.0.0.1:6379",
    QUEUE_REDIS_URL: "rediss://user:pass@queue.example.com:6380",
  };

  const producerOpts = getQueueProducerOptions(env);
  const workerOpts = getQueueWorkerOptions(env);

  assert.equal(producerOpts.host, "queue.example.com");
  assert.equal(producerOpts.port, 6380);
  assert.equal(producerOpts.maxRetriesPerRequest, 1);
  assert.equal(producerOpts.enableOfflineQueue, false);
  assert.ok(producerOpts.tls);

  assert.equal(workerOpts.host, "queue.example.com");
  assert.equal(workerOpts.maxRetriesPerRequest, null);
  assert.equal(workerOpts.enableReadyCheck, false);
  assert.equal(workerOpts.enableOfflineQueue, true);

  const okPolicy = await verifyQueueRedisPolicy({
    config: async () => ["maxmemory-policy", "noeviction"],
  });
  assert.equal(okPolicy.valid, true);
  assert.equal(okPolicy.policy, "noeviction");

  await assert.rejects(() =>
    verifyQueueRedisPolicy(
      { config: async () => ["maxmemory-policy", "allkeys-lru"] },
      { strict: true }
    )
  );

  const jobOpts = getResumeQueueJobOptions();
  assert.equal(jobOpts.attempts, 3);
  assert.equal(jobOpts.backoff.type, "exponential");
  assert.ok(jobOpts.removeOnComplete.count > 0);
  assert.ok(jobOpts.removeOnFail.count > 0);
  assert.ok(getResumeExecutionBudget().overallDeadlineMs >= 5000);
});

test("Full async resume lifecycle: 202 enqueue -> minimal Redis payload -> worker progress -> completed + buffer cleaned", async () => {
  const ResumeModel = createInMemoryResumeModel();
  const enqueuedJobs = [];
  const progressEvents = [];

  const service = createResumeProcessingService({
    ResumeModel,
    enqueueJobFn: async (job) => {
      enqueuedJobs.push(job);
      return { jobId: job.jobId, queueName: "resume-processing" };
    },
    getQueueJobFn: async (jobId) => ({ exists: true, id: jobId, state: "active" }),
    analyzeTextFn: async () => ({ analysis: validAnalysisPayload }),
  });

  const controller = createResumeController({ resumeService: service });
  const pdfBuf = buildSyntheticPdf();

  const resUpload = createMockRes();
  await controller.uploadResume(
    {
      user: { _id: "507f1f77bcf86cd799439001" },
      file: {
        originalname: "candidate.pdf",
        mimetype: "application/pdf",
        buffer: pdfBuf,
        size: pdfBuf.length,
      },
      body: { targetRole: "Backend Engineer" },
    },
    resUpload
  );

  // Returns HTTP 202 immediately with job & status identifiers
  assert.equal(resUpload.statusCode, 202);
  assert.equal(resUpload.body.processingStatus, "queued");
  assert.equal(resUpload.body.processingProgress, 0);
  assert.equal(resUpload.body.resume.pendingPdfBuffer, undefined);
  assert.equal(enqueuedJobs.length, 1);

  // Queue payload must NOT contain raw PDF bytes or secrets
  const jobPayload = enqueuedJobs[0];
  assert.equal(jobPayload.resumeId, resUpload.body.resumeId);
  assert.equal(jobPayload.userId, "507f1f77bcf86cd799439001");
  assert.equal(jobPayload.buffer, undefined);
  assert.equal(jobPayload.extractedText, undefined);

  // Worker executes the job
  const workerResult = await service.executeResumeProcessingJob({
    ...jobPayload,
    attemptsMade: 0,
    reportProgress: async (p) => progressEvents.push(p),
  });
  assert.equal(workerResult.status, "completed");
  assert.deepEqual(
    progressEvents.map((p) => p.progress),
    [15, 35, 50, 75, 100]
  );

  // Staged PDF buffer must be cleared after completion
  assert.equal(ResumeModel._records[0].pendingPdfBuffer, undefined);

  // Status API returns completed + resume
  const resStatus = createMockRes();
  await controller.getResumeStatus(
    { user: { _id: "507f1f77bcf86cd799439001" }, params: { id: resUpload.body.resumeId } },
    resStatus
  );
  assert.equal(resStatus.statusCode, 200);
  assert.equal(resStatus.body.processingStatus, "completed");
  assert.equal(resStatus.body.processingProgress, 100);
  assert.equal(resStatus.body.resume.structuredAnalysis.experienceLevel, "Mid-Level");

  // Idempotent re-execution skips completed resume without calling AI again
  const secondRun = await service.executeResumeProcessingJob({
    ...jobPayload,
    attemptsMade: 1,
  });
  assert.equal(secondRun.skipped, true);
});

test("Duplicate active submissions deduplicate without creating duplicate Resume records or jobs", async () => {
  const ResumeModel = createInMemoryResumeModel();
  const enqueued = [];

  const service = createResumeProcessingService({
    ResumeModel,
    enqueueJobFn: async (job) => {
      enqueued.push(job);
      return { jobId: job.jobId, queueName: "resume-processing" };
    },
    getQueueJobFn: async (jobId) => ({ exists: true, id: jobId, state: "waiting" }),
  });

  const pdf = buildSyntheticPdf();
  const first = await service.enqueueResumeProcessing({
    userId: "507f1f77bcf86cd799439001",
    file: { originalname: "dup.pdf", mimetype: "application/pdf", buffer: Buffer.from(pdf), size: pdf.length },
  });
  const second = await service.enqueueResumeProcessing({
    userId: "507f1f77bcf86cd799439001",
    file: { originalname: "dup.pdf", mimetype: "application/pdf", buffer: Buffer.from(pdf), size: pdf.length },
  });

  assert.equal(first.deduplicated, false);
  assert.equal(second.deduplicated, true);
  assert.equal(second.resumeId, first.resumeId);
  assert.equal(ResumeModel._records.length, 1);
  assert.equal(enqueued.length, 1);
});

test("Transient failure allows bounded retry and succeeds; permanent failure throws UnrecoverableError", async () => {
  const ResumeModel = createInMemoryResumeModel();
  let aiCalls = 0;

  const service = createResumeProcessingService({
    ResumeModel,
    enqueueJobFn: async (job) => ({ jobId: job.jobId }),
    analyzeTextFn: async () => {
      aiCalls += 1;
      if (aiCalls === 1) {
        throw new AIServiceError({
          message: "Rate limit",
          category: ErrorCategory.RATE_LIMIT,
          statusCode: 429,
          retryable: true,
        });
      }
      return { analysis: validAnalysisPayload };
    },
  });

  const pdf = buildSyntheticPdf();
  const { resumeId, jobId } = await service.enqueueResumeProcessing({
    userId: "507f1f77bcf86cd799439001",
    file: { originalname: "retry.pdf", mimetype: "application/pdf", buffer: pdf, size: pdf.length },
  });

  // Attempt 1 fails transiently -> rethrows so BullMQ retries
  await assert.rejects(() =>
    service.executeResumeProcessingJob({ resumeId, userId: "507f1f77bcf86cd799439001", attemptsMade: 0 })
  );
  assert.equal(ResumeModel._records[0].processingStatus, "processing");

  // Attempt 2 succeeds
  const ok = await service.executeResumeProcessingJob({
    resumeId,
    userId: "507f1f77bcf86cd799439001",
    attemptsMade: 1,
  });
  assert.equal(ok.status, "completed");
  assert.equal(aiCalls, 2);
  assert.ok(jobId);

  // Permanent encrypted PDF error must throw UnrecoverableError & mark failed
  const badPdfService = createResumeProcessingService({
    ResumeModel,
    enqueueJobFn: async (j) => ({ jobId: j.jobId }),
    extractPdfFn: async () => {
      throw new ResumeProcessingError({
        message: "Encrypted PDF",
        code: "ENCRYPTED_PDF",
        statusCode: 422,
      });
    },
  });

  const pdf2 = buildSyntheticPdf("Another PDF Content Here");
  const perm = await badPdfService.enqueueResumeProcessing({
    userId: "507f1f77bcf86cd799439001",
    file: { originalname: "locked.pdf", mimetype: "application/pdf", buffer: pdf2, size: pdf2.length },
  });

  await assert.rejects(
    () =>
      badPdfService.executeResumeProcessingJob({
        resumeId: perm.resumeId,
        userId: "507f1f77bcf86cd799439001",
      }),
    (err) => err instanceof UnrecoverableError
  );
  assert.equal(ResumeModel._records[1].processingStatus, "failed");
  assert.equal(ResumeModel._records[1].processingError.code, "ENCRYPTED_PDF");
});

test("Reconciles missing/crashed worker jobs, supports retry, and handles Redis downtime on enqueue", async () => {
  const ResumeModel = createInMemoryResumeModel();
  let fakeNow = 100000;
  let queueDown = false;
  const enqueued = [];

  const service = createResumeProcessingService({
    ResumeModel,
    nowFn: () => fakeNow,
    env: { RESUME_STALE_JOB_GRACE_MS: "5000" },
    enqueueJobFn: async (job) => {
      if (queueDown) {
        throw new ResumeProcessingError({
          message: "Queue unavailable",
          code: "QUEUE_UNAVAILABLE",
          statusCode: 503,
        });
      }
      enqueued.push(job);
      return { jobId: job.jobId };
    },
    getQueueJobFn: async () => ({ exists: false, state: "missing" }),
  });

  const pdf = buildSyntheticPdf();
  const created = await service.enqueueResumeProcessing({
    userId: "507f1f77bcf86cd799439001",
    file: { originalname: "crashed.pdf", mimetype: "application/pdf", buffer: pdf, size: pdf.length },
  });

  // Simulate page refresh / status poll after worker vanished past grace period
  fakeNow += 10000;
  const statusAfterCrash = await service.getResumeJobStatus({
    userId: "507f1f77bcf86cd799439001",
    resumeId: created.resumeId,
  });
  assert.equal(statusAfterCrash.processingStatus, "failed");
  assert.equal(statusAfterCrash.processingError.code, "JOB_MISSING_OR_STALLED");

  // Retry re-queues same Resume record without duplicating it
  const retried = await service.retryResumeProcessing({
    userId: "507f1f77bcf86cd799439001",
    resumeId: created.resumeId,
  });
  assert.equal(retried.processingStatus, "queued");
  assert.equal(retried.jobId, `resume-${created.resumeId}-r1`);
  assert.equal(ResumeModel._records.length, 1);

  // Redis downtime on enqueue marks record failed and throws 503
  queueDown = true;
  const pdf2 = buildSyntheticPdf("Unique Resume When Redis Down");
  await assert.rejects(
    () =>
      service.enqueueResumeProcessing({
        userId: "507f1f77bcf86cd799439001",
        file: { originalname: "down.pdf", mimetype: "application/pdf", buffer: pdf2, size: pdf2.length },
      }),
    (err) => err.code === "QUEUE_UNAVAILABLE" && err.statusCode === 503
  );
  assert.equal(ResumeModel._records[1].processingStatus, "failed");
  assert.equal(ResumeModel._records[1].processingError.code, "QUEUE_UNAVAILABLE");

  // Also verify enqueueResumeJob rejects cleanly when queue is down
  await assert.rejects(
    () => enqueueResumeJob({ resumeId: "r1", userId: "u1", jobId: "j1" }, { queue: null }),
    (err) => err.code === "QUEUE_UNAVAILABLE" && err.statusCode === 503
  );
});

test("Enforces ownership checks on status & retry and handles exhausted worker failures", async () => {
  const ResumeModel = createInMemoryResumeModel();
  const service = createResumeProcessingService({
    ResumeModel,
    enqueueJobFn: async (j) => ({ jobId: j.jobId }),
    getQueueJobFn: async (jobId) => ({ exists: true, id: jobId, state: "waiting" }),
  });

  const pdf = buildSyntheticPdf();
  const created = await service.enqueueResumeProcessing({
    userId: "507f1f77bcf86cd799439001",
    file: { originalname: "owner.pdf", mimetype: "application/pdf", buffer: pdf, size: pdf.length },
  });

  const controller = createResumeController({ resumeService: service });

  const resStatusOther = createMockRes();
  await controller.getResumeStatus(
    { user: { _id: "507f1f77bcf86cd799439002" }, params: { id: created.resumeId } },
    resStatusOther
  );
  assert.equal(resStatusOther.statusCode, 403);

  const resRetryOther = createMockRes();
  await controller.retryResume(
    { user: { _id: "507f1f77bcf86cd799439002" }, params: { id: created.resumeId } },
    resRetryOther
  );
  assert.equal(resRetryOther.statusCode, 403);

  // Worker wrapper invokes markResumeJobExhausted when attempts exhaust
  const listeners = {};
  let exhaustedCalled = false;
  createResumeWorker({
    connection: {},
    resumeService: {
      executeResumeProcessingJob: async () => ({}),
      markResumeJobExhausted: async ({ resumeId }) => {
        exhaustedCalled = resumeId === created.resumeId;
      },
    },
    WorkerCtor: class FakeWorker {
      on(event, fn) {
        listeners[event] = fn;
      }
    },
  });

  await listeners.failed(
    { id: created.jobId, attemptsMade: 3, opts: { attempts: 3 }, data: { resumeId: created.resumeId } },
    new Error("Final failure")
  );
  assert.equal(exhaustedCalled, true);
});
