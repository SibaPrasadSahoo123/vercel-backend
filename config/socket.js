import { Server } from "socket.io";
import { config } from "./env.js";   // ← import must come BEFORE use

let io = null;

/**
 * Attach Socket.IO to the Express server returned by app.listen().
 * On Vercel serverless this is a no-op because there is no persistent
 * server — the handler is invoked per-request.
 */
export function initSocket(server) {
  // Socket.IO requires a persistent server — not available on Vercel.
  if (process.env.VERCEL === "1") {
    console.log("[socket] Skipping Socket.IO — running on Vercel serverless.");
    return null;
  }

  io = new Server(server, {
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
