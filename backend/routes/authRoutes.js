const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const express = require("express");
const {
    registerUser,
    loginUser,
    getUserProfile,
    updateUserProfile,
} = require("../controllers/authController");
const { protect } = require("../middlewares/authMiddleware");
const upload = require("../middlewares/uploadMiddleware");
const { cloudinary } = require("../config/cloudinary");
const { authRateLimiter } = require("../middlewares/rateLimiter");

const router = express.Router();

/**
 * Inspect file header magic bytes to confirm actual image format matches an
 * allowed raster type rather than trusting client-supplied filenames or headers alone.
 */
const detectImageExtension = (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
        return "png";
    }
    if (
        buffer[0] === 0x47 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x38
    ) {
        return "gif";
    }
    if (
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return "webp";
    }
    return null;
};

const saveLocalProfileImage = async (buffer, ext, req) => {
    const dir = path.join(__dirname, "..", "uploads", "profiles");
    await fs.mkdir(dir, { recursive: true });
    const fileName = `${crypto.randomUUID()}.${ext}`;
    await fs.writeFile(path.join(dir, fileName), buffer);
    return `${req.protocol}://${req.get("host")}/uploads/profiles/${fileName}`;
};

// Auth Routes
router.post("/register", authRateLimiter, registerUser);     // Register User
router.post("/login", authRateLimiter, loginUser);     // Login User
router.get("/profile", protect, getUserProfile);     // Get User Profile
router.patch("/profile", protect, authRateLimiter, updateUserProfile);
router.put("/profile", protect, authRateLimiter, updateUserProfile);

router.post(
    "/upload-image",
    authRateLimiter,
    upload.handleImageUpload("image"),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ message: "No file uploaded" });
            }

            const ext = detectImageExtension(req.file.buffer);
            if (!ext) {
                return res.status(400).json({
                    message: "Unsupported or corrupted image file. Upload JPG, PNG, WebP, or GIF.",
                });
            }

            // Convert buffer to base64 data URI
            const base64Image = `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`;

            try {
                const result = await cloudinary.uploader.upload(base64Image, {
                    folder: "ai_interviewer_profiles",
                });
                return res.status(200).json({ imageUrl: result.secure_url, storage: "cloudinary" });
            } catch (cloudinaryError) {
                console.warn(
                    "Cloudinary profile upload failed; attempting local fallback:",
                    cloudinaryError?.http_code || cloudinaryError?.message || "unknown error"
                );

                // On writable non-Vercel servers, fall back cleanly to local static /uploads/profiles
                if (process.env.VERCEL !== "1") {
                    const localUrl = await saveLocalProfileImage(req.file.buffer, ext, req);
                    return res.status(200).json({
                        imageUrl: localUrl,
                        storage: "local_fallback",
                    });
                }

                return res.status(500).json({
                    message: "Upload to Cloudinary failed",
                    error: cloudinaryError?.message || "Cloudinary upload rejected",
                });
            }
        } catch (error) {
            console.error("Profile image upload error:", error);
            return res.status(500).json({
                message: "Image upload failed",
                error: error.message,
            });
        }
    }
);

module.exports = router;
