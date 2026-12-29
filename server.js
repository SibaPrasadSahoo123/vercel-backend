// import http from "http";
// import { config } from "./config/env.js";
// import { connectDB } from "./config/db.js";
// import { initSocket } from "./config/socket.js";
// import createApp from "./app.js";

// async function start() {
//   try {
//     await connectDB();
//   } catch (err) {
//     console.error("[startup] MongoDB connection failed:", err.message);
//     console.error("[startup] Continuing without DB — API routes that need Mongo will error.");
//   }

//   const app = createApp();
//   const httpServer = http.createServer(app);
//   initSocket(httpServer);

//   httpServer.listen(config.port, () => {
//     // Keep-alive timeout must exceed the longest AI request (55 s Gemini + overhead).
//     // Node's default is 5 s, which causes the client to see ECONNRESET on slow Gemini calls.
//     httpServer.keepAliveTimeout = 90000;
//     httpServer.headersTimeout    = 95000;
//     console.log(`[server] Medicure AI API running on http://localhost:${config.port} (${config.env})`);
//   });
// }

// start();


// import { connectDB } from "./config/db.js";
// import createApp from "./app.js";

// // Create the Express application
// const app = createApp();

// // Reuse the database connection between invocations
// let dbConnectionPromise;

// async function ensureDBConnection() {
//   if (!dbConnectionPromise) {
//     dbConnectionPromise = connectDB().catch((err) => {
//       dbConnectionPromise = null;
//       throw err;
//     });
//   }

//   return dbConnectionPromise;
// }

// // Vercel serverless function handler
// export default async function handler(req, res) {
//   try {
//     await ensureDBConnection();

//     return app(req, res);

//   } catch (err) {
//     console.error("[Vercel] Backend error:", err);

//     return res.status(500).json({
//       success: false,
//       message: "Backend database connection failed",
//     });
//   }
// }



import http from "http";
import { config } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { initSocket } from "./config/socket.js";
import createApp from "./app.js";

const app = createApp();

let dbConnectionPromise;

async function ensureDBConnection() {
  if (!dbConnectionPromise) {
    dbConnectionPromise = connectDB().catch((err) => {
      dbConnectionPromise = null;
      throw err;
    });
  }

  return dbConnectionPromise;
}

// Vercel serverless handler
export default async function handler(req, res) {
  try {
    await ensureDBConnection();
    return app(req, res);
  } catch (err) {
    console.error("[Vercel] Backend error:", err);

    return res.status(500).json({
      success: false,
      message: "Database connection failed",
    });
  }
}

// Local development server
if (process.env.VERCEL !== "1") {
  async function start() {
    try {
      await ensureDBConnection();
    } catch (err) {
      console.error("[startup] MongoDB connection failed:", err.message);
      console.error("[startup] Continuing without DB.");
    }

    const httpServer = http.createServer(app);

    initSocket(httpServer);

    httpServer.listen(config.port, () => {
      httpServer.keepAliveTimeout = 90000;
      httpServer.headersTimeout = 95000;

      console.log(
        `[server] Medicare AI running on http://localhost:${config.port}`
      );
    });
  }

  start();
}