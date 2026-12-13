import { Router } from "express";
import { query, withTransaction } from "../config/db.js";
import { loadFullUserById, requireAuth } from "../middleware/auth.js";
import { acceptOptionalImage, removeUploadedFile } from "../middleware/upload.js";
import { passwordHash } from "../utils/crypto.js";
import { AppError, mapPgError } from "../utils/errors.js";
import { serializeUser } from "../utils/serializers.js";

const router = Router();
const REPORTER_TYPES = new Set(["Mahasiswa", "Dosen", "Tenaga Kependidikan"]);

router.patch(
  "/",
  requireAuth(),
  acceptOptionalImage("avatar"),
  async (req, res, next) => {
    const newFilename = req.uploadedFilePath;
    let oldAvatarToDelete = null;

    try {
      const user = req.user;
      const body = req.parsedBody || {};
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const phone = String(body.phone || "").trim();

      if (!name || name.length > 100 || !email || email.length > 254 || phone.length > 30) {
        throw new AppError("REQUIRED", 400);
      }

      await withTransaction(async (client) => {
        const currentRes = await client.query(
          `SELECT id, email, password_hash, avatar_path FROM users WHERE id = $1 FOR UPDATE`,
          [user.id]
        );
        const current = currentRes.rows[0];
        if (!current) throw new AppError("FORBIDDEN", 403);

        let nextHash = current.password_hash;
        if (email !== current.email) {
          const currentPassword = String(body.currentPassword || "");
          if (
            !currentPassword ||
            passwordHash(current.email, currentPassword) !== current.password_hash
          ) {
            throw new AppError("Sandi saat ini salah", 400);
          }
          const dup = await client.query(
            `SELECT 1 FROM users WHERE email = $1 AND id <> $2`,
            [email, user.id]
          );
          if (dup.rowCount > 0) {
            throw new AppError("Email sudah terdaftar", 409);
          }
          nextHash = passwordHash(email, currentPassword);
        }

        let nextAvatar = current.avatar_path;
        if (newFilename) {
          oldAvatarToDelete = current.avatar_path;
          nextAvatar = newFilename;
        } else if (body.removeAvatar === true) {
          oldAvatarToDelete = current.avatar_path;
          nextAvatar = null;
        }

        await client.query(
          `UPDATE users
              SET name = $1, email = $2, password_hash = $3, phone = $4, avatar_path = $5
            WHERE id = $6`,
          [name, email, nextHash, phone || null, nextAvatar, user.id]
        );

        if (user.role === "Petugas") {
          const skills = String(body.skills || "").trim();
          if (skills.length > 160) throw new AppError("REQUIRED", 400);
          await client.query(
            `UPDATE officer_profiles SET skills = $1 WHERE user_id = $2`,
            [skills, user.id]
          );
        } else if (user.role === "Pelapor") {
          const locked = Boolean(user.academic_id);
          const reporterType = locked ? user.reporter_type : String(body.reporterType || "");
          const academicId = locked ? user.academic_id : String(body.academicId || "").trim();
          const faculty = String(body.faculty || "").trim();
          const program = String(body.program || "").trim();

          if (reporterType || academicId) {
            if (
              !REPORTER_TYPES.has(reporterType) ||
              !academicId ||
              academicId.length > 30 ||
              (reporterType === "Mahasiswa" && !program)
            ) {
              throw new AppError("REQUIRED", 400);
            }
          }

          await client.query(
            `UPDATE reporter_profiles
                SET reporter_type = $1, academic_id = $2, faculty = $3, program = $4
              WHERE user_id = $5`,
            [
              reporterType || null,
              academicId || null,
              faculty || null,
              program || null,
              user.id,
            ]
          );
        }
      });

      if (oldAvatarToDelete && oldAvatarToDelete !== newFilename) {
        removeUploadedFile(oldAvatarToDelete);
      }

      const updatedUser = await loadFullUserById(user.id);
      res.json({ user: serializeUser(updatedUser, req) });
    } catch (error) {
      if (newFilename) removeUploadedFile(newFilename);
      next(mapPgError(error));
    }
  }
);

router.patch("/password", requireAuth(), async (req, res, next) => {
  try {
    const user = req.user;
    const currentPassword = String(req.body?.currentPassword || "");
    const password = String(req.body?.password || "");
    const confirm = String(req.body?.confirm || "");

    if (!password || password.length < 8 || !password.trim()) {
      throw new AppError("Sandi minimal 8 karakter", 400);
    }
    if (password !== confirm) {
      throw new AppError("Konfirmasi sandi tidak cocok", 400);
    }

    const rowRes = await query(`SELECT password_hash FROM users WHERE id = $1`, [user.id]);
    const currentHash = rowRes.rows[0]?.password_hash;
    if (!currentPassword || currentHash !== passwordHash(user.email, currentPassword)) {
      throw new AppError("Sandi saat ini salah", 400);
    }

    await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
      passwordHash(user.email, password),
      user.id,
    ]);
    res.status(204).end();
  } catch (error) {
    next(mapPgError(error));
  }
});

export default router;
