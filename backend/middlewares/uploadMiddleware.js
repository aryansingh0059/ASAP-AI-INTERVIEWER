const multer = require("multer");

const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

// Use memory storage to avoid EPIPE stream errors
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: MAX_PROFILE_IMAGE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const mime = String(file?.mimetype || "").toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
      const err = new Error("Only JPG, PNG, WebP, or GIF images are allowed.");
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

const handleImageUpload = (fieldName = "image") => (req, res, next) => {
  const middleware = upload.single(fieldName);
  middleware(req, res, (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "Image size must be 5 MB or smaller." });
    }
    return res
      .status(err.statusCode || 400)
      .json({ message: err.message || "Invalid image upload." });
  });
};

upload.handleImageUpload = handleImageUpload;
upload.MAX_PROFILE_IMAGE_BYTES = MAX_PROFILE_IMAGE_BYTES;
upload.ALLOWED_IMAGE_MIME_TYPES = ALLOWED_IMAGE_MIME_TYPES;

module.exports = upload;
