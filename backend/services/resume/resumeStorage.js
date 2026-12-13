const { cloudinary } = require("../../config/cloudinary");
const { isKeyConfigured } = require("../ai/providers/baseProvider");

const PRIVATE_RESUME_FOLDER = "ai_interviewer_resumes_private";

const isPrivateStorageEnabled = (env = process.env) =>
  String(env.RESUME_STORE_PRIVATE_ASSET || "false").toLowerCase() === "true";

const isCloudinaryConfigured = (env = process.env) =>
  isKeyConfigured(env.CLOUDINARY_CLOUD_NAME) &&
  isKeyConfigured(env.CLOUDINARY_API_KEY) &&
  isKeyConfigured(env.CLOUDINARY_API_SECRET);

/**
 * Store a resume asset strictly as an authenticated/private Cloudinary raw resource
 * ONLY when `RESUME_STORE_PRIVATE_ASSET=true`. Never returns or exposes public URLs.
 */
const storePrivateResumeAsset = async (
  { buffer, sha256, userId },
  { env = process.env, uploader = cloudinary?.uploader } = {}
) => {
  if (!isPrivateStorageEnabled(env) || !isCloudinaryConfigured(env) || !uploader) {
    return {
      storageProvider: "none",
      privateAssetId: null,
    };
  }

  const dataUri = `data:application/pdf;base64,${buffer.toString("base64")}`;
  const publicId = `${PRIVATE_RESUME_FOLDER}/${String(userId)}_${sha256.slice(0, 16)}_${Date.now()}`;

  const result = await uploader.upload(dataUri, {
    resource_type: "raw",
    type: "authenticated",
    access_mode: "authenticated",
    public_id: publicId,
    overwrite: false,
  });

  return {
    storageProvider: "cloudinary_private",
    privateAssetId: result?.public_id || publicId,
  };
};

/**
 * Clean up private Cloudinary asset when a resume record is deleted or rolled back.
 */
const deletePrivateResumeAsset = async (
  { storageProvider, privateAssetId },
  { uploader = cloudinary?.uploader } = {}
) => {
  if (storageProvider !== "cloudinary_private" || !privateAssetId || !uploader) {
    return false;
  }

  try {
    await uploader.destroy(privateAssetId, {
      resource_type: "raw",
      type: "authenticated",
      invalidate: true,
    });
    return true;
  } catch {
    return false;
  }
};

module.exports = {
  PRIVATE_RESUME_FOLDER,
  isPrivateStorageEnabled,
  isCloudinaryConfigured,
  storePrivateResumeAsset,
  deletePrivateResumeAsset,
};
