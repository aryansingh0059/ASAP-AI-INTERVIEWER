/**
 * Opt-in Live Cloudinary Upload Smoke Test (Task 4).
 * Uploads a 1x1 disposable PNG to dedicated `asap_ai_smoke_tests` folder and
 * immediately destroys ONLY that asset. Never touches user avatars or prints secrets.
 */
const test = require("node:test");
const assert = require("node:assert/strict");

require("dotenv").config();

const RUN_LIVE_CLOUDINARY =
  String(process.env.RUN_LIVE_CLOUDINARY_TESTS || "").toLowerCase() === "true";

test(
  "Live Cloudinary smoke test uploads 1x1 PNG to asap_ai_smoke_tests and deletes only that disposable asset",
  { skip: !RUN_LIVE_CLOUDINARY },
  async () => {
    const { cloudinary } = require("../../config/cloudinary");
    const { VALID_1X1_PNG_BUFFER } = require("../helpers/testFixtures");

    const dataUri = `data:image/png;base64,${VALID_1X1_PNG_BUFFER.toString("base64")}`;
    let uploadedPublicId = null;

    try {
      const res = await cloudinary.uploader.upload(dataUri, {
        folder: "asap_ai_smoke_tests",
        resource_type: "image",
      });
      assert.ok(res.secure_url);
      assert.ok(res.public_id);
      uploadedPublicId = res.public_id;
    } finally {
      if (uploadedPublicId) {
        const delRes = await cloudinary.uploader.destroy(uploadedPublicId);
        assert.ok(["ok", "not found"].includes(delRes?.result));
      }
    }
  }
);
