import { spawn, execFileSync } from "child_process";
import path from "path";

const rootDir = path.resolve(process.cwd());
const frontendDir = path.join(rootDir, "frontend", "interview-prep-ai");
const pwArgs = process.argv.slice(2);

const waitForHttp = async (url, timeoutMs = 45000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
};

const killTree = (child) => {
  if (!child || !child.pid) return;
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/F", "/T", "/PID", String(child.pid)], {
        stdio: "ignore",
      });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    // already terminated
  }
};

const run = async () => {
  const backend = spawn(process.execPath, ["e2e/helpers/mockAppServer.mjs"], {
    cwd: rootDir,
    stdio: "ignore",
  });
  const frontend = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "4174", "--strictPort"],
    {
      cwd: frontendDir,
      env: { ...process.env, VITE_API_URL: "http://127.0.0.1:8002" },
      stdio: "ignore",
    }
  );

  let exitCode = 1;
  try {
    await waitForHttp("http://127.0.0.1:8002/health", 45000);
    await waitForHttp("http://127.0.0.1:4174", 45000);

    const cliJs = path.join(rootDir, "node_modules", "@playwright", "test", "cli.js");
    exitCode = await new Promise((resolve) => {
      const pw = spawn(process.execPath, [cliJs, "test", ...pwArgs], {
        cwd: rootDir,
        env: { ...process.env, PW_EXTERNAL_SERVERS: "1" },
        stdio: "inherit",
      });
      pw.on("exit", (code) => resolve(code ?? 1));
    });
  } finally {
    killTree(frontend);
    killTree(backend);
  }

  process.exit(exitCode);
};

run().catch((err) => {
  console.error("[Playwright Runner] Error:", err);
  process.exit(1);
});
