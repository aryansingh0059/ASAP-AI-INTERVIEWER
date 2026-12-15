import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";

const rootDir = path.resolve(process.cwd());
const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const STRICT =
  process.argv.includes("--strict") ||
  String(process.env.CI_STRICT_INTEGRATION || "").toLowerCase() === "true";
const ENFORCE_AUDIT_POLICY =
  process.argv.includes("--ci-policy") ||
  String(process.env.CI_ENFORCE_AUDIT_POLICY || "").toLowerCase() === "true";

const stages = [
  { name: "backend-unit", cmd: npmCmd, args: ["--prefix", "backend", "run", "test:unit"] },
  {
    name: "backend-integration",
    cmd: npmCmd,
    args: ["--prefix", "backend", "run", "test:integration"],
    checkSkips: true,
  },
  {
    name: "backend-regression",
    cmd: npmCmd,
    args: ["--prefix", "backend", "run", "test:regression"],
    checkSkips: true,
  },
  { name: "frontend-tests", cmd: npmCmd, args: ["--prefix", "frontend/interview-prep-ai", "test"] },
  { name: "frontend-lint", cmd: npmCmd, args: ["--prefix", "frontend/interview-prep-ai", "run", "lint"] },
  { name: "frontend-build", cmd: npmCmd, args: ["--prefix", "frontend/interview-prep-ai", "run", "build"] },
  {
    name: "security-scan",
    cmd: process.execPath,
    args: ENFORCE_AUDIT_POLICY
      ? ["scripts/security-audit.mjs", "--ci-policy"]
      : ["scripts/security-audit.mjs"],
  },
];

const results = [];
let overallFailed = false;

for (const stage of stages) {
  const start = Date.now();
  const proc = spawnSync(stage.cmd, stage.args, {
    cwd: rootDir,
    encoding: "utf8",
    shell: process.platform === "win32" && stage.cmd.endsWith(".cmd"),
    env: {
      ...process.env,
      RUN_LIVE_AI_TESTS: "false",
      CI: "true",
      REQUIRE_REDIS_INTEGRATION: STRICT ? "true" : "false",
    },
  });

  if (proc.stdout) process.stdout.write(proc.stdout);
  if (proc.stderr) process.stderr.write(proc.stderr);

  const combinedOut = `${proc.stdout || ""}\n${proc.stderr || ""}`;
  const skipMatches = [...combinedOut.matchAll(/ℹ skipped (\d+)/g)];
  const skippedCount = skipMatches.reduce((acc, m) => acc + Number(m[1] || 0), 0);

  const exitCode = proc.status ?? 1;
  const failedByStrictSkip = STRICT && stage.checkSkips && skippedCount > 0;
  const passed = exitCode === 0 && !failedByStrictSkip;

  if (!passed) overallFailed = true;

  results.push({
    name: stage.name,
    status: passed ? "passed" : "failed",
    skipped: skippedCount,
    durationSec: Number(((Date.now() - start) / 1000).toFixed(2)),
    ...(passed
      ? {}
      : {
          exitCode: exitCode || 1,
          ...(failedByStrictSkip
            ? { reason: `${skippedCount} mandatory integration test(s) skipped under --strict` }
            : {}),
        }),
  });
}

const reportsDir = path.join(rootDir, "reports");
fs.mkdirSync(reportsDir, { recursive: true });

const testCasesXml = results
  .map((r) =>
    r.status === "passed"
      ? `  <testcase classname="ci.pipeline" name="${r.name}" time="${r.durationSec}"/>`
      : `  <testcase classname="ci.pipeline" name="${r.name}" time="${r.durationSec}"><failure message="${
          r.reason || `Stage ${r.name} exited with code ${r.exitCode}`
        }"/></testcase>`
  )
  .join("\n");

const failures = results.filter((r) => r.status === "failed").length;
const totalSkipped = results.reduce((s, r) => s + (r.skipped || 0), 0);
const totalTime = results.reduce((s, r) => s + r.durationSec, 0).toFixed(2);
const junitXml = `<?xml version="1.0" encoding="UTF-8"?>
<testsuite name="ASAP-AI-Interviewer-CI" tests="${results.length}" failures="${failures}" errors="0" skipped="${totalSkipped}" time="${totalTime}">
${testCasesXml}
</testsuite>
`;

fs.writeFileSync(path.join(reportsDir, "ci-junit.xml"), junitXml);
fs.writeFileSync(
  path.join(reportsDir, "ci-summary.json"),
  JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      strictMode: STRICT,
      overallFailed,
      stages: results,
    },
    null,
    2
  )
);

console.log(`\n=== CI Summary (strict=${STRICT}) ===`);
console.table(results);

if (overallFailed) {
  process.exit(1);
}
