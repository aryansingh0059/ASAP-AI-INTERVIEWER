const { defineConfig } = require("@playwright/test");
const path = require("path");

const frontendDir = path.join(__dirname, "frontend", "interview-prep-ai");

module.exports = defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.(js|mjs)$/,
  timeout: 45_000,
  expect: {
    timeout: 8_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ["list"],
    ["junit", { outputFile: "reports/playwright-junit.xml" }],
    ["html", { outputFolder: "reports/playwright-html", open: "never" }],
  ],
  use: {
    baseURL: process.env.REAL_E2E_BASE_URL || "http://127.0.0.1:4174",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  ...(process.env.PW_EXTERNAL_SERVERS === "1"
    ? {}
    : {
        webServer: [
          {
            command: "node e2e/helpers/mockAppServer.mjs",
            url: "http://127.0.0.1:8002/health",
            reuseExistingServer: false,
            timeout: 30_000,
          },
          {
            command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4174 --strictPort",
            cwd: frontendDir,
            url: "http://127.0.0.1:4174",
            reuseExistingServer: false,
            timeout: 30_000,
            env: {
              ...process.env,
              VITE_API_URL: "http://127.0.0.1:8002",
            },
          },
        ],
      }),
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
});
