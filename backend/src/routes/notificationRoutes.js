import { Router } from "express";
import { query, withTransaction } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError } from "../utils/errors.js";
import { serializeNotification } from "../utils/serializers.js";

const router = Router();

router.get("/", requireAuth(), async (req, res, next) => {
  try {
    const unreadOnly = req.query.unread === "true";
    const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || "20"), 10) || 20));
    const offset = (page - 1) * limit;

    const params = [req.user.id];
    const unreadClause = unreadOnly ? "AND n.is_read = FALSE" : "";

    const [countRes, rowsRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total
           FROM notifications n
          WHERE n.recipient_id = $1 ${unreadClause}`,
        params
      ),
      query(
        `SELECT n.*, u.role AS recipient_role
           FROM notifications n
           JOIN users u ON u.id = n.recipient_id
          WHERE n.recipient_id = $1 ${unreadClause}
          ORDER BY n.created_at DESC, n.id DESC
          LIMIT $2 OFFSET $3`,
        [req.user.id, limit, offset]
      ),
    ]);

    const total = countRes.rows[0]?.total || 0;
    res.json({
      items: rowsRes.rows.map((row) => serializeNotification(row)),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    next(error);
  }
});

router.post("/actions", requireAuth(), async (req, res, next) => {
  try {
    const { operation, ids } = req.body || {};
    if (!["markRead", "remove", "removeRead"].includes(operation)) {
      throw new AppError("FORBIDDEN", 403);
    }

    const hasScope = Array.isArray(ids);
    const numericIds = hasScope
      ? ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
      : [];

    if (hasScope && numericIds.length === 0) {
      return res.status(204).end();
    }

    await withTransaction(async (client) => {
      if (operation === "markRead") {
        if (hasScope) {
          await client.query(
            `UPDATE notifications SET is_read = TRUE WHERE recipient_id = $1 AND id = ANY($2::bigint[])`,
            [req.user.id, numericIds]
          );
        } else {
          await client.query(
            `UPDATE notifications SET is_read = TRUE WHERE recipient_id = $1 AND is_read = FALSE`,
            [req.user.id]
          );
        }
      } else if (operation === "remove") {
        if (hasScope) {
          await client.query(
            `DELETE FROM notifications WHERE recipient_id = $1 AND id = ANY($2::bigint[])`,
            [req.user.id, numericIds]
          );
        } else {
          await client.query(
            `DELETE FROM notifications WHERE recipient_id = $1`,
            [req.user.id]
          );
        }
      } else if (operation === "removeRead") {
        if (hasScope) {
          await client.query(
            `DELETE FROM notifications WHERE recipient_id = $1 AND is_read = TRUE AND id = ANY($2::bigint[])`,
            [req.user.id, numericIds]
          );
        } else {
          await client.query(
            `DELETE FROM notifications WHERE recipient_id = $1 AND is_read = TRUE`,
            [req.user.id]
          );
        }
      }
    });

    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default router;
