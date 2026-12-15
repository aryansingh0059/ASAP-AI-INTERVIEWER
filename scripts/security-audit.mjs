import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const rootDir = path.resolve(process.cwd());
const distDir = path.join(rootDir, "frontend", "interview-prep-ai", "dist");
const backendDir = path.join(rootDir, "backend");
const frontendDir = path.join(rootDir, "frontend", "interview-prep-ai");
const reportOut = path.join(rootDir, "reports", "security-report.json");

const SECRET_PATTERNS = [
  { name: "Google AI Studio Key", regex: /AIzaSy[0-9A-Za-z_-]{20,}/g },
  { name: "Groq API Key", regex: /gsk_[0-9A-Za-z]{20,}/g },
  { name: "MongoDB Atlas URI", regex: /mongodb\+srv:\/\/[^\s"'`]+/gi },
  { name: "Cloudinary Signed URL", regex: /cloudinary:\/\/[0-9]+:[^@\s"'`]+@/gi },
  { name: "Redis URL Credentials", regex: /rediss?:\/\/:[^\s"'`]+@/gi },
];

const ENFORCE_AUDIT_POLICY =
  process.argv.includes("--ci-policy") ||
  String(process.env.CI_ENFORCE_AUDIT_POLICY || "").toLowerCase() === "true";
const allowlistPath = path.join(rootDir, "jenkins", "security-allowlist.json");

const results = {
  timestamp: new Date().toISOString(),
  enforceAuditPolicy: ENFORCE_AUDIT_POLICY,
  bundleSecretScan: { checkedFiles: 0, findings: [] },
  gitEnvTracking: { trackedEnvFiles: [] },
  ignoreRulesCheck: { missingRules: [] },
  npmAudit: { backend: null, frontend: null },
  auditPolicy: null,
  passed: true,
};

// 1. Scan built frontend bundle (dist/) for leaked server-side secrets
if (fs.existsSync(distDir)) {
  const walk = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(js|mjs|css|html)$/i.test(entry.name)) out.push(full);
    }
    return out;
  };

  const files = walk(distDir);
  results.bundleSecretScan.checkedFiles = files.length;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    for (const pat of SECRET_PATTERNS) {
      if (pat.regex.test(content)) {
        results.bundleSecretScan.findings.push({
          file: path.relative(rootDir, file),
          pattern: pat.name,
        });
        results.passed = false;
      }
    }
  }
} else {
  results.bundleSecretScan.skippedReason = "dist directory missing (run build first)";
}

// 2. Verify no .env file is tracked by git
try {
  const tracked = execFileSync("git", ["ls-files"], { cwd: rootDir, encoding: "utf8" })
    .split(/\r?\n/)
    .filter((f) => /(^|\/)\.env($|\.(?!example))/i.test(f));
  results.gitEnvTracking.trackedEnvFiles = tracked;
  if (tracked.length > 0) results.passed = false;
} catch (err) {
  results.gitEnvTracking.error = err.message;
}

// 3. Verify .gitignore and .dockerignore protect sensitive paths
const gitignorePath = path.join(rootDir, ".gitignore");
const gitignore = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, "utf8") : "";
for (const reqRule of [".env", "reports/", "coverage/"]) {
  if (!gitignore.includes(reqRule)) {
    results.ignoreRulesCheck.missingRules.push(`.gitignore missing ${reqRule}`);
    results.passed = false;
  }
}

const extractHighCriticalAdvisories = (parsed, targetName) => {
  const advisories = [];
  for (const [pkg, info] of Object.entries(parsed?.vulnerabilities || {})) {
    for (const via of info?.via || []) {
      if (via && typeof via === "object" && (via.severity === "high" || via.severity === "critical")) {
        const ghsaMatch = String(via.url || "").match(/GHSA-[0-9a-z-]+/i);
        advisories.push({
          target: targetName,
          package: via.name || pkg,
          severity: via.severity,
          id: ghsaMatch ? ghsaMatch[0] : String(via.source || via.title || pkg),
          title: via.title || "",
        });
      }
    }
  }
  return advisories;
};

// 4. Dependency vulnerability audit (HTTPS registry required on Windows)
const runNpmAudit = (cwd, targetName) => {
  try {
    const raw = execFileSync(
      process.platform === "win32" ? "npm.cmd" : "npm",
      ["audit", "--omit=dev", "--registry=https://registry.npmjs.org", "--json"],
      { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" }
    );
    const parsed = JSON.parse(raw || "{}");
    return {
      status: "ok",
      vulnerabilities: parsed.metadata?.vulnerabilities || {},
      highCriticalAdvisories: extractHighCriticalAdvisories(parsed, targetName),
    };
  } catch (err) {
    const stdout = String(err.stdout || "");
    try {
      const parsed = JSON.parse(stdout);
      if (parsed?.metadata?.vulnerabilities) {
        return {
          status: "vulnerabilities_found",
          vulnerabilities: parsed.metadata.vulnerabilities,
          highCriticalAdvisories: extractHighCriticalAdvisories(parsed, targetName),
        };
      }
    } catch {
      // network offline inside sandbox or non-JSON error
    }
    return {
      status: "unavailable",
      note: "npm audit could not reach registry (sandboxed offline or network restricted)",
      highCriticalAdvisories: [],
    };
  }
};

results.npmAudit.backend = runNpmAudit(backendDir, "backend");
results.npmAudit.frontend = runNpmAudit(frontendDir, "frontend");

if (ENFORCE_AUDIT_POLICY) {
  const allowlist = fs.existsSync(allowlistPath)
    ? JSON.parse(fs.readFileSync(allowlistPath, "utf8"))
    : { expiresAt: "1970-01-01", approvedAdvisories: {} };
  const expired = Date.now() > new Date(`${allowlist.expiresAt}T23:59:59Z`).getTime();
  const approvedMap = allowlist.approvedAdvisories || {};
  const allHighCrit = [
    ...(results.npmAudit.backend.highCriticalAdvisories || []),
    ...(results.npmAudit.frontend.highCriticalAdvisories || []),
  ];
  const unapproved = [];
  const matchedExceptions = [];
  for (const adv of allHighCrit) {
    if (approvedMap[adv.id]) {
      matchedExceptions.push({ id: adv.id, target: adv.target, package: adv.package, severity: adv.severity });
    } else {
      unapproved.push(adv);
    }
  }
  const unavailableTargets = ["backend", "frontend"].filter(
    (k) => results.npmAudit[k]?.status === "unavailable"
  );
  const policyPassed = !expired && unapproved.length === 0 && unavailableTargets.length === 0;
  results.auditPolicy = {
    allowlistExpiresAt: allowlist.expiresAt,
    expired,
    unavailableTargets,
    matchedExceptionsCount: matchedExceptions.length,
    matchedExceptions,
    unapprovedHighOrCritical: unapproved,
    policyPassed,
  };
  if (!policyPassed) {
    results.passed = false;
  }
}

fs.mkdirSync(path.dirname(reportOut), { recursive: true });
fs.writeFileSync(reportOut, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));

if (!results.passed) {
  process.exit(1);
}
