import { test, expect } from "@playwright/test";

const signUpForVisual = async (page, suffix) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Login \/ Sign Up/i }).click();
  await page.getByRole("button", { name: /^SignUp$/i }).click();
  await page.getByPlaceholder("John", { exact: true }).fill("Visual Baseline");
  await page.getByPlaceholder("john@example.com").fill(`visual.${suffix}@example.com`);
  await page.getByPlaceholder("Min 8 Characters").fill("StrongPass123!");
  await page.getByRole("button", { name: /^SIGN UP$/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
};

test.describe("Visual Regression Baseline Suite (Desktop, Tablet, Mobile)", () => {
  test("Landing Page visual snapshots (Desktop 1440x900 & Mobile 390x844)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Rehearse real interviews/i })).toBeVisible();
    await page.evaluate(() => document.fonts?.ready);
    await expect(page).toHaveScreenshot("landing-desktop.png", {
      animations: "disabled",
      mask: [page.locator("video")],
      maxDiffPixelRatio: 0.03,
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page).toHaveScreenshot("landing-mobile.png", {
      animations: "disabled",
      mask: [page.locator("video")],
      maxDiffPixelRatio: 0.03,
    });
  });

  test("Authenticated Workspace visual snapshots (Overview, Mock Setup, Analytics)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signUpForVisual(page, Date.now());

    await page.evaluate(() => document.fonts?.ready);
    await expect(page).toHaveScreenshot("dashboard-desktop.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.03,
    });

    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page).toHaveScreenshot("dashboard-tablet.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.03,
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/mock-interview/new");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveScreenshot("mock-setup-desktop.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.03,
    });
  });
});
