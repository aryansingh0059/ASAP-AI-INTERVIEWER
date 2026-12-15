import fs from "fs";
import path from "path";

const rootDir = path.resolve(process.cwd());
const allowlistPath = path.join(rootDir, "jenkins", "security-allowlist.json");
const args = process.argv.slice(2);
const reportFiles = args.length > 0 ? args : ["reports/trivy-fs-report.json"];
const summaryOut = path.join(rootDir, "reports", "trivy-policy-summary.json");

const allowlist = JSON.parse(fs.readFileSync(allowlistPath, "utf8"));
const expired = Date.now() > new Date(`${allowlist.expiresAt}T23:59:59Z`).getTime();

const trivyGroups = allowlist.approvedTrivyCves || {};
const approvedSet = new Set([
  ...(trivyGroups.appPackages || []),
  ...(trivyGroups.nodeBundledNpmCli || []),
  ...(trivyGroups.baseImageOsPackages || []),
]);

const findings = [];
const secrets = [];
const missingReports = [];

for (const rel of reportFiles) {
  const full = path.resolve(rootDir, rel);
  if (!fs.existsSync(full)) {
    missingReports.push(rel);
    continue;
  }
  const parsed = JSON.parse(fs.readFileSync(full, "utf8"));
  for (const result of parsed.Results || []) {
    for (const sec of result.Secrets || []) {
      secrets.push({
        report: rel,
        target: result.Target,
        ruleId: sec.RuleID,
        title: sec.Title,
        startLine: sec.StartLine,
      });
    }
    for (const v of result.Vulnerabilities || []) {
      if (v.Severity !== "HIGH" && v.Severity !== "CRITICAL") continue;
      findings.push({
        report: rel,
        target: result.Target,
        type: result.Type,
        id: v.VulnerabilityID,
        pkg: v.PkgName,
        installedVersion: v.InstalledVersion,
        fixedVersion: v.FixedVersion || "",
        severity: v.Severity,
        approvedException: approvedSet.has(v.VulnerabilityID),
      });
    }
  }
}

const unapproved = findings.filter((f) => !f.approvedException);
const policyPassed = !expired && missingReports.length === 0 && secrets.length === 0 && unapproved.length === 0;

const summary = {
  timestamp: new Date().toISOString(),
  allowlistExpiresAt: allowlist.expiresAt,
  expired,
  missingReports,
  secretsCount: secrets.length,
  secrets,
  totalRawHighCritical: findings.length,
  approvedExceptionsMatched: findings.length - unapproved.length,
  unapprovedHighCriticalCount: unapproved.length,
  unapprovedHighCritical: unapproved,
  policyPassed,
};

fs.mkdirSync(path.dirname(summaryOut), { recursive: true });
fs.writeFileSync(summaryOut, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));

if (!policyPassed) {
  process.exit(1);
}
