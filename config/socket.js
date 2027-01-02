import { Server } from "socket.io";
import { config } from "./env.js";   // ← import must come BEFORE use

let io = null;

/**
 * Attach Socket.IO to an HTTP server.
 * On Vercel serverless this is a no-op because there is no persistent
 * HTTP server — the handler is invoked per-request.
 */
export function initSocket(httpServer) {
  // Socket.IO requires a persistent server — not available on Vercel.
  if (process.env.VERCEL === "1") {
    console.log("[socket] Skipping Socket.IO — running on Vercel serverless.");
    return null;
  }

  io = new Server(httpServer, {
    cors: { origin: config.clientUrl, credentials: true },
  });

  io.on("connection", (socket) => {
    const token = socket.handshake.auth?.token;
    try {
      socket.join(String(token || "anon"));
    } catch {
      socket.disconnect();
    }
  });

  return io;
}

export function getIO() {
  return io;
}

/** Emit a notification event to a single user's room. */
export function emitToUser(userId, event, payload) {
  if (io) io.to(String(userId)).emit(event, payload);
}
