/**
 * Medicure AI — Entry point
 *
 * Vercel (VERCEL=1):  exports default `handler` — serverless function per request.
 * Local dev:          starts an HTTP server on PORT (default 5000).
 *
 * NOTE: No top-level await — Vercel @vercel/node does not support it in ES modules.
 * Dynamic imports are replaced with static imports; the local-dev branch is guarded
 * at runtime using an IIFE that runs only outside Vercel.
 */

import http from "http";
import { connectDB } from "./config/db.js";
import createApp    from "./app.js";
import { config }   from "./config/env.js";
import { initSocket } from "./config/socket.js";

// ── Shared app instance ───────────────────────────────────────────────────
const app = createApp();

// ── Shared connection promise (module-level — survives warm invocations) ──
let _dbPromise = null;
function ensureDB() {
  if (!_dbPromise) {
    _dbPromise = connectDB().catch((err) => {
      _dbPromise = null; // allow retry on next cold start
      throw err;
    });
  }
  return _dbPromise;
}

// ════════════════════════════════════════════════════════════════════════════
//  Vercel serverless handler  (exported for @vercel/node)
// ════════════════════════════════════════════════════════════════════════════
export default async function handler(req, res) {
  try {
    await ensureDB();
    return app(req, res);
  } catch (err) {
    console.error("[Vercel] handler error:", err?.message ?? err);
    return res.status(500).json({
      success: false,
      message: "Server error — please try again.",
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
//  Local development server  (skipped on Vercel)
// ════════════════════════════════════════════════════════════════════════════
if (process.env.VERCEL !== "1") {
  (async function start() {
    try {
      await ensureDB();
      console.log("[db] connected to MongoDB");
    } catch (err) {
      console.error("[startup] MongoDB connection failed:", err.message);
      console.error("[startup] Continuing without DB — API routes will error.");
    }

    const httpServer = http.createServer(app);
    initSocket(httpServer);

    httpServer.listen(config.port, () => {
      httpServer.keepAliveTimeout = 90000;
      httpServer.headersTimeout   = 95000;
      console.log(
        `[server] Medicure AI running on http://localhost:${config.port} (${config.env})`
      );
    });
  })();
}
