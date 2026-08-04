import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = extensionForMime(file.mimetype) ?? path.extname(file.originalname);
    cb(null, `${randomUUID()}${ext.toLowerCase()}`);
  },
});

export const uploadMemoryImage = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error("Only JPEG, PNG, WebP, or GIF images are allowed."));
      return;
    }
    cb(null, true);
  },
}).single("image");

export function extensionForMime(mime: string): string | null {
  switch (mime) {
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    case "image/gif":
      return ".gif";
    default:
      return null;
  }
}

export function mimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".jpg":
    case ".jpeg":
    default:
      return "image/jpeg";
  }
}

/** Absolute filesystem path for a stored upload filename. */
export function resolveUploadPath(storedName: string): string {
  const base = path.basename(storedName);
  return path.join(UPLOADS_DIR, base);
}

/** Delete uploaded image files (keeps the uploads directory). */
export async function clearUploads(): Promise<void> {
  const entries = await fs.promises.readdir(UPLOADS_DIR, {
    withFileTypes: true,
  });
  await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isFile()) return;
      if (entry.name === ".gitkeep") return;
      await fs.promises.unlink(path.join(UPLOADS_DIR, entry.name));
    }),
  );
}
