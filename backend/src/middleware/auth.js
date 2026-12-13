import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { query } from "../config/db.js";
import { AppError } from "../utils/errors.js";

const ROLE_CANONICAL = {
  admin: "Admin",
  petugas: "Petugas",
  pelapor: "Pelapor",
};

export function signSessionToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      mustChangePassword: Boolean(user.must_change_password),
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function setSessionCookie(res, token) {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    sameSite: env.isProd ? "none" : "lax",
    secure: env.isProd,
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    sameSite: env.isProd ? "none" : "lax",
    secure: env.isProd,
    path: "/",
  });
}

export async function loadFullUserById(userId) {
  const result = await query(
    `SELECT u.id, u.name, u.email, u.phone, u.avatar_path, u.role, u.active, u.must_change_password,
            ap.job_title,
            op.skills,
            rp.reporter_type, rp.academic_id, rp.faculty, rp.program
       FROM users u
       LEFT JOIN admin_profiles ap ON ap.user_id = u.id
       LEFT JOIN officer_profiles op ON op.user_id = u.id
       LEFT JOIN reporter_profiles rp ON rp.user_id = u.id
      WHERE u.id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

/**
 * Attach authenticated user (if valid JWT cookie exists and user is active).
 */
export async function attachAuth(req, _res, next) {
  try {
    const token = req.cookies?.[env.cookieName];
    if (!token) return next();
    const payload = jwt.verify(token, env.jwtSecret);
    if (!payload?.sub) return next();
    const user = await loadFullUserById(payload.sub);
    if (!user || !user.active) return next();
    req.user = user;
    return next();
  } catch {
    return next();
  }
}

/**
 * Require a logged-in active user. By default blocks limited sessions (mustChangePassword=true).
 */
export function requireAuth({ allowInitialPassword = false } = {}) {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError("UNAUTHORIZED", 401));
    if (!allowInitialPassword && req.user.must_change_password) {
      return next(new AppError("FORBIDDEN", 403));
    }
    return next();
  };
}

/**
 * Require one of the specified roles (supports 'admin'/'Admin', 'petugas'/'Petugas', 'pelapor'/'Pelapor').
 */
export function requireRole(...roles) {
  const allowed = new Set(
    roles.map((r) => ROLE_CANONICAL[String(r).toLowerCase()] || r)
  );
  return (req, _res, next) => {
    if (!req.user) return next(new AppError("UNAUTHORIZED", 401));
    if (req.user.must_change_password || !allowed.has(req.user.role)) {
      return next(new AppError("FORBIDDEN", 403));
    }
    return next();
  };
}
