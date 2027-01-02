import express from "express";
import helmet  from "helmet";
import cors    from "cors";
import morgan  from "morgan";
import rateLimit from "express-rate-limit";
import path   from "path";
import { fileURLToPath } from "url";

import apiRoutes from "./routes/index.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { config } from "./config/env.js";
import { razorpayWebhook } from "./controllers/paymentController.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  // ── Security headers ────────────────────────────────────────────────────
  app.use(helmet());

  // ── CORS ────────────────────────────────────────────────────────────────
  // Allowed origins in priority order:
  //   1. CLIENT_URL env var (set this in Vercel to your frontend URL)
  //   2. Any *.vercel.app preview URL (covers all branch/preview deployments)
  //   3. Local dev ports
  app.use(
    cors({
      origin: (origin, cb) => {
        // Allow server-to-server / curl / Postman (no origin header).
        if (!origin) return cb(null, true);

        const explicit = [
          config.clientUrl,
          "http://localhost:5173",
          "http://localhost:5174",
          "http://localhost:5175",
        ].filter(Boolean);

        if (explicit.includes(origin)) return cb(null, true);

        // Allow any Vercel preview / production deployment automatically.
        if (origin.endsWith(".vercel.app")) return cb(null, true);

        return cb(new Error(`CORS: origin ${origin} not allowed`));
      },
      credentials: true,
    })
  );

  // ── Razorpay webhook — raw body BEFORE JSON parser ──────────────────────
  app.post(
    "/api/payments/webhook",
    express.raw({ type: "application/json", limit: "1mb" }),
    razorpayWebhook
  );

  // ── Body parsers ─────────────────────────────────────────────────────────
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  // ── Logging — use combined in prod (structured), dev format locally ──────
  if (config.env === "production") {
    app.use(morgan("combined"));
  } else if (config.env !== "test") {
    app.use(morgan("dev"));
  }

  // ── Rate limiting on auth routes ─────────────────────────────────────────
  if (config.env !== "test") {
    app.use(
      "/api/auth",
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 50,
        standardHeaders: true,
        legacyHeaders: false,
      })
    );
  }

  // ── Static uploads ───────────────────────────────────────────────────────
  // On Vercel the filesystem is ephemeral; uploads are handled by Cloudinary.
  // This only serves locally when an uploads/ directory exists.
  if (process.env.VERCEL !== "1") {
    app.use("/uploads", express.static(path.join(__dirname, "uploads")));
  }

  // ── API routes ───────────────────────────────────────────────────────────
  app.use("/api", apiRoutes);

  // ── 404 + global error handler ───────────────────────────────────────────
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export default createApp;
