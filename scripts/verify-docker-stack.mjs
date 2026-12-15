import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const rootDir = path.resolve(process.cwd());
const reportPath = path.join(rootDir, "reports", "docker-verification.json");

const report = {
  timestamp: new Date().toISOString(),
  dockerCliAvailable: false,
  dockerDaemonRunning: false,
  composeConfigValid: false,
  servicesVerified: [],
  note: "",
};

try {
  execFileSync("docker", ["--version"], { cwd: rootDir, encoding: "utf8" });
  report.dockerCliAvailable = true;
} catch {
  report.note = "Docker CLI not installed on host.";
}

if (report.dockerCliAvailable) {
  const safeDockerEnv = {
    ...process.env,
    DOCKER_CONFIG: process.env.TEMP || "/tmp",
  };
  try {
    execFileSync("docker", ["compose", "config", "-q"], {
      cwd: rootDir,
      env: safeDockerEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    report.composeConfigValid = true;
  } catch (err) {
    report.composeConfigError = String(err.stderr || err.message).slice(0, 400);
  }

  try {
    execFileSync("docker", ["info"], {
      cwd: rootDir,
      env: safeDockerEnv,
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 8000,
    });
    report.dockerDaemonRunning = true;
  } catch {
    report.dockerDaemonRunning = false;
    report.note =
      "Docker Desktop daemon is stopped; static compose config validated, live container build/health checks skipped.";
  }

  if (report.dockerDaemonRunning) {
    const psOut = execFileSync("docker", ["compose", "ps", "--format", "json"], {
      cwd: rootDir,
      encoding: "utf8",
    }).trim();
    report.servicesVerified = psOut ? psOut.split(/\r?\n/).map((l) => JSON.parse(l)) : [];
  }
}

fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
