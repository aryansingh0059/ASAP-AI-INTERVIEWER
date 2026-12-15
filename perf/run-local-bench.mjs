/**
 * Local Performance & Concurrency Benchmark (Task 14).
 * Runs k6 if installed on PATH; otherwise runs a controlled concurrent Node HTTP
 * benchmark against an isolated MongoMemoryServer + Express instance and logs
 * exact min/avg/median/p95/max latencies without touching production infrastructure.
 */
import http from "http";
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(process.cwd());
const backendDir = path.join(rootDir, "backend");
const reportPath = path.join(rootDir, "reports", "performance-report.json");

const { MongoMemoryServer } = require(path.join(backendDir, "node_modules/mongodb-memory-server"));
const mongoose = require(path.join(backendDir, "node_modules/mongoose"));
const { installDeterministicAiMocks } = require(path.join(backendDir, "tests/helpers/testFixtures"));

const percentile = (sorted, p) => {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
};

const timedRequest = (url, headers = {}) =>
  new Promise((resolve) => {
    const start = performance.now();
    const req = http.request(url, { method: "GET", headers }, (res) => {
      res.resume();
      res.on("end", () => {
        resolve({
          status: res.statusCode || 0,
          durationMs: performance.now() - start,
        });
      });
    });
    req.on("error", () => resolve({ status: 0, durationMs: performance.now() - start }));
    req.end();
  });

const resolveCachedMongod = () => {
  const cacheDir = path.join(backendDir, "node_modules/.cache/mongodb-memory-server");
  if (!fs.existsSync(cacheDir)) return undefined;
  const bin = fs.readdirSync(cacheDir).find((f) => /^mongod/i.test(f) && /\.exe$/i.test(f));
  return bin ? path.join(cacheDir, bin) : undefined;
};

const run = async () => {
  let k6Available = false;
  try {
    execFileSync("k6", ["version"], { stdio: "ignore" });
    k6Available = true;
  } catch {
    k6Available = false;
  }

  const systemBinary = resolveCachedMongod();
  const mongo = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  process.env.MONGO_URI = mongo.getUri();
  process.env.JWT_SECRET = "perf-bench-jwt-secret-001";
  process.env.GEMINI_API_KEY = "mock-gemini";
  process.env.GROQ_API_KEY = "mock-groq";
  process.env.REDIS_ENABLED = "false";
  process.env.QUEUE_REPORTS_ENABLED = "false";
  process.env.NODE_ENV = "test";

  const restoreAi = installDeterministicAiMocks();
  const app = require(path.join(backendDir, "server.js"));
  const server = http.createServer(app);
  await new Promise((r) => server.listen(8004, "127.0.0.1", r));

  // Register a test user to exercise authenticated dashboard/analytics reads too
  const authRes = await fetch("http://127.0.0.1:8004/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Perf User",
      email: `perf.${Date.now()}@example.com`,
      password: "Password!123",
    }),
  });
  const authBody = await authRes.json();
  const token = authBody.token;

  let k6Output = null;
  if (k6Available) {
    k6Output = execFileSync("k6", ["run", path.join(rootDir, "perf/k6-smoke.js")], {
      encoding: "utf8",
      env: { ...process.env, BASE_URL: "http://127.0.0.1:8004" },
    });
  }

  // Deterministic Node HTTP concurrent benchmark (gradual 5 -> 10 concurrency)
  const endpoints = [
    { name: "GET /health", url: "http://127.0.0.1:8004/health", headers: {} },
    {
      name: "GET /api/sessions/stats",
      url: "http://127.0.0.1:8004/api/sessions/stats",
      headers: { Authorization: `Bearer ${token}` },
    },
    {
      name: "GET /api/reports/analytics",
      url: "http://127.0.0.1:8004/api/reports/analytics",
      headers: { Authorization: `Bearer ${token}` },
    },
  ];

  const metrics = {};
  for (const ep of endpoints) {
    const durations = [];
    let errors = 0;
    const totalRequests = 60;
    const concurrency = 10;

    for (let batch = 0; batch < totalRequests; batch += concurrency) {
      const batchResults = await Promise.all(
        Array.from({ length: Math.min(concurrency, totalRequests - batch) }, () =>
          timedRequest(ep.url, ep.headers)
        )
      );
      for (const r of batchResults) {
        durations.push(r.durationMs);
        if (r.status < 200 || r.status >= 400) errors += 1;
      }
    }

    durations.sort((a, b) => a - b);
    const avg = durations.reduce((s, v) => s + v, 0) / durations.length;
    metrics[ep.name] = {
      requests: totalRequests,
      concurrency,
      errors,
      minMs: Number(durations[0].toFixed(2)),
      avgMs: Number(avg.toFixed(2)),
      medianMs: percentile(durations, 50),
      p95Ms: percentile(durations, 95),
      maxMs: Number(durations[durations.length - 1].toFixed(2)),
    };
  }

  const report = {
    timestamp: new Date().toISOString(),
    k6Available,
    k6Note: k6Available
      ? "Executed k6 smoke script perf/k6-smoke.js"
      : "k6 CLI not installed on host PATH; executed deterministic Node concurrent benchmark instead (perf/k6-smoke.js committed for k6-equipped runners).",
    k6Output,
    nodeBenchmark: metrics,
  };

  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  restoreAi();
  server.close();
  await mongoose.disconnect().catch(() => {});
  await mongo.stop().catch(() => {});
};

run().catch((err) => {
  console.error("Performance benchmark failed:", err);
  process.exit(1);
});
