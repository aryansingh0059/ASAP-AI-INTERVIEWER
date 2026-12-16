const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// Generate JWT Token
const generateToken = (userId) => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is missing from environment variables");
    }
    return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
    try {
        const { name, email, password, profileImageUrl } = req.body || {};

        if (
            typeof name !== "string" ||
            !name.trim() ||
            typeof email !== "string" ||
            !email.trim() ||
            typeof password !== "string" ||
            !password
        ) {
            return res.status(400).json({ message: "Name, email, and password are required." });
        }

        const normalizedEmail = email.trim();
        const trimmedName = name.trim();

        // Check if user already exists
        const userExists = await User.findOne({ email: normalizedEmail });
        if(userExists){
            return res.status(400).json({ message: "User already exists" });
        }

        // Hash Password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Create new user
        const user = await User.create({
            name: trimmedName,
            email: normalizedEmail,
            password: hashedPassword,
            profileImageUrl,
        });

        // Return user data with JWT
        res.status(201).json({
            _id: user._id,
            name: user.name,
            email: user.email,
            profileImageUrl: user.profileImageUrl,
            token: generateToken(user._id),
        });
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
            return res.status(400).json({ message: "Valid email and password are required." });
        }

        const user = await User.findOne({ email: email.trim() });
        if(!user){
            return res.status(401).json({ message: "Invalid email or password" });
        }

        // Compare password
        const isMatch = await bcrypt.compare(password, user.password);
        if(!isMatch){
            return res.status(401).json({ message: "Invalid email or password" });
        } 

        // Return user data with JWT
        res.json({
            _id: user._id,
            name: user.name,
            email: user.email,
            profileImageUrl: user.profileImageUrl,
            token: generateToken(user._id)
        });
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }

};

// @desc    Get user profile
// @route   GET /api/auth/profile
// @access  Private (Requires JWT)
const getUserProfile = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(404).json({ message: "User not found" });
        }
        const user = await User.findById(req.user._id).select("-password");
        if(!user){
            return res.status(404).json({ message: "User not found"});
        }
        res.json(user);
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

const isAllowedProfileImageUrl = (value) => {
    if (value === null || value === "") return true;
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    if (!trimmed) return true;
    if (trimmed.length > 2048) return false;
    return /^https?:\/\/.+/i.test(trimmed) || /^\/uploads\/.+/i.test(trimmed);
};

// @desc    Update authenticated user profile (name / profileImageUrl)
// @route   PATCH /api/auth/profile
// @access  Private (Requires JWT)
const updateUserProfile = async (req, res) => {
    try {
        if (!req.user?._id) {
            return res.status(401).json({ message: "Not authorized" });
        }

        const updates = {};

        if (Object.prototype.hasOwnProperty.call(req.body || {}, "name")) {
            const trimmedName = typeof req.body.name === "string" ? req.body.name.trim() : "";
            if (!trimmedName || trimmedName.length > 100) {
                return res.status(400).json({ message: "Name must be between 1 and 100 characters." });
            }
            updates.name = trimmedName;
        }

        if (Object.prototype.hasOwnProperty.call(req.body || {}, "profileImageUrl")) {
            const rawUrl = req.body.profileImageUrl;
            if (!isAllowedProfileImageUrl(rawUrl)) {
                return res.status(400).json({ message: "Invalid profile image URL." });
            }
            updates.profileImageUrl = typeof rawUrl === "string" ? rawUrl.trim() : "";
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ message: "No valid profile fields provided." });
        }

        const updatedUser = await User.findByIdAndUpdate(
            req.user._id,
            { $set: updates },
            { returnDocument: "after" }
        ).select("-password");

        if (!updatedUser) {
            return res.status(404).json({ message: "User not found" });
        }

        res.json(updatedUser);
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

module.exports = { registerUser, loginUser, getUserProfile, updateUserProfile };