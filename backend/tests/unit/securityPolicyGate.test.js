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
