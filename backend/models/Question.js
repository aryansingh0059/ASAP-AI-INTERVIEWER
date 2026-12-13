const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema({
    session: { type: mongoose.Schema.Types.ObjectId, ref: "Session" },
    question: String,
    answer: String,
    note: String,
    isPinned: { type: Boolean, default: false },
    category: { type: String, trim: true, default: "Technical" },
    difficulty: { type: String, trim: true, default: "" },
    resumeSection: { type: String, trim: true, default: "" },
    evidence: { type: String, trim: true, default: "" },
    isResumeGrounded: { type: Boolean, default: false },
    explanation: { type: String, trim: true, default: "" },
    followUpQuestions: { type: [String], default: [] },
}, { timestamps: true });

module.exports = mongoose.model("Question", questionSchema);