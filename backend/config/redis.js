/**
 * redis.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralized ioredis connection management for ASAP AI Interviewer.
 *
 * Features:
 *  - Supports local Redis (`redis://`) and TLS remote Redis (`rediss://` / REDIS_TLS=true).
 *  - Singleton cache/rate-limit client with fast-fail (`enableOfflineQueue: false`,
 *    `maxRetriesPerRequest: 1`) so AI & Auth requests never stall when Redis is down.
 *  - Separate BullMQ-compatible connection helper (`maxRetriesPerRequest: null`,
 *    `enableReadyCheck: false`) prepared for future queue phases without installing BullMQ yet.
 *  - Health checks (`checkRedisHealth`) and graceful shutdown (`closeRedisConnections`).
 * ─────────────────────────────────────────────────────────────────────────────
 */

const Redis = require("ioredis");

const DEFAULT_CONNECT_TIMEOUT_MS = 5000;
const DEFAULT_COMMAND_TIMEOUT_MS = 2000;
const DEFAULT_RETRY_CAP_MS = 15000;
const ERROR_LOG_THROTTLE_MS = 30000;

const parseIntWithDefault = (value, fallback, min = 0) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= min ? Math.floor(num) : fallback;
};

/** Strip password/userinfo before any diagnostic output */
const sanitizeRedisTarget = (env = process.env) => {
  if (env.REDIS_URL) {
    try {
      const parsed = new URL(env.REDIS_URL);
      return `${parsed.protocol}//${parsed.hostname}:${parsed.port || 6379}`;
    } catch {
      return "redis://<configured-url>";
    }
  }
  const host = env.REDIS_HOST || "127.0.0.1";
  const port = env.REDIS_PORT || "6379";
  const scheme = env.REDIS_TLS === "true" ? "rediss" : "redis";
  return `${scheme}://${host}:${port}`;
};

const isRedisConfigured = (env = process.env) => {
  if (String(env.REDIS_ENABLED || "").toLowerCase() === "false") {
    return false;
  }
  return Boolean((env.REDIS_URL || "").trim() || (env.REDIS_HOST || "").trim());
};

/**
 * Parse Redis connection options from REDIS_URL or discrete env vars.
 */
const buildBaseRedisOptions = (env = process.env, { forQueue = false } = {}) => {
  const connectTimeout = parseIntWithDefault(
    env.REDIS_CONNECT_TIMEOUT_MS,
    DEFAULT_CONNECT_TIMEOUT_MS,
    100
  );
  const commandTimeout = parseIntWithDefault(
    env.REDIS_COMMAND_TIMEOUT_MS,
    DEFAULT_COMMAND_TIMEOUT_MS,
    100
  );

  const options = {
    connectTimeout,
    lazyConnect: true,
    keepAlive: 30000,
    retryStrategy: (times) => {
      const maxReconnects = parseIntWithDefault(env.REDIS_MAX_RECONNECT_ATTEMPTS, 0, 0);
      if (maxReconnects > 0 && times > maxReconnects) {
        return null;
      }
      return Math.min(times * 250, DEFAULT_RETRY_CAP_MS);
    },
  };

  if (forQueue) {
    // Required by BullMQ workers (blocking commands cannot share bounded per-request retries)
    options.maxRetriesPerRequest = null;
    options.enableReadyCheck = false;
    options.enableOfflineQueue = true;
  } else {
    // Fast-fail for HTTP cache & rate-limiting paths
    options.commandTimeout = commandTimeout;
    options.maxRetriesPerRequest = 1;
    options.enableOfflineQueue = false;
  }

  let useTls = String(env.REDIS_TLS || "").toLowerCase() === "true";

  if ((env.REDIS_URL || "").trim()) {
    const parsedUrl = new URL(env.REDIS_URL.trim());
    options.host = parsedUrl.hostname;
    options.port = parsedUrl.port ? Number(parsedUrl.port) : 6379;
    if (parsedUrl.username) {
      options.username = decodeURIComponent(parsedUrl.username);
    }
    if (parsedUrl.password) {
      options.password = decodeURIComponent(parsedUrl.password);
    }
    if (parsedUrl.pathname && parsedUrl.pathname.length > 1) {
      const dbNum = Number(parsedUrl.pathname.slice(1));
      if (Number.isInteger(dbNum) && dbNum >= 0) {
        options.db = dbNum;
      }
    }
    if (parsedUrl.protocol === "rediss:") {
      useTls = true;
    }
  } else {
    options.host = (env.REDIS_HOST || "127.0.0.1").trim();
    options.port = parseIntWithDefault(env.REDIS_PORT, 6379, 1);
    if (env.REDIS_USERNAME) options.username = env.REDIS_USERNAME;
    if (env.REDIS_PASSWORD) options.password = env.REDIS_PASSWORD;
    if (env.REDIS_DB !== undefined && env.REDIS_DB !== "") {
      options.db = parseIntWithDefault(env.REDIS_DB, 0, 0);
    }
  }

  if (useTls) {
    options.tls = {
      rejectUnauthorized: String(env.REDIS_TLS_REJECT_UNAUTHORIZED || "true").toLowerCase() !== "false",
    };
  }

  return options;
};

let sharedAppClient = null;
const trackedClients = new Set();
let lastErrorLogAt = 0;

const attachSafeListeners = (client, label, env = process.env) => {
  const target = sanitizeRedisTarget(env);

  client.on("ready", () => {
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: "info",
        component: "redis",
        event: "redis_ready",
        client: label,
        target,
      })
    );
  });

  client.on("error", (err) => {
    const now = Date.now();
    if (now - lastErrorLogAt < ERROR_LOG_THROTTLE_MS) return;
    lastErrorLogAt = now;

    console.warn(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: "warn",
        component: "redis",
        event: "redis_error",
        client: label,
        target,
        code: err?.code || null,
        message: err?.message || "Redis connection error",
      })
    );
  });
};

/**
 * Get (or lazily create) the singleton Redis client for caching and rate limiting.
 * Returns null if Redis is disabled or unconfigured.
 */
const getRedisClient = ({ env = process.env, ClientCtor = Redis } = {}) => {
  if (!isRedisConfigured(env)) {
    return null;
  }
  if (sharedAppClient) {
    return sharedAppClient;
  }

  const options = buildBaseRedisOptions(env, { forQueue: false });
  sharedAppClient = new ClientCtor(options);
  attachSafeListeners(sharedAppClient, "app-cache", env);
  trackedClients.add(sharedAppClient);
  return sharedAppClient;
};

/**
 * Return BullMQ-compatible connection options without instantiating a socket.
 */
const getQueueRedisConfig = (env = process.env) => {
  if (!isRedisConfigured(env)) {
    return null;
  }
  return buildBaseRedisOptions(env, { forQueue: true });
};

/**
 * Create a dedicated BullMQ-compatible ioredis connection (`maxRetriesPerRequest: null`).
 * Prepared for Phase 3/4 workers; not called during Phase 2 HTTP startup.
 */
const createQueueRedisConnection = ({ env = process.env, ClientCtor = Redis } = {}) => {
  const options = getQueueRedisConfig(env);
  if (!options) {
    return null;
  }
  const client = new ClientCtor(options);
  attachSafeListeners(client, "bullmq-queue", env);
  trackedClients.add(client);
  return client;
};

/**
 * Ping Redis with bounded timeout and return non-sensitive health metadata.
 */
const checkRedisHealth = async ({ client = undefined, env = process.env } = {}) => {
  if (!isRedisConfigured(env) && !client) {
    return {
      configured: false,
      status: "disabled",
      ready: false,
    };
  }

  const activeClient = client !== undefined ? client : getRedisClient({ env });
  if (!activeClient) {
    return {
      configured: false,
      status: "disabled",
      ready: false,
    };
  }

  const start = Date.now();
  const timeoutMs = parseIntWithDefault(env.REDIS_COMMAND_TIMEOUT_MS, DEFAULT_COMMAND_TIMEOUT_MS, 100);

  let timer;
  try {
    if (activeClient.status === "wait" && typeof activeClient.connect === "function") {
      await Promise.race([
        activeClient.connect(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Redis connect timeout")), timeoutMs);
        }),
      ]);
      clearTimeout(timer);
    }

    const pong = await Promise.race([
      activeClient.ping(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Redis ping timeout")), timeoutMs);
      }),
    ]);

    return {
      configured: true,
      status: pong === "PONG" ? "healthy" : "degraded",
      ready: activeClient.status === "ready" || pong === "PONG",
      latencyMs: Date.now() - start,
      tls: Boolean(activeClient.options?.tls),
    };
  } catch (err) {
    return {
      configured: true,
      status: "unhealthy",
      ready: false,
      latencyMs: Date.now() - start,
      error: err?.code || "REDIS_UNAVAILABLE",
    };
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Gracefully close all tracked Redis clients (used on SIGINT/SIGTERM and test cleanup).
 */
const closeRedisConnections = async ({ timeoutMs = 1500 } = {}) => {
  const clients = [...trackedClients];
  trackedClients.clear();
  sharedAppClient = null;

  await Promise.all(
    clients.map(async (client) => {
      try {
        if (client.status === "end") return;
        if (client.status === "wait" && typeof client.disconnect === "function") {
          client.disconnect();
          return;
        }
        await Promise.race([
          typeof client.quit === "function" ? client.quit() : Promise.resolve(),
          new Promise((resolve) =>
            setTimeout(() => {
              if (typeof client.disconnect === "function") client.disconnect();
              resolve();
            }, timeoutMs)
          ),
        ]);
      } catch {
        if (typeof client.disconnect === "function") {
          client.disconnect();
        }
      }
    })
  );
};

module.exports = {
  isRedisConfigured,
  sanitizeRedisTarget,
  buildBaseRedisOptions,
  getRedisClient,
  getQueueRedisConfig,
  createQueueRedisConnection,
  checkRedisHealth,
  closeRedisConnections,
};
