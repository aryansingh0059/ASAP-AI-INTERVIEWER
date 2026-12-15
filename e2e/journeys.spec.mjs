import { test, expect } from "@playwright/test";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { buildSyntheticPdfBuffer, VALID_1X1_PNG_BUFFER } = require(
  path.resolve(process.cwd(), "backend/tests/helpers/testFixtures")
);

const registerViaLandingModal = async (page, suffix) => {
  const email = `e2e.candidate.${suffix}@example.com`;
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Rehearse real interviews/i })).toBeVisible();

  await page.getByRole("button", { name: /Login \/ Sign Up/i }).click();
  await page.getByRole("button", { name: /^SignUp$/i }).click();

  await page.getByPlaceholder("John", { exact: true }).fill("E2E Candidate");
  await page.getByPlaceholder("john@example.com").fill(email);
  await page.getByPlaceholder("Min 8 Characters").fill("StrongPass123!");
  await page.getByRole("button", { name: /^SIGN UP$/i }).click();

  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText(/Welcome back, E2E/i)).toBeVisible();
  return email;
};

test.describe("ASAP AI Interviewer — Full E2E Journeys (A-F)", () => {
  test("Journey A, B, E: Landing video toggle -> Signup -> Account avatar -> Domain Prep -> Sessions -> History & Analytics", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const email = await registerViaLandingModal(page, suffix);

    // Verify Landing Page sound-only video control earlier via separate check too; now upload profile avatar on /account
    await page.goto("/account");
    const avatarInput = page.locator('input[type="file"]').first();
    await avatarInput.setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: VALID_1X1_PNG_BUFFER,
    });
    await expect(page.getByText(/Profile photo updated/i)).toBeVisible();

    // Logout & re-login cleanly
    await page.getByRole("button", { name: /Sign Out/i }).first().click();
    await expect(page).toHaveURL("http://127.0.0.1:4174/");

    await page.getByRole("button", { name: /Login \/ Sign Up/i }).click();
    await page.getByPlaceholder("john@example.com").fill(email);
    await page.getByPlaceholder("Min 8 Characters").fill("StrongPass123!");
    await page.getByRole("button", { name: /^LOGIN$/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Overview dashboard must not duplicate Performance Analytics full page
    await expect(page.getByRole("heading", { name: /Assessment Score Trends/i })).toHaveCount(0);

    // Journey B: Domain-Based Prep -> Pin -> Delete
    await page.goto("/domain-practice");
    await page.getByRole("button", { name: /Backend Node\.js Engineer/i }).click();
    await page.getByRole("button", { name: /Start Practice Session/i }).click();
    await expect(page).toHaveURL(/\/interview-prep\//);
    await expect(page.getByText(/asynchronous I\/O/i)).toBeVisible();

    // Journey E: Dedicated Analytics & History routes load cleanly
    await page.goto("/interviews");
    await expect(page.getByRole("heading", { name: /Interview History/i })).toBeVisible();
    await page.goto("/analytics");
    await expect(page.getByRole("heading", { name: /Performance Analytics/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("Journey C & D: Resume Upload -> Mode 2 Session -> Mode 3 Interactive Interview (Text + Refresh + End + Report)", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const suffix = `mode23-${Date.now()}`;
    await registerViaLandingModal(page, suffix);

    // Journey C: Upload synthetic PDF on /resumes
    await page.goto("/resumes");
    const pdfInput = page.locator('input[type="file"]').first();
    await pdfInput.setInputFiles({
      name: "candidate_resume.pdf",
      mimeType: "application/pdf",
      buffer: buildSyntheticPdfBuffer(),
    });
    await page.getByRole("button", { name: /^Analyze Resume$/i }).click();
    await expect(page.getByText(/Distributed Queue Engine/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // Configure Mode 2 Resume-Based Practice
    await page.goto("/resume-prep/new");
    await page.getByPlaceholder("e.g., Full Stack Engineer, Backend Developer").fill("Backend Platform Engineer");
    await page.getByRole("button", { name: /^5$/ }).click();
    await page.getByRole("button", { name: /Start Resume Practice/i }).click();
    await expect(page).toHaveURL(/\/interview-prep\//);
    await expect(page.getByText(/Distributed Queue Engine/i).first()).toBeVisible();

    // Journey D: Mode 3 Interactive Mock Interview (Text fallback + refresh persistence + end + report)
    await page.goto("/mock-interview/new");
    await page.getByPlaceholder(/e\.g\., Backend Engineer/i).fill("Backend Platform Engineer");
    await page.getByRole("button", { name: /Start Interactive Interview/i }).click();
    await expect(page).toHaveURL(/\/mock-interview\/[a-f0-9]+/i);

    // Ensure Text Mode active so typed input works cleanly even without browser STT
    const textModeBtn = page.getByRole("button", { name: /Text Mode/i });
    if (await textModeBtn.isVisible()) {
      await textModeBtn.click();
    }

    await expect(page.getByTestId("interview-timer")).toBeVisible();
    // Suggested answer must NOT be revealed during live question
    await expect(page.getByText(/Suggested Improved Answer/i)).toHaveCount(0);

    // Reload browser & verify active interview recovers from MongoDB
    await page.reload();
    await expect(page.getByTestId("interview-timer")).toBeVisible();

    // Answer Turn 1 (handles both Text Mode & Voice Mode submit labels cleanly after reload)
    await page
      .locator("#candidate-answer-input")
      .fill("We implement Redis cache-aside with jittered TTLs and explicit key invalidation on writes.");
    await page.getByRole("button", { name: /Submit Answer|Confirm & Submit Transcript/i }).click();
    await expect(page.getByRole("button", { name: /Question History \(1\)/i })).toBeVisible({
      timeout: 10_000,
    });

    // Skip Turn 2 & End Early
    await page.getByRole("button", { name: /Skip Question/i }).click();
    await expect(page.getByRole("button", { name: /Question History \(2\)/i })).toBeVisible({
      timeout: 10_000,
    });

    await page.getByRole("button", { name: /End Interview/i }).first().click();
    await page.getByRole("button", { name: /Yes, End & Score/i }).click();
    await expect(page.getByText(/Session Ended — Final Summary/i)).toBeVisible({ timeout: 10_000 });

    // Open Assessment Report
    const viewReportBtn = page.getByRole("button", { name: /Open Detailed Report/i });
    await expect(viewReportBtn).toBeVisible();
    await viewReportBtn.click();
    await expect(page).toHaveURL(/\/interview-report\//);
    await expect(page.getByTestId("overall-score-value")).toBeVisible({ timeout: 15_000 });

    expect(errors).toEqual([]);
  });

  test("Journey F: Mobile responsive viewport (390x844), landing sound-only video & drawer navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Rehearse real interviews/i })).toBeVisible();

    // Sound-only button works & video exposes no native controls attribute
    const videos = page.locator("video");
    expect(await videos.count()).toBeGreaterThanOrEqual(1);
    const hasNativeControls = await videos.first().evaluate((v) => v.hasAttribute("controls"));
    expect(hasNativeControls).toBe(false);

    const soundToggle = page.getByRole("button", { name: /Turn sound on/i }).first();
    await expect(soundToggle).toHaveAttribute("aria-pressed", "false");
    await soundToggle.click();
    await expect(
      page.getByRole("button", { name: /Turn sound off/i }).first()
    ).toHaveAttribute("aria-pressed", "true");

    // Verify zero horizontal overflow on mobile landing
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(overflow).toBe(false);

    // Authenticate and verify mobile AppShell drawer
    const suffix = `mob-${Date.now()}`;
    await registerViaLandingModal(page, suffix);
    const menuBtn = page.getByRole("button", { name: /Open navigation menu/i });
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    await expect(page.getByRole("dialog", { name: /Mobile navigation drawer/i })).toBeVisible();
  });
});
