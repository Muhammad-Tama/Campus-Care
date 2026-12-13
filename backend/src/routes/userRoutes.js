import { Router } from "express";
import { query, withTransaction } from "../config/db.js";
import { requireRole } from "../middleware/auth.js";
import { generateUserId, passwordHash } from "../utils/crypto.js";
import { AppError, mapPgError } from "../utils/errors.js";
import { serializeUser } from "../utils/serializers.js";

const router = Router();
const MANAGED_ROLES = new Set(["Pelapor", "Petugas"]);
const REPORTER_TYPES = new Set(["Mahasiswa", "Dosen", "Tenaga Kependidikan"]);

router.get("/", requireRole("Admin"), async (req, res, next) => {
  try {
    const role = req.query.role ? String(req.query.role) : "";
    const search = String(req.query.search || "").trim();
    const activeParam = req.query.active ? String(req.query.active) : "";
    const reporterType = req.query.reporterType ? String(req.query.reporterType) : "";
    const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || "20"), 10) || 20));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (role && MANAGED_ROLES.has(role)) {
      params.push(role);
      conditions.push(`u.role = $${params.length}`);
    }
    if (activeParam === "yes" || activeParam === "true") {
      conditions.push(`u.active = TRUE`);
    } else if (activeParam === "no" || activeParam === "false") {
      conditions.push(`u.active = FALSE`);
    }
    if (reporterType) {
      params.push(reporterType);
      conditions.push(`rp.reporter_type = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(u.name ILIKE $${idx} OR u.email ILIKE $${idx} OR u.id ILIKE $${idx} OR COALESCE(op.skills, '') ILIKE $${idx})`
      );
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const [countRes, rowsRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total
           FROM users u
           LEFT JOIN officer_profiles op ON op.user_id = u.id
           LEFT JOIN reporter_profiles rp ON rp.user_id = u.id
          ${whereClause}`,
        params
      ),
      query(
        `SELECT u.id, u.name, u.email, u.phone, u.avatar_path, u.role, u.active, u.must_change_password,
                ap.job_title, op.skills, rp.reporter_type, rp.academic_id, rp.faculty, rp.program
           FROM users u
           LEFT JOIN admin_profiles ap ON ap.user_id = u.id
           LEFT JOIN officer_profiles op ON op.user_id = u.id
           LEFT JOIN reporter_profiles rp ON rp.user_id = u.id
          ${whereClause}
          ORDER BY u.created_at DESC, u.id ASC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    const total = countRes.rows[0]?.total || 0;
    res.json({
      items: rowsRes.rows.map((row) => serializeUser(row, req)),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    next(error);
  }
});

router.post("/technicians", requireRole("Admin"), async (req, res, next) => {
  try {
    const body = req.body || {};
    if (Object.hasOwn(body, "role")) {
      throw new AppError("FORBIDDEN", 403);
    }

    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const skills = String(body.skills || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const activeFlag = body.active;
    const password = String(body.password || "");
    const confirm = String(body.confirm || "");

    if (
      !name ||
      name.length > 100 ||
      !phone ||
      phone.length > 30 ||
      !skills ||
      skills.length > 160 ||
      !["yes", "no"].includes(activeFlag) ||
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      throw new AppError("REQUIRED", 400);
    }

    if (!password || password.length < 8 || !password.trim()) {
      throw new AppError("Sandi minimal 8 karakter", 400);
    }
    if (password !== confirm) {
      throw new AppError("Konfirmasi sandi tidak cocok", 400);
    }

    const hash = passwordHash(email, password);
    const id = await withTransaction(async (client) => {
      const dup = await client.query(`SELECT 1 FROM users WHERE email = $1`, [email]);
      if (dup.rowCount > 0) {
        throw new AppError("Email sudah terdaftar", 409);
      }

      const userId = generateUserId("PTG");
      await client.query(
        `INSERT INTO users (id, name, email, password_hash, phone, role, active, must_change_password)
         VALUES ($1, $2, $3, $4, $5, 'Petugas', $6, TRUE)`,
        [userId, name, email, hash, phone, activeFlag === "yes"]
      );
      await client.query(
        `INSERT INTO officer_profiles (user_id, skills) VALUES ($1, $2)`,
        [userId, skills]
      );
      return userId;
    });

    res.status(201).json({ id });
  } catch (error) {
    next(mapPgError(error));
  }
});

router.patch("/:id", requireRole("Admin"), async (req, res, next) => {
  try {
    const targetId = req.params.id;
    const body = req.body || {};
    if (["role", "password", "hash", "email"].some((key) => Object.hasOwn(body, key))) {
      throw new AppError("FORBIDDEN", 403);
    }

    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const activeFlag = body.active;

    if (!name || name.length > 100 || phone.length > 30 || !["yes", "no"].includes(activeFlag)) {
      throw new AppError("REQUIRED", 400);
    }
    const nextActive = activeFlag === "yes";

    await withTransaction(async (client) => {
      const targetRes = await client.query(
        `SELECT id, role FROM users WHERE id = $1 FOR UPDATE`,
        [targetId]
      );
      const target = targetRes.rows[0];
      if (!target || !MANAGED_ROLES.has(target.role)) {
        throw new AppError("DATA_MISSING", 404);
      }

      if (target.role === "Petugas") {
        const skills = String(body.skills || "").trim();
        if (skills.length > 160) throw new AppError("REQUIRED", 400);

        if (!nextActive) {
          const openRes = await client.query(
            `SELECT 1
               FROM assignments a
               JOIN reports r ON r.id = a.report_id
              WHERE a.officer_id = $1
                AND a.status IN ('offered', 'accepted')
                AND r.status IN ('Menunggu', 'Diproses')
              LIMIT 1`,
            [targetId]
          );
          if (openRes.rowCount > 0) {
            throw new AppError("PETUGAS_ASSIGNED", 409);
          }
        }

        await client.query(
          `UPDATE users SET name = $1, phone = $2, active = $3 WHERE id = $4`,
          [name, phone || null, nextActive, targetId]
        );
        await client.query(
          `UPDATE officer_profiles SET skills = $1 WHERE user_id = $2`,
          [skills, targetId]
        );
      } else {
        const reporterType = String(body.reporterType || "");
        const academicId = String(body.academicId || "").trim();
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
          `UPDATE users SET name = $1, phone = $2, active = $3 WHERE id = $4`,
          [name, phone || null, nextActive, targetId]
        );
        await client.query(
          `UPDATE reporter_profiles
              SET reporter_type = $1, academic_id = $2, faculty = $3, program = $4
            WHERE user_id = $5`,
          [
            reporterType || null,
            academicId || null,
            faculty || null,
            program || null,
            targetId,
          ]
        );
      }
    });

    res.status(204).end();
  } catch (error) {
    next(mapPgError(error));
  }
});

export default router;
