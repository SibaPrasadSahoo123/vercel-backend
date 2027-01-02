import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { ApiError } from "../utils/ApiError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * On Vercel the filesystem outside /tmp is read-only, so we cannot write to
 * server/uploads/. We switch to memory storage in that environment. File
 * buffers are small enough for the OCR / STT use-case (max 25 MB) and are
 * passed straight to Cloudinary / Gemini and discarded.
 *
 * In local development we keep disk storage so existing tooling that reads
 * req.file.path continues to work without changes.
 */
const IS_VERCEL = process.env.VERCEL === "1";

// ── Disk storage (local development only) ────────────────────────────────

const UPLOAD_DIR = IS_VERCEL
  ? "/tmp/medicure_uploads"                                    // writable on Vercel
  : path.join(__dirname, "..", "uploads");

if (!IS_VERCEL) {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

// ── Extension helpers ─────────────────────────────────────────────────────

const AUDIO_EXT = {
  "audio/webm":  ".webm",
  "audio/mp4":   ".m4a",
  "audio/mpeg":  ".mp3",
  "audio/mp3":   ".mp3",
  "audio/wav":   ".wav",
  "audio/x-wav": ".wav",
  "audio/wave":  ".wav",
  "audio/ogg":   ".ogg",
  "audio/m4a":   ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/aac":   ".m4a",
};

export function audioExtensionFor(mimetype) {
  const base = (mimetype || "").split(";")[0].trim().toLowerCase();
  return AUDIO_EXT[base] ?? ".webm";
}

// ── Storage engine ────────────────────────────────────────────────────────

const storage = IS_VERCEL
  ? multer.memoryStorage()   // Vercel: keep in RAM, no disk writes
  : multer.diskStorage({
      destination: (_req, _file, cb) => {
        // /tmp is always writable; ensure it exists.
        if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        cb(null, UPLOAD_DIR);
      },
      filename: (_req, file, cb) => {
        const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        if (file.mimetype?.startsWith("audio/")) {
          return cb(null, `audio-${unique}${audioExtensionFor(file.mimetype)}`);
        }
        const ext = path.extname(file.originalname || "").toLowerCase();
        cb(null, `doc-${unique}${ext || ".bin"}`);
      },
    });

// ── File-type filter ──────────────────────────────────────────────────────

const ALLOWED_DOC_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
]);

const fileFilter = (_req, file, cb) => {
  const base = (file.mimetype || "").split(";")[0].trim().toLowerCase();
  if (base.startsWith("audio/")) return cb(null, true);
  if (ALLOWED_DOC_MIME.has(base)) return cb(null, true);
  cb(ApiError.badRequest(`File type not allowed: ${file.mimetype}`));
};

// ── Exported middleware ───────────────────────────────────────────────────

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
});

export { UPLOAD_DIR };
