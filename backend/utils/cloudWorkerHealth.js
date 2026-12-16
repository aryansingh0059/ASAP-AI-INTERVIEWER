const fs = require("node:fs");
const path = require("node:path");

const WORKERS = ["resume", "questions", "reports"];

const MAX_HEARTBEAT_AGE_MS = 45000;

function checkCloudWorkerHealth() {
  const enabled =
    process.env.CLOUD_COMBINED_MODE === "true";

  if (!enabled) {
    return {
      enabled: false,
      healthy: true,
      status: "external-workers",
      workers: {},
    };
  }

  const supervisorPid = process.env.CLOUD_SUPERVISOR_PID;

  const workers = {};

  for (const name of WORKERS) {
    const heartbeatPath = path.join(
      "/tmp",
      `asap-${name}-${supervisorPid}-heartbeat`
    );

    try {
      const stats = fs.statSync(heartbeatPath);

      const ageMs = Date.now() - stats.mtimeMs;

      workers[name] = {
        status:
          ageMs <= MAX_HEARTBEAT_AGE_MS
            ? "healthy"
            : "stale",
        healthy: ageMs <= MAX_HEARTBEAT_AGE_MS,
        heartbeatAgeMs: Math.max(0, Math.round(ageMs)),
      };
    } catch {
      workers[name] = {
        status: "unavailable",
        healthy: false,
        heartbeatAgeMs: null,
      };
    }
  }

  const healthy = Object.values(workers).every(
    (worker) => worker.healthy
  );

  return {
    enabled: true,
    healthy,
    status: healthy ? "healthy" : "unhealthy",
    workers,
  };
}

module.exports = {
  checkCloudWorkerHealth,
};