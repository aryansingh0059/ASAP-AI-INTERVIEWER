import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const authenticateFreshUser = async (page, suffix) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Login \/ Sign Up/i }).click();
  await page.getByRole("button", { name: /^SignUp$/i }).click();
  await page.getByPlaceholder("John", { exact: true }).fill("A11y Tester");
  await page.getByPlaceholder("john@example.com").fill(`a11y.${suffix}@example.com`);
  await page.getByPlaceholder("Min 8 Characters").fill("StrongPass123!");
  await page.getByRole("button", { name: /^SIGN UP$/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
};

const assertNoCriticalOrSeriousViolations = async (page, label) => {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const severe = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious"
  );
  expect(
    severe,
    `Critical/Serious axe violations on ${label}: ${JSON.stringify(
      severe.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
      null,
      2
    )}`
  ).toEqual([]);
};

test.describe("Browser Accessibility (axe-core WCAG 2.1 AA) & Layout Checks", () => {
  test("Public routes (/ and /contact) have zero serious/critical axe violations and no mobile overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Rehearse real interviews/i })).toBeVisible();
    await assertNoCriticalOrSeriousViolations(page, "Landing (Desktop)");

    await page.goto("/contact");
    await assertNoCriticalOrSeriousViolations(page, "Contact (Desktop)");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(overflow).toBe(false);
  });

  test("Authenticated workspace routes pass WCAG 2.1 AA serious/critical checks and keyboard navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await authenticateFreshUser(page, Date.now());

    const routes = [
      "/dashboard",
      "/domain-practice",
      "/resumes",
      "/mock-interview/new",
      "/analytics",
      "/interviews",
      "/account",
    ];

    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await assertNoCriticalOrSeriousViolations(page, route);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(overflow, `Horizontal overflow detected on ${route}`).toBe(false);
    }

    // Verify keyboard Tab focus moves cleanly to interactive elements
    await page.goto("/dashboard");
    await expect(page.getByText(/Welcome back/i)).toBeVisible();
    await page.keyboard.press("Tab");
    const activeTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(["A", "BUTTON", "INPUT"]).toContain(activeTag);
  });
});
