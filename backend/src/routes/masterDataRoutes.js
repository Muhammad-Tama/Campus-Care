import { Router } from "express";
import { query, withTransaction } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { loadLocationsTree } from "../services/workspaceService.js";
import { AppError, mapPgError } from "../utils/errors.js";

const router = Router();
const LEVELS = new Set(["building", "floor", "room"]);

function parsePositiveId(raw) {
  const num = Number.parseInt(String(raw || ""), 10);
  return Number.isInteger(num) && num > 0 ? num : null;
}

// --- CATEGORIES ---

router.get("/categories", requireAuth(), async (req, res, next) => {
  try {
    const search = String(req.query.search || "").trim();
    const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || "50"), 10) || 50));
    const offset = (page - 1) * limit;

    const params = [];
    let whereClause = "";
    if (search) {
      params.push(`%${search}%`);
      whereClause = `WHERE name ILIKE $1`;
    }

    const [countRes, rowsRes] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total FROM categories ${whereClause}`, params),
      query(
        `SELECT id, name, created_at, updated_at
           FROM categories
          ${whereClause}
          ORDER BY id ASC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    const total = countRes.rows[0]?.total || 0;
    res.json({
      items: rowsRes.rows.map((r) => ({ id: String(r.id), name: r.name })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    next(error);
  }
});

router.post("/categories", requireRole("Admin"), async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name || name.length > 80) {
      throw new AppError("REQUIRED", 400);
    }
    const inserted = await query(
      `INSERT INTO categories (name) VALUES ($1) RETURNING id, name`,
      [name]
    );
    res.status(201).json({ id: String(inserted.rows[0].id), name: inserted.rows[0].name });
  } catch (error) {
    next(mapPgError(error, { duplicateCode: "DUPLICATE" }));
  }
});

router.patch("/categories/:key", requireRole("Admin"), async (req, res, next) => {
  try {
    const key = String(req.params.key || "").trim();
    const name = String(req.body?.name || "").trim();
    if (!key || !name || name.length > 80) {
      throw new AppError("REQUIRED", 400);
    }
    const updated = await query(
      `UPDATE categories
          SET name = $1
        WHERE lower(btrim(name)) = lower(btrim($2))
        RETURNING id, name`,
      [name, key]
    );
    if (updated.rowCount === 0) {
      throw new AppError("DATA_MISSING", 404);
    }
    res.json({ id: String(updated.rows[0].id), name: updated.rows[0].name });
  } catch (error) {
    next(mapPgError(error, { duplicateCode: "DUPLICATE" }));
  }
});

router.delete("/categories/:key", requireRole("Admin"), async (req, res, next) => {
  try {
    const key = String(req.params.key || "").trim();
    if (!key) throw new AppError("REQUIRED", 400);
    const deleted = await query(
      `DELETE FROM categories WHERE lower(btrim(name)) = lower(btrim($1)) RETURNING id`,
      [key]
    );
    if (deleted.rowCount === 0) {
      throw new AppError("DATA_MISSING", 404);
    }
    res.status(204).end();
  } catch (error) {
    next(
      mapPgError(error, {
        foreignKeyCode: "Kategori sedang digunakan pada pengaduan.",
        foreignKeyStatus: 409,
      })
    );
  }
});

// --- LOCATIONS ---

router.get("/locations", requireAuth(), async (req, res, next) => {
  try {
    const search = String(req.query.search || "").trim().toLowerCase();
    const tree = await loadLocationsTree();
    if (!search) {
      return res.json({ items: tree });
    }
    const filtered = tree.flatMap((b) => {
      if (b.name.toLowerCase().includes(search) || b.mapAddress.toLowerCase().includes(search)) {
        return [b];
      }
      const floors = b.floors.flatMap((f) => {
        if (f.name.toLowerCase().includes(search)) return [f];
        const rooms = f.rooms.filter((r) => r.name.toLowerCase().includes(search));
        return rooms.length ? [{ ...f, rooms }] : [];
      });
      return floors.length ? [{ ...b, floors }] : [];
    });
    res.json({ items: filtered });
  } catch (error) {
    next(error);
  }
});

router.post("/locations/:level", requireRole("Admin"), async (req, res, next) => {
  try {
    const level = req.params.level;
    if (!LEVELS.has(level)) throw new AppError("DATA_MISSING", 404);

    const body = req.body || {};
    const name = String(body.name || "").trim();
    if (!name) throw new AppError("REQUIRED", 400);

    if (level === "building") {
      if (name.length > 100) throw new AppError("REQUIRED", 400);
      const mapAddress = body.mapAddress;
      if (mapAddress !== undefined && (typeof mapAddress !== "string" || mapAddress.trim().length > 255)) {
        throw new AppError("MAP_ADDRESS", 400);
      }
      const inserted = await query(
        `INSERT INTO buildings (name, map_address) VALUES ($1, $2) RETURNING id, name, map_address`,
        [name, mapAddress !== undefined ? mapAddress.trim() || null : null]
      );
      return res.status(201).json({
        id: String(inserted.rows[0].id),
        name: inserted.rows[0].name,
        mapAddress: inserted.rows[0].map_address || "",
      });
    }

    if (level === "floor") {
      if (name.length > 60) throw new AppError("REQUIRED", 400);
      const buildingId = parsePositiveId(body.buildingId);
      if (!buildingId) throw new AppError("DATA_MISSING", 404);
      const parent = await query(`SELECT id FROM buildings WHERE id = $1`, [buildingId]);
      if (parent.rowCount === 0) throw new AppError("DATA_MISSING", 404);

      const inserted = await query(
        `INSERT INTO floors (building_id, name) VALUES ($1, $2) RETURNING id, name`,
        [buildingId, name]
      );
      return res.status(201).json({ id: String(inserted.rows[0].id), name: inserted.rows[0].name });
    }

    // level === 'room'
    if (name.length > 100) throw new AppError("REQUIRED", 400);
    const buildingId = parsePositiveId(body.buildingId);
    const floorId = parsePositiveId(body.floorId);
    if (!floorId) throw new AppError("DATA_MISSING", 404);
    const parent = await query(
      `SELECT id FROM floors WHERE id = $1 ${buildingId ? "AND building_id = $2" : ""}`,
      buildingId ? [floorId, buildingId] : [floorId]
    );
    if (parent.rowCount === 0) throw new AppError("DATA_MISSING", 404);

    const inserted = await query(
      `INSERT INTO rooms (floor_id, name) VALUES ($1, $2) RETURNING id, name`,
      [floorId, name]
    );
    return res.status(201).json({ id: String(inserted.rows[0].id), name: inserted.rows[0].name });
  } catch (error) {
    next(mapPgError(error, { duplicateCode: "DUPLICATE" }));
  }
});

router.patch("/locations/:level/:id", requireRole("Admin"), async (req, res, next) => {
  try {
    const level = req.params.level;
    const id = parsePositiveId(req.params.id);
    if (!LEVELS.has(level) || !id) throw new AppError("DATA_MISSING", 404);

    const body = req.body || {};
    const name = String(body.name || "").trim();
    if (!name) throw new AppError("REQUIRED", 400);

    if (level === "building") {
      if (name.length > 100) throw new AppError("REQUIRED", 400);
      const mapAddress = body.mapAddress;
      if (mapAddress !== undefined && (typeof mapAddress !== "string" || mapAddress.trim().length > 255)) {
        throw new AppError("MAP_ADDRESS", 400);
      }

      const updated =
        mapAddress !== undefined
          ? await query(
              `UPDATE buildings SET name = $1, map_address = $2 WHERE id = $3 RETURNING id`,
              [name, mapAddress.trim() || null, id]
            )
          : await query(`UPDATE buildings SET name = $1 WHERE id = $2 RETURNING id`, [name, id]);
      if (updated.rowCount === 0) throw new AppError("DATA_MISSING", 404);
      return res.status(204).end();
    }

    if (level === "floor") {
      if (name.length > 60) throw new AppError("REQUIRED", 400);
      const buildingId = parsePositiveId(body.buildingId);
      const updated = buildingId
        ? await query(
            `UPDATE floors SET name = $1 WHERE id = $2 AND building_id = $3 RETURNING id`,
            [name, id, buildingId]
          )
        : await query(`UPDATE floors SET name = $1 WHERE id = $2 RETURNING id`, [name, id]);
      if (updated.rowCount === 0) throw new AppError("DATA_MISSING", 404);
      return res.status(204).end();
    }

    // level === 'room'
    if (name.length > 100) throw new AppError("REQUIRED", 400);
    const floorId = parsePositiveId(body.floorId);
    const updated = floorId
      ? await query(
          `UPDATE rooms SET name = $1 WHERE id = $2 AND floor_id = $3 RETURNING id`,
          [name, id, floorId]
        )
      : await query(`UPDATE rooms SET name = $1 WHERE id = $2 RETURNING id`, [name, id]);
    if (updated.rowCount === 0) throw new AppError("DATA_MISSING", 404);
    return res.status(204).end();
  } catch (error) {
    next(mapPgError(error, { duplicateCode: "DUPLICATE" }));
  }
});

router.delete("/locations/:level/:id", requireRole("Admin"), async (req, res, next) => {
  try {
    const level = req.params.level;
    const id = parsePositiveId(req.params.id);
    if (!LEVELS.has(level) || !id) throw new AppError("DATA_MISSING", 404);

    const confirmed = req.body || {};

    await withTransaction(async (client) => {
      let impact;
      if (level === "building") {
        const resImpact = await client.query(
          `SELECT b.name,
                  COUNT(DISTINCT f.id)::int AS floors,
                  COUNT(DISTINCT r.id)::int AS rooms
             FROM buildings b
             LEFT JOIN floors f ON f.building_id = b.id
             LEFT JOIN rooms r ON r.floor_id = f.id
            WHERE b.id = $1
            GROUP BY b.id, b.name`,
          [id]
        );
        impact = resImpact.rows[0];
      } else if (level === "floor") {
        const resImpact = await client.query(
          `SELECT f.name,
                  0::int AS floors,
                  COUNT(r.id)::int AS rooms
             FROM floors f
             LEFT JOIN rooms r ON r.floor_id = f.id
            WHERE f.id = $1
            GROUP BY f.id, f.name`,
          [id]
        );
        impact = resImpact.rows[0];
      } else {
        const resImpact = await client.query(
          `SELECT name, 0::int AS floors, 0::int AS rooms FROM rooms WHERE id = $1`,
          [id]
        );
        impact = resImpact.rows[0];
      }

      if (!impact) throw new AppError("DATA_MISSING", 404);

      if (confirmed.name !== undefined) {
        if (
          confirmed.name !== impact.name ||
          Number(confirmed.floors) !== impact.floors ||
          Number(confirmed.rooms) !== impact.rooms
        ) {
          throw new AppError("LOCATION_DELETE_CHANGED", 409);
        }
      }

      const table =
        level === "building" ? "buildings" : level === "floor" ? "floors" : "rooms";
      await client.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
    });

    res.status(204).end();
  } catch (error) {
    next(
      mapPgError(error, {
        foreignKeyCode: "LOCATION_IN_USE",
        foreignKeyStatus: 409,
      })
    );
  }
});

export default router;
