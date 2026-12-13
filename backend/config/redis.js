/**
 * redis.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralized ioredis connection management for ASAP AI Interviewer.
 *
 * Connection Profiles:
 *  1. App Cache & Rate-Limit Client (`getRedisClient`):
 *     Fast-fail (`maxRetriesPerRequest: 1`, `enableOfflineQueue: false`).
 *  2. Queue Producer Connection (`createQueueProducerConnection`):
 *     Reads dedicated `QUEUE_REDIS_URL` (falls back to `REDIS_URL`) with
 *     fast-fail (`maxRetriesPerRequest: 1`, `enableOfflineQueue: false`) so HTTP
 *     endpoints never hang when queue Redis is unreachable.
 *  3. Queue Worker Connection (`createQueueWorkerConnection`):
 *     Reads dedicated `QUEUE_REDIS_URL` (falls back to `REDIS_URL`) with
 *     `maxRetriesPerRequest: null`, `enableReadyCheck: false`, `enableOfflineQueue: true`
 *     as required by BullMQ workers.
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

const getConnectionEnv = (env = process.env, { useQueueEnv = false } = {}) => {
  if (!useQueueEnv) {
    return {
      url: (env.REDIS_URL || "").trim(),
      host: (env.REDIS_HOST || "").trim(),
      port: env.REDIS_PORT,
      username: env.REDIS_USERNAME,
      password: env.REDIS_PASSWORD,
      db: env.REDIS_DB,
      tls: env.REDIS_TLS,
      tlsRejectUnauthorized: env.REDIS_TLS_REJECT_UNAUTHORIZED,
    };
  }

  const hasDedicatedQueue = Boolean(
    (env.QUEUE_REDIS_URL || "").trim() || (env.QUEUE_REDIS_HOST || "").trim()
  );

  if (hasDedicatedQueue) {
    return {
      url: (env.QUEUE_REDIS_URL || "").trim(),
      host: (env.QUEUE_REDIS_HOST || "").trim(),
      port: env.QUEUE_REDIS_PORT,
      username: env.QUEUE_REDIS_USERNAME,
      password: env.QUEUE_REDIS_PASSWORD,
      db: env.QUEUE_REDIS_DB,
      tls: env.QUEUE_REDIS_TLS ?? env.REDIS_TLS,
      tlsRejectUnauthorized:
        env.QUEUE_REDIS_TLS_REJECT_UNAUTHORIZED ?? env.REDIS_TLS_REJECT_UNAUTHORIZED,
    };
  }

  return getConnectionEnv(env, { useQueueEnv: false });
};

/** Strip password/userinfo before any diagnostic output */
const sanitizeRedisTarget = (env = process.env, { useQueueEnv = false } = {}) => {
  const cfg = getConnectionEnv(env, { useQueueEnv });
  if (cfg.url) {
    try {
      const parsed = new URL(cfg.url);
      return `${parsed.protocol}//${parsed.hostname}:${parsed.port || 6379}`;
    } catch {
      return "redis://<configured-url>";
    }
  }
  const host = cfg.host || "127.0.0.1";
  const port = cfg.port || (useQueueEnv ? "6380" : "6379");
  const scheme = String(cfg.tls || "").toLowerCase() === "true" ? "rediss" : "redis";
  return `${scheme}://${host}:${port}`;
};

const isRedisConfigured = (env = process.env) => {
  if (String(env.REDIS_ENABLED || "").toLowerCase() === "false") {
    return false;
  }
  return Boolean((env.REDIS_URL || "").trim() || (env.REDIS_HOST || "").trim());
};

const isQueueRedisConfigured = (env = process.env) => {
  if (String(env.QUEUE_REDIS_ENABLED || "").toLowerCase() === "false") {
    return false;
  }
  const hasDedicated = Boolean(
    (env.QUEUE_REDIS_URL || "").trim() || (env.QUEUE_REDIS_HOST || "").trim()
  );
  return hasDedicated || isRedisConfigured(env);
};

/**
 * Shared Redis options builder supporting fast-fail app/producer vs BullMQ worker profiles.
 */
const buildBaseRedisOptions = (
  env = process.env,
  { forQueue = false, forQueueProducer = false, useQueueEnv = forQueue || forQueueProducer } = {}
) => {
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

  if (forQueue && !forQueueProducer) {
    // Mandatory for BullMQ Workers (blocking BLMOVE/BZPOPMIN commands)
    options.maxRetriesPerRequest = null;
    options.enableReadyCheck = false;
    options.enableOfflineQueue = true;
  } else {
    // Fast-fail for HTTP cache, rate limiting, and Queue producers
    options.commandTimeout = commandTimeout;
    options.maxRetriesPerRequest = 1;
    options.enableOfflineQueue = false;
  }

  const cfg = getConnectionEnv(env, { useQueueEnv });
  let useTls = String(cfg.tls || "").toLowerCase() === "true";

  if (cfg.url) {
    const parsedUrl = new URL(cfg.url);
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
    options.host = cfg.host || "127.0.0.1";
    options.port = parseIntWithDefault(cfg.port, 6379, 1);
    if (cfg.username) options.username = cfg.username;
    if (cfg.password) options.password = cfg.password;
    if (cfg.db !== undefined && cfg.db !== "") {
      options.db = parseIntWithDefault(cfg.db, 0, 0);
    }
  }

  if (useTls) {
    options.tls = {
      rejectUnauthorized: String(cfg.tlsRejectUnauthorized || "true").toLowerCase() !== "false",
    };
  }

  return options;
};

let sharedAppClient = null;
const trackedClients = new Set();

const attachSafeListeners = (client, label, env = process.env, { useQueueEnv = false } = {}) => {
  const target = sanitizeRedisTarget(env, { useQueueEnv });
  let lastErrorLogAt = 0;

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

const getRedisClient = ({ env = process.env, ClientCtor = Redis } = {}) => {
  if (!isRedisConfigured(env)) {
    return null;
  }
  if (sharedAppClient) {
    return sharedAppClient;
  }

  const options = buildBaseRedisOptions(env, { forQueue: false, useQueueEnv: false });
  sharedAppClient = new ClientCtor(options);
  attachSafeListeners(sharedAppClient, "app-cache", env);
  trackedClients.add(sharedAppClient);
  return sharedAppClient;
};

const getQueueProducerOptions = (env = process.env) => {
  if (!isQueueRedisConfigured(env)) return null;
  return buildBaseRedisOptions(env, { forQueue: false, forQueueProducer: true, useQueueEnv: true });
};

const getQueueWorkerOptions = (env = process.env) => {
  if (!isQueueRedisConfigured(env)) return null;
  return buildBaseRedisOptions(env, { forQueue: true, forQueueProducer: false, useQueueEnv: true });
};

// Backward-compatible aliases from Phase 2
const getQueueRedisConfig = (env = process.env) => getQueueWorkerOptions(env);

const createQueueProducerConnection = ({ env = process.env, ClientCtor = Redis } = {}) => {
  const options = getQueueProducerOptions(env);
  if (!options) return null;
  const client = new ClientCtor(options);
  attachSafeListeners(client, "bullmq-producer", env, { useQueueEnv: true });
  trackedClients.add(client);
  return client;
};

const createQueueWorkerConnection = ({ env = process.env, ClientCtor = Redis } = {}) => {
  const options = getQueueWorkerOptions(env);
  if (!options) return null;
  const client = new ClientCtor(options);
  attachSafeListeners(client, "bullmq-worker", env, { useQueueEnv: true });
  trackedClients.add(client);
  return client;
};

const createQueueRedisConnection = createQueueWorkerConnection;

/**
 * Inspect queue Redis `maxmemory-policy` and verify `noeviction` is active.
 */
const verifyQueueRedisPolicy = async (client, { strict = false } = {}) => {
  if (!client || typeof client.config !== "function") {
    return { checked: false, policy: null, valid: true };
  }

  try {
    const result = await client.config("GET", "maxmemory-policy");
    const policy = Array.isArray(result) ? result[1] : result?.["maxmemory-policy"] || null;
    const valid = policy === "noeviction";

    if (!valid) {
      const msg = `Queue Redis maxmemory-policy is "${policy}" instead of "noeviction". Job metadata may be evicted under memory pressure.`;
      if (strict) {
        throw new Error(msg);
      }
      console.warn(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "warn",
          component: "redis",
          event: "queue_redis_policy_warning",
          policy,
          recommended: "noeviction",
        })
      );
    }

    return { checked: true, policy, valid };
  } catch (err) {
    if (strict && err.message.includes("noeviction")) {
      throw err;
    }
    // Managed Redis tiers (e.g., Upstash) may disable CONFIG GET
    return { checked: false, policy: null, valid: true, reason: err?.message || "CONFIG_RESTRICTED" };
  }
};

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
  isQueueRedisConfigured,
  sanitizeRedisTarget,
  buildBaseRedisOptions,
  getRedisClient,
  getQueueProducerOptions,
  getQueueWorkerOptions,
  getQueueRedisConfig,
  createQueueProducerConnection,
  createQueueWorkerConnection,
  createQueueRedisConnection,
  verifyQueueRedisPolicy,
  checkRedisHealth,
  closeRedisConnections,
};
