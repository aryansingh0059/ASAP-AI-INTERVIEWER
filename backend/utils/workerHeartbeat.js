const fs = require("fs");
const path = require("path");

const DEFAULT_HEARTBEAT_PATH =
  process.env.WORKER_HEARTBEAT_PATH || path.join("/tmp", "worker-heartbeat");

let activeTimer = null;

const touchHeartbeatFile = (filePath = DEFAULT_HEARTBEAT_PATH) => {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, String(Date.now()), "utf8");
  } catch {
    // Non-fatal on environments without writable temp directories
  }
};

/**
 * Maintain a lightweight mtime heartbeat for container HEALTHCHECK verification
 * without opening additional network or Redis connections.
 */
const startWorkerHeartbeat = ({
  filePath = DEFAULT_HEARTBEAT_PATH,
  intervalMs = 15000,
} = {}) => {
  stopWorkerHeartbeat();
  touchHeartbeatFile(filePath);

  activeTimer = setInterval(() => {
    touchHeartbeatFile(filePath);
  }, intervalMs);

  if (typeof activeTimer.unref === "function") {
    activeTimer.unref();
  }

  return () => stopWorkerHeartbeat(filePath);
};

const stopWorkerHeartbeat = (filePath = DEFAULT_HEARTBEAT_PATH) => {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
  }
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors during shutdown
  }
};

module.exports = {
  startWorkerHeartbeat,
  stopWorkerHeartbeat,
  touchHeartbeatFile,
};
