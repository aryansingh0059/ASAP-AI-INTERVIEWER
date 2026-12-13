const crypto = require("crypto");
const { getRedisClient } = require("../../config/redis");

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

const defaultLogger = (level, payload) => {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: "cache-service",
    ...payload,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

/**
 * Ensure a lazy Redis client is connected before issuing commands,
 * failing open immediately if Redis is unreachable or not ready.
 */
const resolveReadyClient = async (clientProvider) => {
  const client = typeof clientProvider === "function" ? clientProvider() : clientProvider;
  if (!client) return null;

  if (client.status === "wait" && typeof client.connect === "function") {
    try {
      await client.connect();
    } catch {
      return null;
    }
  }

  if (client.status && client.status !== "ready") {
    return null;
  }

  return client;
};

/**
 * Create a fail-open Redis cache-aside & distributed lock helper.
 */
const createCacheService = ({
  redisClientProvider = () => getRedisClient(),
  logger = defaultLogger,
} = {}) => {
  const safeDelete = async (client, key) => {
    try {
      await client.del(key);
    } catch {
      // ignore delete errors on fail-open path
    }
  };

  const getJson = async (key, { validatorFn = null } = {}) => {
    const client = await resolveReadyClient(redisClientProvider);
    if (!client) {
      return { hit: false, value: null, available: false };
    }

    try {
      const raw = await client.get(key);
      if (raw === null || raw === undefined) {
        return { hit: false, value: null, available: true };
      }

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        logger("warn", { event: "cache_corrupted_json", key });
        await safeDelete(client, key);
        return { hit: false, value: null, corrupted: true, available: true };
      }

      if (typeof validatorFn === "function") {
        try {
          parsed = validatorFn(parsed);
        } catch {
          logger("warn", { event: "cache_schema_mismatch", key });
          await safeDelete(client, key);
          return { hit: false, value: null, corrupted: true, available: true };
        }
      }

      return { hit: true, value: parsed, available: true };
    } catch (err) {
      logger("warn", {
        event: "cache_read_failed",
        key,
        code: err?.code || null,
      });
      return { hit: false, value: null, available: false, error: true };
    }
  };

  const setJson = async (key, value, { ttlSeconds = 0 } = {}) => {
    const client = await resolveReadyClient(redisClientProvider);
    if (!client) return false;

    try {
      const serialized = JSON.stringify(value);
      if (Number.isFinite(ttlSeconds) && ttlSeconds > 0) {
        await client.set(key, serialized, "EX", Math.floor(ttlSeconds));
      } else {
        await client.set(key, serialized);
      }
      return true;
    } catch (err) {
      logger("warn", {
        event: "cache_write_failed",
        key,
        code: err?.code || null,
      });
      return false;
    }
  };

  const del = async (key) => {
    const client = await resolveReadyClient(redisClientProvider);
    if (!client) return 0;

    try {
      return await client.del(key);
    } catch (err) {
      logger("warn", {
        event: "cache_delete_failed",
        key,
        code: err?.code || null,
      });
      return 0;
    }
  };

  /**
   * Delete keys matching a prefix via non-blocking SCAN (never KEYS *).
   */
  const delByPrefix = async (prefix) => {
    const client = await resolveReadyClient(redisClientProvider);
    if (!client || typeof client.scan !== "function") return 0;

    let deleted = 0;
    let cursor = "0";
    try {
      do {
        const [nextCursor, keys] = await client.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100);
        cursor = String(nextCursor);
        if (Array.isArray(keys) && keys.length > 0) {
          deleted += await client.del(...keys);
        }
      } while (cursor !== "0");
      return deleted;
    } catch (err) {
      logger("warn", {
        event: "cache_prefix_delete_failed",
        prefix,
        code: err?.code || null,
      });
      return deleted;
    }
  };

  const acquireLock = async (lockKey, ttlMs = 15000) => {
    const client = await resolveReadyClient(redisClientProvider);
    if (!client) {
      return { acquired: false, token: null, skipped: true };
    }

    const token = crypto.randomUUID();
    try {
      const result = await client.set(lockKey, token, "PX", Math.max(100, ttlMs), "NX");
      return {
        acquired: result === "OK",
        token: result === "OK" ? token : null,
        skipped: false,
      };
    } catch {
      return { acquired: false, token: null, skipped: true };
    }
  };

  const releaseLock = async (lockKey, token) => {
    if (!token) return false;
    const client = await resolveReadyClient(redisClientProvider);
    if (!client) return false;

    try {
      if (typeof client.eval === "function") {
        await client.eval(RELEASE_LOCK_LUA, 1, lockKey, token);
      } else {
        const current = await client.get(lockKey);
        if (current === token) {
          await client.del(lockKey);
        }
      }
      return true;
    } catch {
      return false;
    }
  };

  return {
    getJson,
    setJson,
    del,
    delByPrefix,
    acquireLock,
    releaseLock,
  };
};

module.exports = {
  RELEASE_LOCK_LUA,
  resolveReadyClient,
  createCacheService,
};
