import { spawn } from "child_process";
import path from "path";

const rootDir = path.resolve(process.cwd());
const args = process.argv.slice(2);
const targetSpecs = args.length > 0 ? args : ["e2e/realStackSmoke.spec.mjs"];

const cliJs = path.join(rootDir, "node_modules", "@playwright", "test", "cli.js");
const pw = spawn(process.execPath, [cliJs, "test", ...targetSpecs], {
  cwd: rootDir,
  env: {
    ...process.env,
    PW_EXTERNAL_SERVERS: "1",
    REAL_E2E_BASE_URL: process.env.REAL_E2E_BASE_URL || "http://localhost:3000",
    REAL_E2E_API_URL: process.env.REAL_E2E_API_URL || "http://localhost:8000",
  },
  stdio: "inherit",
});

pw.on("exit", (code) => process.exit(code ?? 1));
