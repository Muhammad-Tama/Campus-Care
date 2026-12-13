import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

const ALLOWED_MIME_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
};

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png"]);
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function hasSupabaseStorage() {
  return Boolean(env.supabase.url && env.supabase.serviceRoleKey);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mimeOk = Boolean(ALLOWED_MIME_EXT[file.mimetype]);
    const extOk = !ext || ALLOWED_EXTENSIONS.has(ext);
    if (!mimeOk || !extOk) {
      return cb(new AppError("Foto tidak valid", 400));
    }
    return cb(null, true);
  },
});

async function persistUploadedFile(file) {
  const ext = ALLOWED_MIME_EXT[file.mimetype] || ".jpg";
  const filename = `${crypto.randomUUID()}${ext}`;

  if (hasSupabaseStorage()) {
    const bucket = encodeURIComponent(env.supabase.bucket);
    const uploadUrl = `${env.supabase.url}/storage/v1/object/${bucket}/${filename}`;
    const response = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.supabase.serviceRoleKey}`,
        apikey: env.supabase.serviceRoleKey,
        "Content-Type": file.mimetype,
        "x-upsert": "true",
      },
      body: file.buffer,
    });
    if (!response.ok) {
      throw new AppError("API_REQUEST_FAILED", 502);
    }
    return `${env.supabase.url}/storage/v1/object/public/${bucket}/${filename}`;
  }

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(UPLOADS_DIR, filename), file.buffer);
  return filename;
}

/**
 * Accepts either `application/json` OR `multipart/form-data` (with JSON in `data` and image in `fieldName`).
 */
export function acceptOptionalImage(fieldName) {
  const single = upload.single(fieldName);
  return (req, res, next) => {
    if (!req.is("multipart/form-data")) {
      req.parsedBody = req.body && typeof req.body === "object" ? req.body : {};
      return next();
    }
    single(req, res, async (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          return next(new AppError("Foto tidak valid", 400));
        }
        return next(err);
      }
      try {
        const rawData = req.body?.data;
        if (typeof rawData === "string" && rawData.trim()) {
          req.parsedBody = JSON.parse(rawData);
        } else {
          const { data: _ignored, ...rest } = req.body || {};
          req.parsedBody = rest;
        }
        if (req.file) {
          req.uploadedFilePath = await persistUploadedFile(req.file);
        }
        return next();
      } catch (error) {
        if (req.uploadedFilePath) removeUploadedFile(req.uploadedFilePath);
        if (error instanceof AppError) return next(error);
        return next(new AppError("REQUIRED", 400));
      }
    });
  };
}

export function removeUploadedFile(filePathOrUrl) {
  if (!filePathOrUrl) return;
  if (hasSupabaseStorage()) {
    const prefix = `${env.supabase.url}/storage/v1/object/public/${encodeURIComponent(env.supabase.bucket)}/`;
    if (filePathOrUrl.startsWith(prefix)) {
      const objectName = filePathOrUrl.slice(prefix.length);
      const deleteUrl = `${env.supabase.url}/storage/v1/object/${encodeURIComponent(env.supabase.bucket)}/${objectName}`;
      fetch(deleteUrl, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${env.supabase.serviceRoleKey}`,
          apikey: env.supabase.serviceRoleKey,
        },
      }).catch(() => {});
      return;
    }
  }
  if (/^https?:\/\/|^data:/i.test(filePathOrUrl)) return;
  const safeName = path.basename(filePathOrUrl);
  const fullPath = path.join(UPLOADS_DIR, safeName);
  fs.promises.unlink(fullPath).catch(() => {});
}
