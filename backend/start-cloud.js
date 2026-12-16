const { spawn } = require("node:child_process");

const processes = [
  { name: "api", file: "server.js" },
  { name: "resume", file: "workers/resumeWorker.js" },
  { name: "questions", file: "workers/questionGenerationWorker.js" },
  { name: "reports", file: "workers/reportWorker.js" },
];

const children = new Set();

let shuttingDown = false;
let shutdownTimer;

function shutdown(exitCode = 0) {
  if (shuttingDown) return;

  shuttingDown = true;
  process.exitCode = exitCode;

  console.log("[supervisor] Shutting down services...");

  for (const child of children) {
    child.kill("SIGTERM");
  }

  shutdownTimer = setTimeout(() => {
    for (const child of children) {
      child.kill("SIGKILL");
    }
  }, 20000);
}

process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));

for (const service of processes) {
  const child = spawn(process.execPath, [service.file], {
    cwd: __dirname,
    stdio: "inherit",
    env: {
  ...process.env,

  CLOUD_COMBINED_MODE: "true",

  CLOUD_SUPERVISOR_PID: String(process.pid),

  WORKER_HEARTBEAT_PATH:
    `/tmp/asap-${service.name}-${process.pid}-heartbeat`,
},
  });

  children.add(child);

  console.log(`[supervisor] Started ${service.name}`);

  child.on("error", (error) => {
    console.error(`[supervisor] ${service.name}:`, error.message);
    shutdown(1);
  });

  child.on("close", (code, signal) => {
    children.delete(child);

    console.log(
      `[supervisor] ${service.name} exited: ${code ?? signal}`
    );

    if (!shuttingDown) {
      shutdown(1);
    }

    if (shuttingDown && children.size === 0) {
      clearTimeout(shutdownTimer);
    }
  });
}