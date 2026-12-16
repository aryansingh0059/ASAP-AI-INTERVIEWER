const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const SCRIPT_PATH = path.resolve(__dirname, "../../../scripts/trivy-policy-check.mjs");
const ALLOWLIST_SRC = path.resolve(__dirname, "../../../jenkins/security-allowlist.json");

const runGate = (cwd, args) =>
  spawnSync(process.execPath, [SCRIPT_PATH, ...args], {
    cwd,
    encoding: "utf8",
  });

const setupSandboxDir = (allowlistOverride = null) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asap-trivy-gate-"));
  fs.mkdirSync(path.join(dir, "jenkins"), { recursive: true });
  fs.mkdirSync(path.join(dir, "reports"), { recursive: true });
  const baseAllowlist = JSON.parse(fs.readFileSync(ALLOWLIST_SRC, "utf8"));
  const finalAllowlist = allowlistOverride ? { ...baseAllowlist, ...allowlistOverride } : baseAllowlist;
  fs.writeFileSync(path.join(dir, "jenkins", "security-allowlist.json"), JSON.stringify(finalAllowlist, null, 2));
  return dir;
};

test("trivy-policy-check fails non-zero when an unapproved unfixed CRITICAL finding is present", () => {
  const dir = setupSandboxDir({ userApprovedForPublish: false, approvedTrivyCves: {} });
  try {
    fs.writeFileSync(
      path.join(dir, "reports", "fixable.json"),
      JSON.stringify({ ArtifactName: "backend:test", Results: [] })
    );
    fs.writeFileSync(
      path.join(dir, "reports", "unfixed.json"),
      JSON.stringify({
        ArtifactName: "backend:test",
        Results: [
          {
            Target: "backend:test (debian 13.8)",
            Type: "debian",
            Vulnerabilities: [
              {
                VulnerabilityID: "CVE-2099-99999",
                PkgName: "openssl",
                InstalledVersion: "3.0.0",
                FixedVersion: "",
                Severity: "CRITICAL",
              },
            ],
          },
        ],
      })
    );

    const res = runGate(dir, [
      "--scope",
      "image",
      "--out",
      "reports/summary.json",
      "--unfixed",
      "reports/unfixed.json",
      "reports/fixable.json",
    ]);

    assert.notEqual(res.status, 0);
    const summary = JSON.parse(fs.readFileSync(path.join(dir, "reports", "summary.json"), "utf8"));
    assert.equal(summary.policyPassed, false);
    assert.equal(summary.unfixedExcludedByGate.unfixedCritical, 1);
    assert.equal(summary.unfixedExcludedByGate.unfixedCriticalUnapproved, 1);
    assert.equal(summary.unfixedExcludedByGate.unfixedCriticalUnapprovedList[0].id, "CVE-2099-99999");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("trivy-policy-check passes when only unfixed HIGH findings exist and keeps publishAuthorized=false", () => {
  const dir = setupSandboxDir({ userApprovedForPublish: false, approvedTrivyCves: {} });
  try {
    fs.writeFileSync(
      path.join(dir, "reports", "fixable.json"),
      JSON.stringify({ ArtifactName: "backend:test", Results: [] })
    );
    fs.writeFileSync(
      path.join(dir, "reports", "unfixed.json"),
      JSON.stringify({
        ArtifactName: "backend:test",
        Results: [
          {
            Target: "backend:test (debian 13.8)",
            Type: "debian",
            Vulnerabilities: [
              {
                VulnerabilityID: "CVE-2026-76642",
                PkgName: "util-linux",
                InstalledVersion: "2.41.5",
                FixedVersion: "",
                Severity: "HIGH",
              },
            ],
          },
        ],
      })
    );
    fs.writeFileSync(
      path.join(dir, "reports", "security-report.json"),
      JSON.stringify({ passed: true, npmAudit: { backend: { vulnerabilities: { total: 0 } }, frontend: { vulnerabilities: { total: 3 } } }, auditPolicy: { matchedExceptionsCount: 0, unapprovedHighOrCritical: [] } })
    );
    fs.writeFileSync(
      path.join(dir, "reports", "trivy-fs-policy-summary.json"),
      JSON.stringify({ policyPassed: true, totalRawHighCritical: 0, uniqueCveIds: [], secretsCount: 0, unfixedExcludedByGate: { additionalUnfixedCount: 0 } })
    );

    const imgRes = runGate(dir, [
      "--scope",
      "image",
      "--out",
      "reports/trivy-image-policy-summary.json",
      "--unfixed",
      "reports/unfixed.json",
      "reports/fixable.json",
    ]);
    assert.equal(imgRes.status, 0);

    const imgSummary = JSON.parse(fs.readFileSync(path.join(dir, "reports", "trivy-image-policy-summary.json"), "utf8"));
    assert.equal(imgSummary.policyPassed, true);
    assert.equal(imgSummary.unfixedExcludedByGate.unfixedHigh, 1);
    assert.equal(imgSummary.unfixedExcludedByGate.unfixedCriticalUnapproved, 0);

    const combRes = runGate(dir, ["--combine", "--out", "reports/combined.json"]);
    assert.equal(combRes.status, 0);
    const combined = JSON.parse(fs.readFileSync(path.join(dir, "reports", "combined.json"), "utf8"));
    assert.equal(combined.publishAuthorized, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("trivy-policy-check fails non-zero when a secret or expired allowlist is detected", () => {
  const dir = setupSandboxDir({ userApprovedForPublish: false, approvedTrivyCves: {} });
  try {
    fs.writeFileSync(
      path.join(dir, "reports", "secrets.json"),
      JSON.stringify({
        ArtifactName: ".",
        Results: [
          {
            Target: "backend/leaked.txt",
            Type: "secret",
            Secrets: [{ RuleID: "generic-api-key", Title: "Generic Secret", StartLine: 1 }],
          },
        ],
      })
    );

    const res = runGate(dir, ["--scope", "fs", "--out", "reports/summary.json", "reports/secrets.json"]);
    assert.notEqual(res.status, 0);
    const summary = JSON.parse(fs.readFileSync(path.join(dir, "reports", "summary.json"), "utf8"));
    assert.equal(summary.secretsCount, 1);
    assert.equal(summary.policyPassed, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Jenkinsfile Stage 10 publish guard verifies main refs, remote origin/main SHA, and rejects feature/PR/conflicting metadata", () => {
  const jenkinsfilePath = path.resolve(__dirname, "../../../Jenkinsfile");
  const jf = fs.readFileSync(jenkinsfilePath, "utf8");

  assert.match(jf, /def\s+scmVars\s*=\s*checkout\s+scm/);
  assert.match(jf, /env\.SCM_GIT_BRANCH\s*=/);
  assert.match(jf, /name:\s*'PUBLISH_IMAGES'[\s\S]*?defaultValue:\s*false/);
  assert.match(jf, /credentialsId:\s*'dockerhub-credentials'/);

  const guardScriptPath = path.resolve(
    __dirname,
    "../../../scripts/verify-publish-target.cjs"
  );

  assert.ok(
    fs.existsSync(guardScriptPath),
    "Expected standalone publishing guard script"
  );

  assert.ok(
    jf.includes("node scripts/verify-publish-target.cjs"),
    "Expected Jenkinsfile to invoke the publishing guard"
  );

  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), "asap-jf-guard-"));
  const workDir = path.join(baseDir, "work");
  const binDir = path.join(baseDir, "bin");
  const EXPECTED_URL = "https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git";

  const git = (cwd, args, extraEnv = {}) =>
    spawnSync("git", args, {
      cwd,
      encoding: "utf8",
      env: { ...process.env, ...extraEnv },
    });
  const mustGit = (cwd, args, extraEnv = {}) => {
    const out = git(cwd, args, extraEnv);
    assert.equal(out.status, 0, `git ${args.join(" ")} failed: ${out.stderr}`);
    return out;
  };

  try {
    fs.mkdirSync(binDir, { recursive: true });
    mustGit(baseDir, ["init", "-b", "main", workDir]);
    mustGit(workDir, ["config", "user.email", "ci@example.com"]);
    mustGit(workDir, ["config", "user.name", "CI"]);

    fs.writeFileSync(path.join(workDir, "README.md"), "init\n");
    mustGit(workDir, ["add", "README.md"]);
    mustGit(workDir, ["commit", "-m", "init"]);
    const mainSha = mustGit(workDir, ["rev-parse", "HEAD"]).stdout.trim();

    fs.writeFileSync(path.join(workDir, "README.md"), "next\n");
    mustGit(workDir, ["add", "README.md"]);
    mustGit(workDir, ["commit", "-m", "next"]);
    const newerSha = mustGit(workDir, ["rev-parse", "HEAD"]).stdout.trim();
    mustGit(workDir, ["checkout", mainSha]);

    // Test-only Node preload hook so `execFileSync('git', ...)` resolves remote URL and ls-remote offline
    const preloadJs = path.join(binDir, "git-preload.cjs");
    fs.writeFileSync(
      preloadJs,
      [
        'const cp = require("child_process");',
        "const origExecFileSync = cp.execFileSync;",
        "cp.execFileSync = function (file, args, opts) {",
        '  if (file === "git" && Array.isArray(args)) {',
        '    if (args[0] === "remote" && args[1] === "get-url" && args[2] === "origin") {',
        '      return (process.env.TEST_ORIGIN_URL || "") + "\\n";',
        "    }",
        '    if (args[0] === "ls-remote" && args.includes("refs/heads/main")) {',
        '      return (process.env.TEST_REMOTE_MAIN_SHA || "") + "\\trefs/heads/main\\n";',
        "    }",
        "  }",
        "  return origExecFileSync.call(this, file, args, opts);",
        "};",
      ].join("\n")
    );

    const runGuard = (extraEnv) => {
      const cleanEnv = { ...process.env };
      delete cleanEnv.CHANGE_ID;
      delete cleanEnv.CHANGE_BRANCH;
      delete cleanEnv.CHANGE_TARGET;
      delete cleanEnv.BRANCH_NAME;
      delete cleanEnv.GIT_BRANCH;
      delete cleanEnv.SCM_GIT_BRANCH;
      delete cleanEnv.SCM_GIT_COMMIT;
      delete cleanEnv.SCM_GIT_URL;
      delete cleanEnv.GIT_SHA;

      return spawnSync(process.execPath, ["-r", preloadJs, guardScriptPath], {
        cwd: workDir,
        encoding: "utf8",
        env: {
          ...cleanEnv,
          TEST_ORIGIN_URL: EXPECTED_URL,
          TEST_REMOTE_MAIN_SHA: mainSha,
          ...extraEnv,
        },
      });
    };

    // 1. All four verified main branch references succeed
    for (const ref of ["main", "origin/main", "refs/heads/main", "refs/remotes/origin/main"]) {
      const okRes = runGuard({
        SCM_GIT_BRANCH: ref,
        GIT_BRANCH: ref,
        SCM_GIT_COMMIT: mainSha,
        GIT_SHA: mainSha,
        SCM_GIT_URL: EXPECTED_URL,
      });
      assert.equal(okRes.status, 0, `Expected ${ref} to pass: ${okRes.stderr}`);
      assert.match(okRes.stdout, /\[publish-guard\] Verified main publish target:/);
    }

    // 2. Rejects feature branch
    const featRes = runGuard({ SCM_GIT_BRANCH: "origin/feature/security-test", GIT_SHA: mainSha });
    assert.notEqual(featRes.status, 0);

    // 3. Rejects pull request build even with main branch var
    const prRes = runGuard({ SCM_GIT_BRANCH: "origin/main", CHANGE_ID: "42", GIT_SHA: mainSha });
    assert.notEqual(prRes.status, 0);

    // 4. Rejects missing branch metadata (no hardcoded fallback)
    const emptyRes = runGuard({ GIT_SHA: mainSha });
    assert.notEqual(emptyRes.status, 0);

    // 5. Rejects conflicting branch metadata
    const conflictBranchRes = runGuard({
      SCM_GIT_BRANCH: "origin/main",
      BRANCH_NAME: "feature/spoof",
      GIT_SHA: mainSha,
    });
    assert.notEqual(conflictBranchRes.status, 0);

    // 6. Rejects conflicting commit metadata
    const conflictShaRes = runGuard({
      SCM_GIT_BRANCH: "origin/main",
      SCM_GIT_COMMIT: "0".repeat(40),
      GIT_SHA: mainSha,
    });
    assert.notEqual(conflictShaRes.status, 0);

    // 7. Rejects unexpected repository URL metadata & remote URL
    const badScmUrlRes = runGuard({
      SCM_GIT_BRANCH: "origin/main",
      SCM_GIT_COMMIT: mainSha,
      SCM_GIT_URL: "https://github.com/evil/fork.git",
    });
    assert.notEqual(badScmUrlRes.status, 0);

    const badOriginUrlRes = runGuard({
      SCM_GIT_BRANCH: "origin/main",
      SCM_GIT_COMMIT: mainSha,
      TEST_ORIGIN_URL: "https://github.com/evil/fork.git",
    });
    assert.notEqual(badOriginUrlRes.status, 0);

    // 8. Rejects outdated HEAD when remote origin/main advances
    const staleRes = runGuard({
      SCM_GIT_BRANCH: "origin/main",
      SCM_GIT_COMMIT: mainSha,
      GIT_SHA: mainSha,
      TEST_REMOTE_MAIN_SHA: newerSha,
    });
    assert.notEqual(staleRes.status, 0);
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
  }
});
