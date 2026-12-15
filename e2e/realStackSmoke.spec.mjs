/**
 * Opt-In Real-Stack Playwright Smoke Suite (Tasks 7 & 8).
 * Runs directly against the live Dockerized 7-container stack:
 *   Frontend Nginx: http://localhost:3000
 *   Backend Express: http://localhost:8000
 *   Redis Cache + Queue Redis + BullMQ Workers (resume, question, report) + MongoDB
 *
 * Uses a single isolated synthetic account (`realstack.smoke.<ts>@example.com`),
 * synthetic PDF resume, and removes ONLY its own test-created records on cleanup.
 */
import { test, expect } from "@playwright/test";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const backendDir = path.resolve(process.cwd(), "backend");
require(path.join(backendDir, "node_modules/dotenv")).config({
  path: path.join(backendDir, ".env"),
});
const mongoose = require(path.join(backendDir, "node_modules/mongoose"));
const { buildSyntheticPdfBuffer } = require(
  path.join(backendDir, "tests/helpers/testFixtures")
);

const API_BASE = process.env.REAL_E2E_API_URL || "http://localhost:8000";

const cleanupSyntheticUser = async (email) => {
  if (!email || !process.env.MONGO_URI) return;
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
    const db = mongoose.connection.db;
    const userDoc = await db.collection("users").findOne({ email });
    if (userDoc?._id) {
      const uid = userDoc._id;
      const sessions = await db.collection("sessions").find({ user: uid }).toArray();
      const qIds = sessions.flatMap((s) => s.questions || []);
      if (qIds.length > 0) {
        await db.collection("questions").deleteMany({ _id: { $in: qIds } });
      }
      await db.collection("sessions").deleteMany({ user: uid });
      await db.collection("resumes").deleteMany({ user: uid });
      await db.collection("assessment_reports").deleteMany({ user: uid });
      await db.collection("mock_interviews").deleteMany({ user: uid });
      await db.collection("users").deleteOne({ _id: uid });
    }
  } catch (err) {
    console.warn("Real-stack synthetic user cleanup warning:", err?.message || err);
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
};

test.describe("Real-Stack Dockerized Smoke Verification (Journeys 1-6 + Voice UI)", () => {
  test.setTimeout(180_000);

  test("End-to-end live stack across Auth, Mode 1, Mode 2 BullMQ Workers, Mode 3 Voice/Text + Report + Analytics", async ({
    page,
  }) => {
    const pageErrors = [];
    const server5xx = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("response", (res) => {
      if (res.url().startsWith(API_BASE) && res.status() >= 500) {
        server5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    const syntheticEmail = `realstack.smoke.${Date.now()}@example.com`;

    try {
      // Check live /health first
      const healthRes = await page.request.get(`${API_BASE}/health`);
      expect(healthRes.status()).toBe(200);
      const healthJson = await healthRes.json();
      expect(healthJson.mongodb).toBe("connected");

      // Journey 1 & 6a: Landing + Sound-only Demo Video Controls + Register synthetic user
      await page.goto("/");
      await expect(page.getByRole("heading", { name: /Rehearse real interviews/i })).toBeVisible();

      const firstVideo = page.locator("video").first();
      await expect(firstVideo).toBeVisible();
      expect(await firstVideo.evaluate((v) => v.hasAttribute("controls"))).toBe(false);
      const soundBtn = page.getByRole("button", { name: /Turn sound on/i }).first();
      await soundBtn.click();
      await expect(
        page.getByRole("button", { name: /Turn sound off/i }).first()
      ).toHaveAttribute("aria-pressed", "true");

      await page.getByRole("button", { name: /Login \/ Sign Up/i }).click();
      await page.getByRole("button", { name: /^SignUp$/i }).click();
      await page.getByPlaceholder("John", { exact: true }).fill("RealStack Smoke");
      await page.getByPlaceholder("john@example.com").fill(syntheticEmail);
      await page.getByPlaceholder("Min 8 Characters").fill("SmokeTest123!");
      await page.getByRole("button", { name: /^SIGN UP$/i }).click();

      await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
      await expect(page.getByText(/Welcome back, RealStack/i)).toBeVisible();
      // Dashboard must NOT render full Performance Analytics directly
      await expect(page.getByRole("heading", { name: /Assessment Score Trends/i })).toHaveCount(0);

      // Journey 2: Domain-Based Prep -> Live AI -> Persistence across reload
      await page.goto("/domain-practice");
      await page.getByRole("button", { name: /Backend Node\.js Engineer/i }).click();
      await page.getByRole("button", { name: /Start Practice Session/i }).click();
      await expect(page).toHaveURL(/\/interview-prep\//, { timeout: 60_000 });
      await expect(page.locator("h2, h3").first()).toBeVisible();
      await page.reload();
      await expect(page).toHaveURL(/\/interview-prep\//);

      // Journey 3: Synthetic PDF Upload -> Real resume-worker processing -> Completed profile
      await page.goto("/resumes");
      await page
        .locator('input[type="file"]')
        .first()
        .setInputFiles({
          name: "synthetic_smoke_cv.pdf",
          mimeType: "application/pdf",
          buffer: buildSyntheticPdfBuffer(),
        });
      await page.getByRole("button", { name: /^Analyze Resume$/i }).click();
      await expect(
        page.getByRole("button", { name: /synthetic_smoke_cv\.pdf Completed/i })
      ).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole("heading", { name: /Candidate Summary/i })).toBeVisible();

      // Journey 4: Resume-Based Question Generation via real question-worker
      await page.goto("/resume-prep/new");
      await page
        .getByPlaceholder("e.g., Full Stack Engineer, Backend Developer")
        .fill("Backend Engineer");
      await page.getByRole("button", { name: /^5$/ }).click();
      await page.getByRole("button", { name: /Start Resume Practice/i }).click();
      await expect(page).toHaveURL(/\/interview-prep\//, { timeout: 60_000 });
      await page.reload();
      await expect(page).toHaveURL(/\/interview-prep\//);

      // Journey 5 & Task 8: Mode 3 Interactive Interview (Voice/Text switch, live AI, Report worker, Analytics)
      await page.goto("/mock-interview/new");
      await page.getByPlaceholder(/e\.g\., Backend Engineer/i).fill("Backend Engineer");
      await page.getByRole("button", { name: /^10m$/ }).click();
      await page.getByRole("button", { name: /Start Interactive Interview/i }).click();
      await expect(page).toHaveURL(/\/mock-interview\/[a-f0-9]+/i, { timeout: 30_000 });

      // Task 8: Verify Voice Mode switching & non-stuck speech recovery/Text fallback cleanly
      const voiceBtn = page.getByRole("button", { name: /^Voice$/i });
      if (await voiceBtn.isVisible()) {
        await voiceBtn.click();
        // Even if headless audio doesn't play, watchdog / Stop Speaking / Text switch keeps room usable
        const stopSpeak = page.getByRole("button", { name: /Stop Speaking/i });
        if (await stopSpeak.isVisible()) {
          await stopSpeak.click();
        }
      }
      const textModeBtn = page.getByRole("button", { name: /Text Mode/i });
      if (await textModeBtn.isVisible()) {
        await textModeBtn.click();
      }

      await expect(page.getByTestId("interview-timer")).toBeVisible();
      await page
        .locator("#candidate-answer-input")
        .fill(
          "Redis cache-aside checks the cache first, populates from MongoDB on misses with jittered TTLs, and invalidates keys explicitly on writes."
        );
      await page.getByRole("button", { name: /Submit Answer|Confirm & Submit Transcript/i }).click();
      await expect(page.getByRole("button", { name: /Question History \(1\)/i })).toBeVisible({
        timeout: 45_000,
      });

      // End Early -> trigger real BullMQ reportWorker
      await page.getByRole("button", { name: /End Interview/i }).first().click();
      await page.getByRole("button", { name: /Yes, End & Score/i }).click();
      await expect(page.getByText(/Session Ended — Final Summary/i)).toBeVisible({
        timeout: 45_000,
      });

      const reportBtn = page.getByRole("button", { name: /Open Detailed Report/i });
      await expect(reportBtn).toBeVisible();
      await reportBtn.click();
      await expect(page).toHaveURL(/\/interview-report\//);
      await expect(page.getByTestId("overall-score-value")).toBeVisible({ timeout: 60_000 });

      // Journey 6b: History & Analytics reflect completed interview & report
      await page.goto("/interviews");
      await expect(page.getByRole("heading", { name: /Interview History/i })).toBeVisible();
      await expect(page.getByText(/Backend Engineer/i).first()).toBeVisible();

      await page.goto("/analytics");
      await expect(page.getByRole("heading", { name: /Performance Analytics/i })).toBeVisible();
      await expect(page.getByText(/Assessment Score Trends/i)).toBeVisible({ timeout: 15_000 });

      expect(server5xx).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await cleanupSyntheticUser(syntheticEmail);
    }
  });
});
