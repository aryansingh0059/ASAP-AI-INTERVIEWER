import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const rootDir = path.resolve(process.cwd());
const backendDir = path.join(rootDir, "backend");
const frontendDir = path.join(rootDir, "frontend", "interview-prep-ai");
const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
const summaryOut = path.join(rootDir, "reports", "coverage", "coverage-summary.json");

console.log("[Coverage] Running backend test suite with Node native coverage...");
const backendCovOut = execFileSync(
  npmCmd,
  ["run", "test:coverage"],
  { cwd: backendDir, encoding: "utf8", shell: process.platform === "win32" }
);
console.log(backendCovOut);

console.log("[Coverage] Running frontend Vitest coverage...");
execFileSync(npmCmd, ["run", "test:coverage"], {
  cwd: frontendDir,
  stdio: "inherit",
  shell: process.platform === "win32",
});

// Parse backend summary table from Node test runner stdout
const backendAllFilesMatch = backendCovOut.match(
  /all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/i
);

const frontendSummaryFile = path.join(
  rootDir,
  "reports",
  "coverage",
  "frontend",
  "coverage-summary.json"
);
let frontendTotals = null;
if (fs.existsSync(frontendSummaryFile)) {
  const parsed = JSON.parse(fs.readFileSync(frontendSummaryFile, "utf8"));
  frontendTotals = parsed.total || null;
}

const summary = {
  timestamp: new Date().toISOString(),
  backend: backendAllFilesMatch
    ? {
        linePct: Number(backendAllFilesMatch[1]),
        branchPct: Number(backendAllFilesMatch[2]),
        funcsPct: Number(backendAllFilesMatch[3]),
      }
    : { rawNote: "See test runner output" },
  frontend: frontendTotals
    ? {
        linesPct: frontendTotals.lines?.pct,
        statementsPct: frontendTotals.statements?.pct,
        functionsPct: frontendTotals.functions?.pct,
        branchesPct: frontendTotals.branches?.pct,
      }
    : { note: "Add 'json-summary' reporter to vitest.config.js or inspect lcov/html" },
};

fs.mkdirSync(path.dirname(summaryOut), { recursive: true });
fs.writeFileSync(summaryOut, JSON.stringify(summary, null, 2));
console.log("[Coverage Summary]", JSON.stringify(summary, null, 2));
