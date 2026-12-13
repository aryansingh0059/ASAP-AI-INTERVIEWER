/**
 * interviewCheckpointer.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Provides a LangGraph checkpoint saver backed by MongoDB (`MongoDBSaver` from
 * `@langchain/langgraph-checkpoint-mongodb`) reusing Mongoose's MongoClient.
 * Supports dependency injection (`MemorySaver` fallback) for unit tests.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const mongoose = require("mongoose");
const { MemorySaver } = require("@langchain/langgraph");
const { MongoDBSaver } = require("@langchain/langgraph-checkpoint-mongodb");

let cachedSaver = null;
let setupPromise = null;
let cachedClient = null;

const getMongoCheckpointer = async ({
  mongooseInstance = mongoose,
  MongoDBSaverCtor = MongoDBSaver,
} = {}) => {
  const client =
    typeof mongooseInstance.connection?.getClient === "function"
      ? mongooseInstance.connection.getClient()
      : null;

  if (!client || mongooseInstance.connection?.readyState !== 1) {
    throw new Error("MongoDB connection must be active before initializing LangGraph checkpointer.");
  }

  if (cachedSaver && cachedClient === client) {
    if (setupPromise) await setupPromise;
    return cachedSaver;
  }

  // Mongoose 8 ships mongodb ~6.17 which lacks MongoClient.appendMetadata added in mongodb 6.21
  const saverClient =
    typeof client.appendMetadata === "function"
      ? client
      : {
          db: (...args) => client.db(...args),
          appendMetadata: () => {},
        };

  const dbName = mongooseInstance.connection?.db?.databaseName;
  const saver = new MongoDBSaverCtor({
    client: saverClient,
    dbName,
    checkpointCollectionName: "langgraph_checkpoints",
    checkpointWritesCollectionName: "langgraph_checkpoint_writes",
  });

  cachedClient = client;
  cachedSaver = saver;
  setupPromise =
    typeof saver.setup === "function" ? saver.setup().catch(() => {}) : Promise.resolve();
  await setupPromise;

  return cachedSaver;
};

const createInMemoryCheckpointer = () => new MemorySaver();

const resetCheckpointerCache = () => {
  cachedSaver = null;
  setupPromise = null;
  cachedClient = null;
};

module.exports = {
  getMongoCheckpointer,
  createInMemoryCheckpointer,
  resetCheckpointerCache,
};
