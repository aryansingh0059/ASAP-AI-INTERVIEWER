const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const { createResumeProcessingService } = require("../services/resume/resumeProcessingService");
const { createResumeController } = require("../controllers/resumeController");
const { handleResumeUpload } = require("../middlewares/resumeUploadMiddleware");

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

const createInMemoryResumeModel = (initialDocs = []) => {
  const records = initialDocs.map((d) => ({ ...d }));

  const wrapDoc = (raw) => {
    const doc = {
      ...raw,
      toObject() {
        const { toObject: _t, save: _s, deleteOne: _d, ...rest } = this;
        return JSON.parse(JSON.stringify(rest));
      },
      async save() {
        const idx = records.findIndex((r) => String(r._id) === String(this._id));
        if (idx !== -1) records[idx] = this.toObject();
        return this;
      },
      async deleteOne() {
        const idx = records.findIndex((r) => String(r._id) === String(this._id));
        if (idx !== -1) records.splice(idx, 1);
      },
    };
    return doc;
  };

  return {
    _records: records,
    find: ({ user }) => ({
      sort: () => ({
        select: async () => records.filter((r) => String(r.user) === String(user)).map(wrapDoc),
      }),
    }),
    findById: (id) => {
      const execute = async () => {
        const found = records.find((r) => String(r._id) === String(id));
        return found ? wrapDoc(found) : null;
      };
      const promise = execute();
      promise.select = () => promise;
      return promise;
    },
  };
};

test("Enforces cross-user isolation on GET, PATCH, and DELETE and cleans up private asset on owner deletion", async () => {
  const validObjectIdA = "507f1f77bcf86cd799439011";
  const userA = "507f1f77bcf86cd799439001";
  const userB = "507f1f77bcf86cd799439002";

  const model = createInMemoryResumeModel([
    {
      _id: validObjectIdA,
      user: userA,
      fileMetadata: {
        originalName: "aryan.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
        sha256: "abc",
        pageCount: 1,
        storageProvider: "cloudinary_private",
        privateAssetId: "ai_interviewer_resumes_private/secret-id",
      },
      structuredAnalysis: {
        candidateSummary: "Original summary",
        experienceLevel: "Junior",
        technicalSkills: ["Node.js"],
      },
    },
  ]);

  const deletedAssets = [];
  const resumeService = createResumeProcessingService({
    ResumeModel: model,
    deleteAssetFn: async (meta) => {
      deletedAssets.push(meta.privateAssetId);
      return true;
    },
  });

  const controller = createResumeController({ resumeService });

  // Cross-user GET -> 403
  const resGetB = createMockRes();
  await controller.getResumeById({ user: { _id: userB }, params: { id: validObjectIdA } }, resGetB);
  assert.equal(resGetB.statusCode, 403);

  // Cross-user PATCH -> 403
  const resPatchB = createMockRes();
  await controller.updateResumeAnalysis(
    {
      user: { _id: userB },
      params: { id: validObjectIdA },
      body: { candidateSummary: "Tampered" },
    },
    resPatchB
  );
  assert.equal(resPatchB.statusCode, 403);

  // Cross-user DELETE -> 403
  const resDeleteB = createMockRes();
  await controller.deleteResume({ user: { _id: userB }, params: { id: validObjectIdA } }, resDeleteB);
  assert.equal(resDeleteB.statusCode, 403);
  assert.equal(model._records.length, 1);

  // Owner GET -> 200 (must not leak privateAssetId)
  const resGetA = createMockRes();
  await controller.getResumeById({ user: { _id: userA }, params: { id: validObjectIdA } }, resGetA);
  assert.equal(resGetA.statusCode, 200);
  assert.equal(resGetA.body.resume.fileMetadata.privateAssetId, undefined);

  // Owner PATCH -> 200 updates analysis
  const resPatchA = createMockRes();
  await controller.updateResumeAnalysis(
    {
      user: { _id: userA },
      params: { id: validObjectIdA },
      body: {
        candidateSummary: "Updated summary",
        technicalSkills: ["Node.js", "MongoDB", "Redis"],
      },
    },
    resPatchA
  );
  assert.equal(resPatchA.statusCode, 200);
  assert.deepEqual(resPatchA.body.resume.structuredAnalysis.technicalSkills, [
    "Node.js",
    "MongoDB",
    "Redis",
  ]);

  // Owner DELETE -> 200 and cleans up private Cloudinary asset
  const resDeleteA = createMockRes();
  await controller.deleteResume({ user: { _id: userA }, params: { id: validObjectIdA } }, resDeleteA);
  assert.equal(resDeleteA.statusCode, 200);
  assert.equal(model._records.length, 0);
  assert.deepEqual(deletedAssets, ["ai_interviewer_resumes_private/secret-id"]);
});

test("Rejects unauthenticated requests via protect middleware and handles invalid IDs", async () => {
  const { protect } = require("../middlewares/authMiddleware");

  const resNoToken = createMockRes();
  let nextCalled = false;
  await protect({ headers: {} }, resNoToken, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(resNoToken.statusCode, 401);

  const controller = createResumeController({ resumeService: {} });
  const resInvalidId = createMockRes();
  await controller.getResumeById(
    { user: { _id: "507f1f77bcf86cd799439001" }, params: { id: "not-an-object-id" } },
    resInvalidId
  );
  assert.equal(resInvalidId.statusCode, 400);
});

test("Multer upload middleware rejects non-PDF MIME types over HTTP with 415", async () => {
  const app = express();
  app.post("/upload", handleResumeUpload("resume"), (_req, res) => res.json({ ok: true }));

  const server = app.listen(0);
  const { port } = server.address();

  try {
    const form = new FormData();
    form.append("resume", new Blob(["hello world"], { type: "text/plain" }), "notes.txt");

    const response = await fetch(`http://127.0.0.1:${port}/upload`, {
      method: "POST",
      body: form,
    });
    const body = await response.json();

    assert.equal(response.status, 415);
    assert.equal(body.code, "UNSUPPORTED_MEDIA_TYPE");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
