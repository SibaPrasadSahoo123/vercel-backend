/**
 * Medicure AI — Entry point
 * ===========================
 * Works in two modes:
 *
 *  Vercel serverless  (VERCEL=1)
 *    Export default `handler` is the Vercel function invoked per request.
 *    Socket.IO is not used (no persistent HTTP server).
 *
 *  Local development  (!VERCEL)
 *    Starts a real HTTP server with Socket.IO on PORT (default 5000).
 */

import { connectDB } from "./config/db.js";
import createApp    from "./app.js";

// ── Shared app instance (module-level — reused across warm invocations) ──
const app = createApp();

// ── Shared connection promise — prevents multiple Mongoose connections ───
let _dbPromise = null;
function ensureDB() {
  if (!_dbPromise) {
    _dbPromise = connectDB().catch((err) => {
      _dbPromise = null; // allow retry on next request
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
    return res.status(500).json({
      success: false,
      message: "Server error — please try again.",
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
//  Local development server
// ════════════════════════════════════════════════════════════════════════════
if (process.env.VERCEL !== "1") {
  const { default: http }      = await import("http");
  const { config }             = await import("./config/env.js");
  const { initSocket }         = await import("./config/socket.js");

  async function start() {
    try {
      await ensureDB();
      console.log("[db] connected to MongoDB Atlas");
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
  }

  start();
}
