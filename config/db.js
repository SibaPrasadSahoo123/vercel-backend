import mongoose from "mongoose";
import { config } from "./env.js";

/**
 * Connection cache — Vercel serverless functions reuse the same Node.js
 * process between warm invocations, so we keep the Mongoose connection object
 * in module scope. When the module is reloaded in a new cold-start the cache
 * is empty and we connect again.
 */
let cached = global.__mongoose_connection;
if (!cached) {
  cached = global.__mongoose_connection = { conn: null, promise: null };
}

/**
 * Connect Mongoose to MongoDB Atlas (or any URI).
 * - Reuses an existing open connection between warm serverless invocations.
 * - `uri` overrides config.mongoUri — used by tests with mongodb-memory-server.
 */
export async function connectDB(uri = config.mongoUri) {
  if (!uri) {
    throw new Error(
      "[db] MONGODB_URI is not set. Add it to server/.env (local) or Vercel environment variables (production)."
    );
  }

  // Return existing open connection.
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  // Return in-flight connection promise so concurrent cold-start calls
  // don't race and open multiple connections.
  if (!cached.promise) {
    mongoose.set("strictQuery", true);

    cached.promise = mongoose.connect(uri, {
      // Atlas-optimised settings for serverless:
      serverSelectionTimeoutMS: 10000,  // fail fast if Atlas is unreachable
      socketTimeoutMS:          45000,
      maxPoolSize:              5,      // keep pool small; serverless instances are short-lived
      minPoolSize:              0,
      connectTimeoutMS:         10000,
      retryWrites:              true,
    });
  }

  try {
    cached.conn = await cached.promise;
    if (config.env !== "production") {
      console.log("[db] connected to MongoDB Atlas");
    }
    return cached.conn;
  } catch (err) {
    cached.promise = null; // allow retry on next invocation
    throw err;
  }
}

/** Disconnect — used between test files. */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    cached.conn = null;
    cached.promise = null;
  }
}

/** Clear all collections — used between tests for isolation. */
export async function clearDB() {
  const collections = Object.keys(mongoose.connection.collections);
  await Promise.all(
    collections.map((name) => mongoose.connection.collections[name].deleteMany({}))
  );
}

export { mongoose };
