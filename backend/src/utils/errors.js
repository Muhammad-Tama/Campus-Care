export class AppError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/**
 * Map PostgreSQL integrity errors (SQLSTATE class 23) to frontend-compatible error codes.
 */
export function mapPgError(error, context = {}) {
  if (error instanceof AppError) return error;
  if (error?.code === "23505") {
    if (error.constraint === "users_email_uq") {
      return new AppError("Email sudah terdaftar", 409);
    }
    return new AppError(context.duplicateCode || "DUPLICATE", 409);
  }
  if (error?.code === "23503") {
    if (context.foreignKeyCode) {
      return new AppError(context.foreignKeyCode, context.foreignKeyStatus || 409);
    }
    return new AppError("DATA_MISSING", 400);
  }
  if (error?.code === "23514" || error?.code === "23502" || error?.code === "22P02") {
    return new AppError("REQUIRED", 400);
  }
  return error;
}
