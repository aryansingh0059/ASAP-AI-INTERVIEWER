const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const { cloudinary } = require("../config/cloudinary");
const authRoutes = require("../routes/authRoutes");

const startEphemeralServer = async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);

  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
};

test("POST /api/auth/upload-image falls back to local /uploads/profiles when Cloudinary returns 403 and cleans up invalid files", async () => {
  const origUpload = cloudinary.uploader.upload;
  const origVercel = process.env.VERCEL;
  process.env.VERCEL = "";

  cloudinary.uploader.upload = async () => {
    const err = new Error("Server returned unexpected status code - 403");
    err.http_code = 403;
    throw err;
  };

  const { server, baseUrl } = await startEphemeralServer();
  let savedFilePath = null;

  try {
    // 1. Spoofed non-image bytes claiming image/png -> 400
    const badFd = new FormData();
    badFd.append(
      "image",
      new Blob([Buffer.from("not-a-real-png-file")], { type: "image/png" }),
      "fake.png"
    );
    const badRes = await fetch(`${baseUrl}/api/auth/upload-image`, {
      method: "POST",
      body: badFd,
    });
    assert.equal(badRes.status, 400);

    // 2. Disallowed MIME type -> 400
    const svgFd = new FormData();
    svgFd.append(
      "image",
      new Blob([Buffer.from("<svg></svg>")], { type: "image/svg+xml" }),
      "xss.svg"
    );
    const svgRes = await fetch(`${baseUrl}/api/auth/upload-image`, {
      method: "POST",
      body: svgFd,
    });
    assert.equal(svgRes.status, 400);

    // 3. Valid PNG magic bytes -> falls back cleanly to local /uploads/profiles/*.png on 403
    const validPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64"
    );
    const okFd = new FormData();
    okFd.append("image", new Blob([validPng], { type: "image/png" }), "avatar.png");
    const okRes = await fetch(`${baseUrl}/api/auth/upload-image`, {
      method: "POST",
      body: okFd,
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.storage, "local_fallback");
    assert.match(okBody.imageUrl, /^http:\/\/127\.0\.0\.1:\d+\/uploads\/profiles\/.+\.png$/);

    const fileName = okBody.imageUrl.split("/").pop();
    savedFilePath = path.join(__dirname, "..", "uploads", "profiles", fileName);
    const written = await fs.readFile(savedFilePath);
    assert.equal(written.equals(validPng), true);
  } finally {
    cloudinary.uploader.upload = origUpload;
    process.env.VERCEL = origVercel;
    server.close();
    if (savedFilePath) {
      await fs.rm(savedFilePath, { force: true }).catch(() => {});
    }
  }
});

test("PATCH /api/auth/profile enforces JWT auth, validates profileImageUrl, and updates MongoDB user", async () => {
  const origJwtSecret = process.env.JWT_SECRET;
  const origFindById = User.findById;
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key-for-profile-tests";

  const mockUser = {
    _id: "507f1f77bcf86cd799430011",
    name: "Chanti",
    email: "chanti123@gmail.com",
    profileImageUrl: "",
  };

  const origFindByIdAndUpdate = User.findByIdAndUpdate;
  User.findById = () => ({
    select: async () => mockUser,
  });
  User.findByIdAndUpdate = (_id, updateObj) => ({
    select: async () => {
      Object.assign(mockUser, updateObj.$set || {});
      return { ...mockUser };
    },
  });

  const token = jwt.sign({ id: mockUser._id }, process.env.JWT_SECRET);
  const { server, baseUrl } = await startEphemeralServer();

  try {
    // Unauthenticated rejected
    const unauthRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profileImageUrl: "https://example.com/a.jpg" }),
    });
    assert.equal(unauthRes.status, 401);

    // Unsafe javascript: URL rejected
    const xssRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ profileImageUrl: "javascript:alert(1)" }),
    });
    assert.equal(xssRes.status, 400);

    // Valid uploaded URL updates profile cleanly
    const goodRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        profileImageUrl: "http://127.0.0.1:8000/uploads/profiles/avatar.png",
      }),
    });
    assert.equal(goodRes.status, 200);
    const updated = await goodRes.json();
    assert.equal(updated.profileImageUrl, "http://127.0.0.1:8000/uploads/profiles/avatar.png");

    // Clearing profile image works
    const clearRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ profileImageUrl: "" }),
    });
    assert.equal(clearRes.status, 200);
    const cleared = await clearRes.json();
    assert.equal(cleared.profileImageUrl, "");
  } finally {
    process.env.JWT_SECRET = origJwtSecret;
    User.findById = origFindById;
    User.findByIdAndUpdate = origFindByIdAndUpdate;
    server.close();
  }
});
