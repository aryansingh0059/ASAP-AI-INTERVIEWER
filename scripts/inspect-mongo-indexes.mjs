/**
 * Read-Only MongoDB Atlas Index & Duplicate Dry-Run Inspector (Task 6).
 * NEVER exposes MONGO_URI or modifies/drops any index or document.
 */
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const backendDir = path.resolve(process.cwd(), "backend");

require(path.join(backendDir, "node_modules/dotenv")).config({
  path: path.join(backendDir, ".env"),
});
const mongoose = require(path.join(backendDir, "node_modules/mongoose"));

const checkCollection = async (db, collName, keyField) => {
  const exists = await db.listCollections({ name: collName }).hasNext();
  if (!exists) {
    return { collection: collName, exists: false, indexes: [], conflicts: [], duplicates: [] };
  }

  const coll = db.collection(collName);
  const indexes = await coll.indexes();
  const docCount = await coll.countDocuments();
  const nullCount = await coll.countDocuments({
    $or: [{ [keyField]: null }, { [keyField]: { $exists: false } }],
  });

  // Legacy conflict: unique + sparse WITHOUT partialFilterExpression on { user: 1, [keyField]: 1 }
  const conflicts = indexes.filter(
    (idx) =>
      idx.key &&
      idx.key.user === 1 &&
      idx.key[keyField] === 1 &&
      idx.unique === true &&
      !idx.partialFilterExpression
  );

  const duplicates = await coll
    .aggregate([
      { $match: { [keyField]: { $type: "string" } } },
      { $group: { _id: { user: "$user", key: `$${keyField}` }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ])
    .toArray();

  return {
    collection: collName,
    exists: true,
    docCount,
    nullOrMissingKeyDocs: nullCount,
    indexes: indexes.map((i) => ({
      name: i.name,
      key: i.key,
      unique: Boolean(i.unique),
      sparse: Boolean(i.sparse),
      partialFilterExpression: i.partialFilterExpression || null,
    })),
    legacyConflicts: conflicts.map((c) => c.name),
    duplicateStringKeysCount: duplicates.length,
    migrationRequired: conflicts.length > 0,
  };
};

const run = async () => {
  if (!process.env.MONGO_URI) {
    console.log(JSON.stringify({ status: "skipped", reason: "MONGO_URI not configured" }, null, 2));
    return;
  }

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    const db = mongoose.connection.db;
    const sessionsReport = await checkCollection(db, "sessions", "idempotencyKey");
    const mockInterviewsReport = await checkCollection(
      db,
      "mock_interviews",
      "createIdempotencyKey"
    );

    console.log(
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          mode: "read-only-dry-run",
          sessions: sessionsReport,
          mock_interviews: mockInterviewsReport,
          overallMigrationRequired:
            sessionsReport.migrationRequired || mockInterviewsReport.migrationRequired,
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
};

run().catch((err) => {
  console.error("Atlas inspection error (sanitized):", err?.name || "Error", err?.message || "");
  process.exit(1);
});
