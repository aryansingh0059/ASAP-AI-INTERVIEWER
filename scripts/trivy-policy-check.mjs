import fs from "fs";
import path from "path";

const rootDir = path.resolve(process.cwd());
const allowlistPath = path.join(rootDir, "jenkins", "security-allowlist.json");

const argv = process.argv.slice(2);
let scope = "general";
let outPath = "reports/trivy-policy-summary.json";
let combineMode = false;
let unfixedInputs = [];
const positional = [];

for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--scope" && argv[i + 1]) {
    scope = argv[++i];
  } else if (arg === "--out" && argv[i + 1]) {
    outPath = argv[++i];
  } else if (arg === "--unfixed" && argv[i + 1]) {
    unfixedInputs = argv[++i]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (arg === "--combine") {
    combineMode = true;
  } else {
    positional.push(arg);
  }
}

const allowlist = JSON.parse(fs.readFileSync(allowlistPath, "utf8"));
const expired = Date.now() > new Date(`${allowlist.expiresAt}T23:59:59Z`).getTime();

const readJsonIfExists = (rel) => {
  const full = path.resolve(rootDir, rel);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, "utf8"));
};

const classifyExposure = (result) => {
  const t = String(result?.Target || "").toLowerCase();
  if (t.includes("frontend") && result?.Type === "npm") return "build_time";
  if (t.includes("/usr/local/lib/node_modules/npm")) return "build_time";
  return "production_runtime";
};

const parseTrivyFiles = (files, approvedMap = {}) => {
  const findings = [];
  const secrets = [];
  const missingReports = [];
  const byTarget = [];

  for (const rel of files) {
    const parsed = readJsonIfExists(rel);
    if (!parsed) {
      missingReports.push(rel);
      continue;
    }

    for (const result of parsed.Results || []) {
      const resultSecrets = result.Secrets || [];
      for (const sec of resultSecrets) {
        secrets.push({
          report: rel,
          target: result.Target,
          ruleId: sec.RuleID,
          title: sec.Title,
          startLine: sec.StartLine,
        });
      }

      const vulns = (result.Vulnerabilities || []).filter(
        (v) => v.Severity === "HIGH" || v.Severity === "CRITICAL"
      );
      if (vulns.length === 0 && resultSecrets.length === 0) continue;

      const exposure = classifyExposure({
        Target: `${parsed.ArtifactName || ""} ${result.Target || ""}`,
        Type: result.Type,
      });

      let critical = 0;
      let high = 0;
      let fixedCount = 0;
      let unfixedCount = 0;

      for (const v of vulns) {
        if (v.Severity === "CRITICAL") critical++;
        else high++;
        if (v.FixedVersion) fixedCount++;
        else unfixedCount++;

        findings.push({
          report: rel,
          target: result.Target,
          artifact: parsed.ArtifactName || result.Target,
          type: result.Type,
          exposure,
          id: v.VulnerabilityID,
          pkg: v.PkgName,
          installedVersion: v.InstalledVersion,
          fixedVersion: v.FixedVersion || "",
          severity: v.Severity,
          approvedException: Boolean(approvedMap[v.VulnerabilityID]),
        });
      }

      byTarget.push({
        report: rel,
        artifact: parsed.ArtifactName || result.Target,
        target: result.Target,
        type: result.Type,
        exposure,
        critical,
        high,
        total: vulns.length,
        fixedCount,
        unfixedCount,
        secretsCount: resultSecrets.length,
      });
    }
  }

  return { findings, secrets, missingReports, byTarget };
};

if (combineMode) {
  const sec = readJsonIfExists("reports/security-report.json") || {};
  const fsPol = readJsonIfExists("reports/trivy-fs-policy-summary.json") || {};
  const imgPol = readJsonIfExists("reports/trivy-image-policy-summary.json") || {};

  const combinedFindings = [
    ...(fsPol.uniqueCveIds || []),
    ...(imgPol.uniqueCveIds || []),
  ];
  const uniqueCvesCombined = [...new Set(combinedFindings)];
  const anyExceptionsActive =
    (sec.auditPolicy?.matchedExceptionsCount || 0) > 0 ||
    (fsPol.totalRawHighCritical || 0) > 0 ||
    (imgPol.totalRawHighCritical || 0) > 0;
  const unapprovedUnfixedCritical =
    (fsPol.unfixedExcludedByGate?.unfixedCriticalUnapproved || 0) +
    (imgPol.unfixedExcludedByGate?.unfixedCriticalUnapproved || 0);

  const combined = {
    timestamp: new Date().toISOString(),
    allowlistExpiresAt: allowlist.expiresAt,
    expired,
    userApprovedForPublish: Boolean(allowlist.userApprovedForPublish),
    publishAuthorized:
      Boolean(sec.passed) &&
      Boolean(fsPol.policyPassed) &&
      Boolean(imgPol.policyPassed) &&
      unapprovedUnfixedCritical === 0 &&
      allowlist.userApprovedForPublish === true,
    anyExceptionsActive,
    npmAudit: {
      passed: Boolean(sec.passed),
      backend: sec.npmAudit?.backend?.vulnerabilities || null,
      frontend: sec.npmAudit?.frontend?.vulnerabilities || null,
      matchedExceptionsCount: sec.auditPolicy?.matchedExceptionsCount || 0,
      unapprovedHighOrCritical: sec.auditPolicy?.unapprovedHighOrCritical || [],
    },
    trivyFilesystem: fsPol,
    trivyImages: imgPol,
    totals: {
      fsFixableHighCritical: fsPol.totalRawHighCritical || 0,
      imageFixableHighCritical: imgPol.totalRawHighCritical || 0,
      combinedRawOverlapTotal:
        (fsPol.totalRawHighCritical || 0) + (imgPol.totalRawHighCritical || 0),
      uniqueFixableCveCount: uniqueCvesCombined.length,
      uniqueFixableCves: uniqueCvesCombined,
      unfixedAdditionalCount:
        (fsPol.unfixedExcludedByGate?.additionalUnfixedCount || 0) +
        (imgPol.unfixedExcludedByGate?.additionalUnfixedCount || 0),
      secretsCount: (fsPol.secretsCount || 0) + (imgPol.secretsCount || 0),
    },
  };

  const fullOut = path.resolve(rootDir, outPath);
  fs.mkdirSync(path.dirname(fullOut), { recursive: true });
  fs.writeFileSync(fullOut, JSON.stringify(combined, null, 2));
  console.log(JSON.stringify(combined, null, 2));
  if (!sec.passed || !fsPol.policyPassed || !imgPol.policyPassed) {
    process.exit(1);
  }
  process.exit(0);
}

const reportFiles = positional.length > 0 ? positional : ["reports/trivy-fs-report.json"];
const approvedMap = allowlist.approvedTrivyCves || {};
const { findings, secrets, missingReports, byTarget } = parseTrivyFiles(reportFiles, approvedMap);

let unfixedSummary = null;
if (unfixedInputs.length > 0) {
  const allScan = parseTrivyFiles(unfixedInputs, approvedMap);
  const onlyUnfixed = allScan.findings.filter((f) => !f.fixedVersion);
  const unfixedCritList = onlyUnfixed.filter((f) => f.severity === "CRITICAL");
  const unfixedCritUnapproved = unfixedCritList.filter((f) => !f.approvedException);
  const unfixedCrit = unfixedCritList.length;
  const unfixedHigh = onlyUnfixed.filter((f) => f.severity === "HIGH").length;
  unfixedSummary = {
    reportsScanned: unfixedInputs,
    totalIncludingUnfixed: allScan.findings.length,
    additionalUnfixedCount: onlyUnfixed.length,
    unfixedCritical: unfixedCrit,
    unfixedCriticalApproved: unfixedCrit - unfixedCritUnapproved.length,
    unfixedCriticalUnapproved: unfixedCritUnapproved.length,
    unfixedCriticalUnapprovedList: unfixedCritUnapproved,
    unfixedHigh: unfixedHigh,
    note: "Unfixed upstream OS/package High CVEs are reported here for visibility; any unapproved unfixed CRITICAL finding fails the security gate.",
    byTarget: allScan.byTarget,
  };
}

const unapproved = findings.filter((f) => !f.approvedException);
const unfixedCriticalUnapprovedCount = unfixedSummary?.unfixedCriticalUnapproved || 0;
const criticalCount = findings.filter((f) => f.severity === "CRITICAL").length;
const highCount = findings.filter((f) => f.severity === "HIGH").length;
const runtimeCount = findings.filter((f) => f.exposure === "production_runtime").length;
const buildTimeCount = findings.filter((f) => f.exposure === "build_time").length;
const uniqueCveIds = [...new Set(findings.map((f) => f.id))];

const policyPassed =
  !expired &&
  missingReports.length === 0 &&
  secrets.length === 0 &&
  unapproved.length === 0 &&
  unfixedCriticalUnapprovedCount === 0;

const summary = {
  timestamp: new Date().toISOString(),
  scope,
  allowlistExpiresAt: allowlist.expiresAt,
  expired,
  userApprovedForPublish: Boolean(allowlist.userApprovedForPublish),
  missingReports,
  secretsCount: secrets.length,
  secrets,
  criticalCount,
  highCount,
  totalRawHighCritical: findings.length,
  uniqueCveCount: uniqueCveIds.length,
  uniqueCveIds,
  runtimeHighCriticalCount: runtimeCount,
  buildTimeHighCriticalCount: buildTimeCount,
  byTarget,
  approvedExceptionsMatched: findings.length - unapproved.length,
  unapprovedHighCriticalCount: unapproved.length,
  unapprovedHighCritical: unapproved,
  unfixedExcludedByGate: unfixedSummary,
  policyPassed,
};

const fullOut = path.resolve(rootDir, outPath);
fs.mkdirSync(path.dirname(fullOut), { recursive: true });
fs.writeFileSync(fullOut, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));

if (!policyPassed) {
  process.exit(1);
}
