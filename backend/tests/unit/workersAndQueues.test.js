const test = require("node:test");
const assert = require("node:assert/strict");

const {
  getResumeQueueName,
  getResumeQueueJobOptions,
  getResumeWorkerOptions,
  getResumeExecutionBudget,
  isQuestionQueueEnabled,
  getQuestionQueueName,
  getQuestionQueueJobOptions,
  getQuestionWorkerOptions,
  isReportQueueEnabled,
  getReportQueueName,
  getReportQueueJobOptions,
  getReportWorkerOptions,
} = require("../../queues/queueConfig");
const { createQuestionGenerationWorker } = require("../../workers/questionGenerationWorker");
const { createReportWorker } = require("../../workers/reportWorker");
const {
  isPrivateStorageEnabled,
  storePrivateResumeAsset,
  fetchPrivateResumeAsset,
  deletePrivateResumeAsset,
} = require("../../services/resume/resumeStorage");
const {
  getMongoCheckpointer,
  createInMemoryCheckpointer,
  resetCheckpointerCache,
} = require("../../services/interview/interviewCheckpointer");

class FakeBullWorker {
  constructor(name, processor, opts) {
    this.name = name;
    this.processor = processor;
    this.opts = opts;
    this.handlers = new Map();
  }
  on(ev, fn) {
    this.handlers.set(ev, fn);
  }
  async emit(ev, ...args) {
    const fn = this.handlers.get(ev);
    if (fn) return fn(...args);
  }
}

test("Queue configuration enforces bounded retries, exponential backoff, retention, and concurrency", () => {
  const customEnv = {
    QUEUE_RESUME_ATTEMPTS: "4",
    QUEUE_RESUME_BACKOFF_MS: "1500",
    QUEUE_RESUME_CONCURRENCY: "3",
    QUEUE_QUESTIONS_ENABLED: "true",
    QUEUE_REPORTS_ENABLED: "false",
  };

  assert.equal(getResumeQueueName(), "resume-processing");
  const resOpts = getResumeQueueJobOptions(customEnv);
  assert.equal(resOpts.attempts, 4);
  assert.equal(resOpts.backoff.type, "exponential");
  assert.equal(resOpts.backoff.delay, 1500);
  assert.equal(getResumeWorkerOptions(customEnv).concurrency, 3);

  const budget = getResumeExecutionBudget();
  assert.ok(budget.overallDeadlineMs >= 5000);
  assert.ok(budget.aiMaxRetriesPerProvider >= 0);

  assert.equal(isQuestionQueueEnabled(customEnv), true);
  assert.equal(getQuestionQueueName(), "question-generation");
  assert.equal(getQuestionQueueJobOptions().backoff.type, "exponential");
  assert.equal(getQuestionWorkerOptions().concurrency, 2);

  assert.equal(isReportQueueEnabled(customEnv), false);
  assert.equal(getReportQueueName(), "interview-report");
  assert.equal(getReportQueueJobOptions().attempts, 3);
  assert.equal(getReportWorkerOptions().concurrency, 2);
});

test("QuestionGenerationWorker forwards worker budget and marks exhausted jobs on final attempt only", async () => {
  let receivedArgs = null;
  let exhaustedCalled = null;

  const worker = createQuestionGenerationWorker({
    connection: {},
    WorkerCtor: FakeBullWorker,
    questionService: {
      executeQuestionGeneration: async (args) => {
        receivedArgs = args;
        await args.reportProgress({ stage: "generating_questions", progress: 50 });
        return { _id: args.sessionId };
      },
      markQuestionJobExhausted: async (payload) => {
        exhaustedCalled = payload;
      },
    },
  });

  const progressUpdates = [];
  await worker.processor({
    id: "job-q1",
    attemptsMade: 1,
    data: { sessionId: "sess-1", userId: "user-1", operation: "initial" },
    updateProgress: async (p) => progressUpdates.push(p),
  });

  assert.equal(receivedArgs.useWorkerBudget, true);
  assert.equal(receivedArgs.sessionId, "sess-1");
  assert.deepEqual(progressUpdates, [{ stage: "generating_questions", progress: 50 }]);

  // Non-exhausted failure must NOT mark job exhausted
  await worker.emit(
    "failed",
    { id: "job-q1", attemptsMade: 1, opts: { attempts: 2 }, data: { sessionId: "sess-1" } },
    new Error("Transient failure")
  );
  assert.equal(exhaustedCalled, null);

  // Exhausted failure MUST mark job exhausted
  await worker.emit(
    "failed",
    { id: "job-q1", attemptsMade: 2, opts: { attempts: 2 }, data: { sessionId: "sess-1" } },
    Object.assign(new Error("AI unavailable"), { code: "AI_DOWN" })
  );
  assert.equal(exhaustedCalled.sessionId, "sess-1");
  assert.equal(exhaustedCalled.code, "AI_DOWN");
});

test("ReportWorker forwards minimal IDs and marks exhausted report failures safely", async () => {
  let executed = null;
  let marked = null;

  const worker = createReportWorker({
    connection: {},
    WorkerCtor: FakeBullWorker,
    reportService: {
      executeReportJob: async (args) => {
        executed = args;
        return { status: "completed" };
      },
      markReportJobExhausted: async (payload) => {
        marked = payload;
      },
    },
  });

  await worker.processor({
    id: "job-r1",
    attemptsMade: 0,
    data: { reportId: "rep-1", interviewId: "iv-1", userId: "u-1" },
    updateProgress: async () => {},
  });

  assert.equal(executed.reportId, "rep-1");
  assert.equal(executed.useWorkerBudget, true);

  await worker.emit(
    "failed",
    { id: "job-r1", attemptsMade: 3, opts: { attempts: 3 }, data: { reportId: "rep-1" } },
    new Error("Final failure")
  );
  assert.equal(marked.reportId, "rep-1");
});

test("Private resumeStorage handles disabled flag, signed URL download errors, and cleanup safely", async () => {
  assert.equal(isPrivateStorageEnabled({ RESUME_STORE_PRIVATE_ASSET: "false" }), false);

  const disabledRes = await storePrivateResumeAsset(
    { buffer: Buffer.from("pdf"), sha256: "abcdef1234567890", userId: "u1" },
    { env: { RESUME_STORE_PRIVATE_ASSET: "false" } }
  );
  assert.deepEqual(disabledRes, { storageProvider: "none", privateAssetId: null });

  const uploaded = await storePrivateResumeAsset(
    { buffer: Buffer.from("%PDF-1.4"), sha256: "0123456789abcdef", userId: "u1" },
    {
      env: {
        RESUME_STORE_PRIVATE_ASSET: "true",
        CLOUDINARY_CLOUD_NAME: "demo",
        CLOUDINARY_API_KEY: "123456",
        CLOUDINARY_API_SECRET: "secret",
      },
      uploader: {
        upload: async (_uri, opts) => {
          assert.equal(opts.type, "authenticated");
          assert.equal(opts.access_mode, "authenticated");
          return { public_id: "ai_interviewer_resumes_private/doc1" };
        },
      },
    }
  );
  assert.equal(uploaded.storageProvider, "cloudinary_private");

  await assert.rejects(
    () =>
      fetchPrivateResumeAsset(uploaded, {
        cloudinaryClient: {
          utils: { private_download_url: () => "https://signed.example/doc.pdf" },
        },
        fetchFn: async () => ({ ok: false, status: 500 }),
      }),
    /Failed to retrieve private resume asset/
  );

  const okBuf = await fetchPrivateResumeAsset(uploaded, {
    cloudinaryClient: {
      utils: { private_download_url: () => "https://signed.example/doc.pdf" },
    },
    fetchFn: async () => ({
      ok: true,
      arrayBuffer: async () => Uint8Array.from([37, 80, 68, 70]).buffer,
    }),
  });
  assert.equal(okBuf.toString("ascii"), "%PDF");

  const destroyed = await deletePrivateResumeAsset(uploaded, {
    uploader: { destroy: async () => ({ result: "ok" }) },
  });
  assert.equal(destroyed, true);
});

test("interviewCheckpointer requires active MongoDB and caches saver cleanly", async () => {
  resetCheckpointerCache();
  assert.ok(createInMemoryCheckpointer());

  await assert.rejects(
    () => getMongoCheckpointer({ mongooseInstance: { connection: { readyState: 0 } } }),
    /MongoDB connection must be active/
  );

  let setupCount = 0;
  class FakeSaver {
    constructor(opts) {
      this.opts = opts;
    }
    async setup() {
      setupCount += 1;
    }
  }
  const fakeClient = { db: () => ({}) };
  const fakeMongoose = {
    connection: {
      readyState: 1,
      db: { databaseName: "test_db" },
      getClient: () => fakeClient,
    },
  };

  const s1 = await getMongoCheckpointer({
    mongooseInstance: fakeMongoose,
    MongoDBSaverCtor: FakeSaver,
  });
  const s2 = await getMongoCheckpointer({
    mongooseInstance: fakeMongoose,
    MongoDBSaverCtor: FakeSaver,
  });
  assert.equal(s1, s2);
  assert.equal(setupCount, 1);
  resetCheckpointerCache();
});
