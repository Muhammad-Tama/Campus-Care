import { Router } from "express";
import { withTransaction, query } from "../config/db.js";
import {
  clearSessionCookie,
  loadFullUserById,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from "../middleware/auth.js";
import { generateUserId, passwordHash } from "../utils/crypto.js";
import { AppError, mapPgError } from "../utils/errors.js";
import { serializeUser } from "../utils/serializers.js";

const router = Router();
const REPORTER_TYPES = new Set(["Mahasiswa", "Dosen", "Tenaga Kependidikan"]);

function validateEmail(raw) {
  const email = String(raw || "").trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError("REQUIRED", 400);
  }
  return email;
}

function validateNewPassword(password, confirm) {
  const pwd = String(password || "");
  if (!pwd || pwd.length < 8 || !pwd.trim()) {
    throw new AppError("Sandi minimal 8 karakter", 400);
  }
  if (pwd !== String(confirm || "")) {
    throw new AppError("Konfirmasi sandi tidak cocok", 400);
  }
  return pwd;
}

router.post("/login", async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      throw new AppError("REQUIRED", 400);
    }

    const hash = passwordHash(email, password);
    const result = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar_path, u.role, u.active, u.must_change_password,
              ap.job_title, op.skills, rp.reporter_type, rp.academic_id, rp.faculty, rp.program
         FROM users u
         LEFT JOIN admin_profiles ap ON ap.user_id = u.id
         LEFT JOIN officer_profiles op ON op.user_id = u.id
         LEFT JOIN reporter_profiles rp ON rp.user_id = u.id
        WHERE u.email = $1 AND u.password_hash = $2 AND u.active = TRUE`,
      [email, hash]
    );

    const user = result.rows[0];
    if (!user) {
      throw new AppError("Email atau sandi salah", 401);
    }

    const token = signSessionToken(user);
    setSessionCookie(res, token);
    res.json({ user: serializeUser(user, req) });
  } catch (error) {
    next(error);
  }
});

router.post("/register", async (req, res, next) => {
  try {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    const password = String(body.password || "");
    const confirm = String(body.confirm || "");

    if (!name || name.length > 100 || password !== confirm) {
      throw new AppError("Periksa nama dan konfirmasi sandi", 400);
    }
    if (password.length < 8 || !password.trim()) {
      throw new AppError("Sandi minimal 8 karakter", 400);
    }

    const email = validateEmail(body.email);
    const phone = String(body.phone || "").trim();
    const reporterType = String(body.reporterType || "");
    const academicId = String(body.academicId || "").trim();
    const faculty = String(body.faculty || "").trim();
    const program = String(body.program || "").trim();

    if (
      !phone ||
      phone.length > 30 ||
      !REPORTER_TYPES.has(reporterType) ||
      !academicId ||
      academicId.length > 30 ||
      !faculty ||
      faculty.length > 100 ||
      (reporterType === "Mahasiswa" && (!program || program.length > 100))
    ) {
      throw new AppError("REQUIRED", 400);
    }

    const hash = passwordHash(email, password);

    const createdId = await withTransaction(async (client) => {
      const existing = await client.query(`SELECT 1 FROM users WHERE email = $1`, [email]);
      if (existing.rowCount > 0) {
        throw new AppError("Email sudah terdaftar", 409);
      }

      const id = generateUserId("PLP");
      await client.query(
        `INSERT INTO users (id, name, email, password_hash, phone, role, active, must_change_password)
         VALUES ($1, $2, $3, $4, $5, 'Pelapor', TRUE, FALSE)`,
        [id, name, email, hash, phone]
      );
      await client.query(
        `INSERT INTO reporter_profiles (user_id, reporter_type, academic_id, faculty, program)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, reporterType, academicId, faculty, program || null]
      );
      return id;
    });

    const user = await loadFullUserById(createdId);
    const token = signSessionToken(user);
    setSessionCookie(res, token);
    res.status(201).json({ user: serializeUser(user, req) });
  } catch (error) {
    next(mapPgError(error));
  }
});

router.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

router.patch(
  "/initial-password",
  requireAuth({ allowInitialPassword: true }),
  async (req, res, next) => {
    try {
      const user = req.user;
      if (user.role !== "Petugas" || !user.must_change_password) {
        throw new AppError("FORBIDDEN", 403);
      }

      const currentPassword = String(req.body?.currentPassword || "");
      const newPassword = validateNewPassword(req.body?.password, req.body?.confirm);

      const currentRow = await query(`SELECT password_hash FROM users WHERE id = $1`, [user.id]);
      if (
        !currentPassword ||
        currentRow.rows[0]?.password_hash !== passwordHash(user.email, currentPassword)
      ) {
        throw new AppError("Sandi saat ini salah", 400);
      }
      if (newPassword === currentPassword) {
        throw new AppError("Sandi baru harus berbeda dari sandi awal", 400);
      }

      const newHash = passwordHash(user.email, newPassword);
      await query(
        `UPDATE users SET password_hash = $1, must_change_password = FALSE WHERE id = $2`,
        [newHash, user.id]
      );

      const updatedUser = await loadFullUserById(user.id);
      setSessionCookie(res, signSessionToken(updatedUser));
      res.status(204).end();
    } catch (error) {
      next(mapPgError(error));
    }
  }
);

export default router;
