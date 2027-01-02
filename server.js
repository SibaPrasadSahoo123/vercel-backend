/**
 * Medicure AI — Entry point
 *
 * Vercel (VERCEL=1):  exports default `handler` — serverless per-request.
 *   • No Socket.IO (no persistent HTTP server on serverless).
 *   • DB connection is cached in module scope across warm invocations.
 *
 * Local dev (!VERCEL):  starts a real HTTP server with Socket.IO on PORT.
 *
 * Rules that make @vercel/node happy:
 *   • No top-level await.
 *   • All imports are static (no dynamic await import()).
 *   • IIFE wraps the local-dev branch so it never runs on Vercel.
 */

import http             from "http";
import { connectDB }    from "./config/db.js";
import createApp        from "./app.js";
import { config }       from "./config/env.js";

// ── App instance (reused across warm invocations) ─────────────────────────
const app = createApp();

// ── Connection promise (module-level — one connection per cold start) ─────
let _dbPromise = null;
function ensureDB() {
  if (!_dbPromise) {
    _dbPromise = connectDB().catch((err) => {
      _dbPromise = null; // reset so the next request can retry
      throw err;
    });
  }
  return _dbPromise;
}

// ════════════════════════════════════════════════════════════════════════════
//  Vercel serverless handler
// ════════════════════════════════════════════════════════════════════════════
export default async function handler(req, res) {
  try {
    await ensureDB();
    return app(req, res);
  } catch (err) {
    console.error("[Vercel] handler error:", err?.message ?? err);
    // Never leak stack traces to the client.
    return res.status(500).json({
      success: false,
      message: "Server error — please try again.",
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
//  Local development server  (never runs on Vercel)
// ════════════════════════════════════════════════════════════════════════════
if (process.env.VERCEL !== "1") {
  // Import socket only for local dev — not needed on serverless.
  (async function start() {
    const { initSocket } = await import("./config/socket.js");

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
