import crypto from "node:crypto";

const REPORT_ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * Compute SHA-256 hash of `email.toLowerCase().trim() + "|" + password`.
 * Matches frontend mock authService and 02_seed_testing_accounts.sql.
 */
export function passwordHash(email, password) {
  const normalized = `${String(email || "").trim().toLowerCase()}|${String(password || "")}`;
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

/**
 * Generate a report ID matching `^CC-[A-Z0-9]{8}$`.
 */
export function generateReportId() {
  const bytes = crypto.randomBytes(8);
  let suffix = "";
  for (let i = 0; i < 8; i += 1) {
    suffix += REPORT_ID_CHARS[bytes[i] % REPORT_ID_CHARS.length];
  }
  return `CC-${suffix}`;
}

/**
 * Generate a prefixed user ID (`PLP-...` for Pelapor, `PTG-...` for Petugas).
 */
export function generateUserId(prefix) {
  return `${prefix}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
}
