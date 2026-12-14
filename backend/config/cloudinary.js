const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");

const resolveCloudinaryCredentials = () => {
  let cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  let apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
  let apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();

  if ((!cloudName || !apiKey || !apiSecret) && process.env.CLOUDINARY_URL) {
    try {
      const parsed = new URL(process.env.CLOUDINARY_URL.trim());
      if (parsed.protocol === "cloudinary:") {
        cloudName = cloudName || parsed.hostname;
        apiKey = apiKey || decodeURIComponent(parsed.username || "");
        apiSecret = apiSecret || decodeURIComponent(parsed.password || "");
      }
    } catch {
      // Ignore malformed CLOUDINARY_URL and rely on explicit vars if provided
    }
  }

  return { cloudName, apiKey, apiSecret };
};

const { cloudName, apiKey, apiSecret } = resolveCloudinaryCredentials();

// Configure Cloudinary with Environment Variables
cloudinary.config({
  cloud_name: cloudName,
  api_key: apiKey,
  api_secret: apiSecret,
  secure: true,
  timeout: 60000,
});

console.log("Cloudinary Initialized for Cloud:", cloudName || undefined);

// Set up Cloudinary Storage for Multer
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: "ai_interviewer_profiles", // Folder name in Cloudinary
    allowedFormats: ["jpg", "jpeg", "png", "webp", "gif"],
  },
});

module.exports = { cloudinary, storage };
