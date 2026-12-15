/**
 * Safe Targeted MongoDB Atlas Partial-Index Migration (Task 6).
 *
 * Defaults to DRY-RUN mode (`--apply` required to perform any change).
 * Checks for conflicting legacy sparse compound indexes and duplicate string keys
 * before dropping ONLY the two conflicting indexes and rebuilding targeted
 * partialFilterExpression indexes cleanly. Never invokes broad syncIndexes().
 *
 * Usage:
 *   node scripts/migrate-atlas-partial-indexes.mjs           (dry-run only)
 *   node scripts/migrate-atlas-partial-indexes.mjs --apply   (requires user approval)
 */
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const backendDir = path.resolve(process.cwd(), "backend");

const APPLY = process.argv.includes("--apply");

export const TARGETS = [
  {
    collection: "sessions",
    indexName: "user_1_idempotencyKey_1",
    key: { user: 1, idempotencyKey: 1 },
    field: "idempotencyKey",
  },
  {
    collection: "mock_interviews",
    indexName: "user_1_createIdempotencyKey_1",
    key: { user: 1, createIdempotencyKey: 1 },
    field: "createIdempotencyKey",
  },
];

/**
 * Execute dry-run inspection or zero-gap partial-index swap against `db`.
 */
export const migratePartialIndexes = async (db, { apply = false } = {}) => {
  const plan = [];

  for (const target of TARGETS) {
      const coll = db.collection(target.collection);
      const indexes = await coll.indexes();
      const tempName = `${target.indexName}_partial`;
      const tempKey = { user: 1, [target.field]: -1 };
      const existing = indexes.find((i) => i.name === target.indexName);
      const existingTemp = indexes.find((i) => i.name === tempName);
      const partialSpec = { [target.field]: { $type: "string" } };
      const isCanonicalPartial = Boolean(
        existing &&
          existing.unique &&
          existing.partialFilterExpression?.[target.field]?.$type === "string"
      );
      const hasLegacyConflict = Boolean(
        existing && existing.unique && !existing.partialFilterExpression
      );
      const isMissingCanonical = !existing;

      const duplicates = await coll
        .aggregate([
          { $match: { [target.field]: { $type: "string" } } },
          { $group: { _id: { user: "$user", key: `$${target.field}` }, count: { $sum: 1 } } },
          { $match: { count: { $gt: 1 } } },
        ])
        .toArray();

      const actionRequired =
        hasLegacyConflict || isMissingCanonical || !isCanonicalPartial || Boolean(existingTemp);

      const item = {
        collection: target.collection,
        indexName: target.indexName,
        existingSparseUnique: Boolean(existing?.sparse),
        existingPartialFilter: existing?.partialFilterExpression || null,
        existingTempIndex: Boolean(existingTemp),
        duplicateNonNullPairs: duplicates.length,
        actionRequired,
        strategy: hasLegacyConflict ? "zero_gap_temp_swap" : "idempotent_ensure_canonical",
        applied: false,
      };

      if (apply && actionRequired) {
        if ((hasLegacyConflict || isMissingCanonical || !isCanonicalPartial) && duplicates.length > 0) {
          throw new Error(
            `Aborting ${target.collection}: ${duplicates.length} duplicate non-null string key(s) detected.`
          );
        }

        if (hasLegacyConflict) {
          // Zero-gap swap: tempKey uses descending secondary field so it can coexist
          // alongside BOTH the legacy sparse index and the rebuilt canonical partial index.
          if (!existingTemp) {
            await coll.createIndex(tempKey, {
              name: tempName,
              unique: true,
              partialFilterExpression: partialSpec,
            });
          }
          await coll.dropIndex(target.indexName);
          await coll.createIndex(target.key, {
            name: target.indexName,
            unique: true,
            partialFilterExpression: partialSpec,
          });
          await coll.dropIndex(tempName);
        } else {
          if (!isCanonicalPartial) {
            if (existing) {
              if (!existingTemp) {
                await coll.createIndex(tempKey, {
                  name: tempName,
                  unique: true,
                  partialFilterExpression: partialSpec,
                });
              }
              await coll.dropIndex(target.indexName);
            }
            await coll.createIndex(target.key, {
              name: target.indexName,
              unique: true,
              partialFilterExpression: partialSpec,
            });
          }
          const refreshed = await coll.indexes();
          if (refreshed.some((i) => i.name === tempName)) {
            await coll.dropIndex(tempName);
          }
        }

        const afterIndexes = await coll.indexes();
        const canonicalAfter = afterIndexes.find((i) => i.name === target.indexName);
        item.resultingPartialFilter = canonicalAfter?.partialFilterExpression || null;
        item.tempIndexCleaned = !afterIndexes.some((i) => i.name === tempName);
        item.applied = true;
      }

    plan.push(item);
  }

  return plan;
};

const run = async () => {
  require(path.join(backendDir, "node_modules/dotenv")).config({
    path: path.join(backendDir, ".env"),
  });
  const mongoose = require(path.join(backendDir, "node_modules/mongoose"));

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not configured in backend/.env");
  }

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    const plan = await migratePartialIndexes(mongoose.connection.db, { apply: APPLY });

    console.log(
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          mode: APPLY ? "APPLIED" : "DRY_RUN",
          plan,
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
};

const isDirectExecution =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  run().catch((err) => {
    console.error("Migration failed (sanitized):", err?.message || err);
    process.exit(1);
  });
}
