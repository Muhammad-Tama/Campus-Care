import { Router } from "express";
import { query, withTransaction } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { acceptOptionalImage, removeUploadedFile } from "../middleware/upload.js";
import { publishReportNotifications } from "../services/notificationService.js";
import { hydrateReports } from "../services/workspaceService.js";
import { generateReportId } from "../utils/crypto.js";
import { formatCampusSchedule, parseFutureCampusDate } from "../utils/date.js";
import { AppError, mapPgError } from "../utils/errors.js";

const router = Router();

function parsePositiveId(raw) {
  const num = Number.parseInt(String(raw || ""), 10);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function resolveCategoryAndRoom(client, values) {
  const categoryName = String(values.category || "").trim();
  const buildingId = parsePositiveId(values.buildingId);
  const floorId = parsePositiveId(values.floorId);
  const roomId = parsePositiveId(values.roomId);

  if (!categoryName) throw new AppError("REQUIRED", 400);
  const catRes = await client.query(
    `SELECT id, name FROM categories WHERE lower(btrim(name)) = lower(btrim($1))`,
    [categoryName]
  );
  if (catRes.rowCount === 0) throw new AppError("REQUIRED", 400);

  if (!buildingId || !floorId || !roomId) {
    throw new AppError("Pilih lokasi lengkap", 400);
  }

  const locRes = await client.query(
    `SELECT b.id AS building_id, b.name AS building_name,
            f.id AS floor_id, f.name AS floor_name,
            r.id AS room_id, r.name AS room_name
       FROM rooms r
       JOIN floors f ON f.id = r.floor_id
       JOIN buildings b ON b.id = f.building_id
      WHERE r.id = $1 AND f.id = $2 AND b.id = $3`,
    [roomId, floorId, buildingId]
  );
  if (locRes.rowCount === 0) {
    throw new AppError("Pilih lokasi lengkap", 400);
  }

  return {
    category: catRes.rows[0],
    location: locRes.rows[0],
  };
}

/**
 * Paginated, filtered report listing executed directly in PostgreSQL.
 */
router.get("/", requireAuth(), async (req, res, next) => {
  try {
    const user = req.user;
    const search = String(req.query.search || "").trim();
    const status = String(req.query.status || "").trim();
    const category = String(req.query.category || "").trim();
    const building = String(req.query.building || "").trim();
    const owner = String(req.query.owner || "").trim();
    const staff = String(req.query.staff || "").trim();
    const date = String(req.query.date || "").trim();
    const sort = req.query.sort === "old" ? "ASC" : "DESC";
    const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || "10"), 10) || 10));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (user.role === "Pelapor") {
      params.push(user.id);
      conditions.push(`r.owner_id = $${params.length}`);
    } else if (user.role === "Petugas") {
      params.push(user.id);
      conditions.push(
        `EXISTS (SELECT 1 FROM assignments a WHERE a.report_id = r.id AND a.officer_id = $${params.length})`
      );
    }

    if (status) {
      params.push(status);
      conditions.push(`r.status = $${params.length}`);
    }
    if (category) {
      params.push(category);
      conditions.push(`c.name = $${params.length}`);
    }
    if (building) {
      params.push(building);
      conditions.push(`r.loc_building_name = $${params.length}`);
    }
    if (owner && user.role === "Admin") {
      params.push(owner);
      conditions.push(`r.owner_id = $${params.length}`);
    }
    if (staff) {
      params.push(staff);
      conditions.push(
        `EXISTS (SELECT 1 FROM assignments a WHERE a.report_id = r.id AND a.officer_id = $${params.length})`
      );
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      params.push(date);
      conditions.push(
        `to_char(r.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') = $${params.length}`
      );
    }
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(r.id ILIKE $${idx} OR r.title ILIKE $${idx} OR r.facility_name ILIKE $${idx} OR r.loc_building_name ILIKE $${idx} OR r.loc_room_name ILIKE $${idx})`
      );
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const [countRes, rowsRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total
           FROM reports r
           JOIN categories c ON c.id = r.category_id
           JOIN rooms rm ON rm.id = r.room_id
           JOIN floors fl ON fl.id = rm.floor_id
          ${whereClause}`,
        params
      ),
      query(
        `SELECT r.*, c.name AS category_name, rm.floor_id, fl.building_id
           FROM reports r
           JOIN categories c ON c.id = r.category_id
           JOIN rooms rm ON rm.id = r.room_id
           JOIN floors fl ON fl.id = rm.floor_id
          ${whereClause}
          ORDER BY r.created_at ${sort}, r.id ${sort}
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    const total = countRes.rows[0]?.total || 0;
    const items = await hydrateReports(rowsRes.rows, req);
    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  "/",
  requireRole("Pelapor"),
  acceptOptionalImage("photo"),
  async (req, res, next) => {
    const filename = req.uploadedFilePath;
    try {
      const body = req.parsedBody || {};
      const title = String(body.title || "").trim();
      const description = String(body.description || "").trim();
      const facilityName = typeof body.facilityName === "string" ? body.facilityName.trim() : "";

      if (
        !filename ||
        !title ||
        title.length > 200 ||
        !description ||
        !facilityName ||
        facilityName.length > 140
      ) {
        throw new AppError("Lengkapi formulir dan foto", 400);
      }

      const createdId = await withTransaction(async (client) => {
        const { category, location } = await resolveCategoryAndRoom(client, body);

        let reportId = generateReportId();
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const exists = await client.query(`SELECT 1 FROM reports WHERE id = $1`, [reportId]);
          if (exists.rowCount === 0) break;
          reportId = generateReportId();
        }

        const insertedReport = await client.query(
          `INSERT INTO reports (
             id, owner_id, category_id, room_id,
             loc_building_name, loc_floor_name, loc_room_name,
             facility_name, title, description, before_photo_path,
             status, verified
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Menunggu', FALSE)
           RETURNING *`,
          [
            reportId,
            req.user.id,
            category.id,
            location.room_id,
            location.building_name,
            location.floor_name,
            location.room_name,
            facilityName,
            title,
            description,
            filename,
          ]
        );

        const eventRes = await client.query(
          `INSERT INTO report_events (report_id, action, actor_id)
           VALUES ($1, 'create', $2)
           RETURNING id`,
          [reportId, req.user.id]
        );

        await publishReportNotifications(client, {
          report: insertedReport.rows[0],
          actor: req.user,
          event: "create",
          eventId: eventRes.rows[0].id,
        });

        return reportId;
      });

      res.status(201).json({ id: createdId });
    } catch (error) {
      if (filename) removeUploadedFile(filename);
      next(mapPgError(error));
    }
  }
);

router.patch(
  "/:id",
  requireRole("Admin", "Pelapor"),
  acceptOptionalImage("photo"),
  async (req, res, next) => {
    const newFilename = req.uploadedFilePath;
    let oldPhotoToDelete = null;

    try {
      const reportId = req.params.id;
      const body = req.parsedBody || {};
      const title = String(body.title || "").trim();
      const description = String(body.description || "").trim();
      const facilityName = typeof body.facilityName === "string" ? body.facilityName.trim() : "";

      if (
        !title ||
        title.length > 200 ||
        !description ||
        !facilityName ||
        facilityName.length > 140
      ) {
        throw new AppError("Lengkapi formulir dan foto", 400);
      }

      await withTransaction(async (client) => {
        const repRes = await client.query(
          `SELECT r.*, c.name AS category_name, rm.floor_id, fl.building_id
             FROM reports r
             JOIN categories c ON c.id = r.category_id
             JOIN rooms rm ON rm.id = r.room_id
             JOIN floors fl ON fl.id = rm.floor_id
            WHERE r.id = $1
            FOR UPDATE OF r`,
          [reportId]
        );
        const report = repRes.rows[0];
        if (!report) throw new AppError("FORBIDDEN", 403);

        const isAdmin = req.user.role === "Admin";
        const isOwner = req.user.role === "Pelapor" && report.owner_id === req.user.id;
        if (!isAdmin && !isOwner) throw new AppError("FORBIDDEN", 403);

        const assignRes = await client.query(
          `SELECT 1 FROM assignments WHERE report_id = $1 LIMIT 1`,
          [reportId]
        );
        if (report.status !== "Menunggu" || report.verified || assignRes.rowCount > 0) {
          throw new AppError("FORBIDDEN", 403);
        }

        const { category, location } = await resolveCategoryAndRoom(client, body);

        const nextPhoto = newFilename || report.before_photo_path;
        if (newFilename) oldPhotoToDelete = report.before_photo_path;

        const changed =
          Boolean(newFilename) ||
          title !== report.title ||
          description !== report.description ||
          facilityName !== report.facility_name ||
          category.id !== report.category_id ||
          location.room_id !== report.room_id;

        const updatedRes = await client.query(
          `UPDATE reports
              SET category_id = $1,
                  room_id = $2,
                  loc_building_name = $3,
                  loc_floor_name = $4,
                  loc_room_name = $5,
                  facility_name = $6,
                  title = $7,
                  description = $8,
                  before_photo_path = $9
            WHERE id = $10
            RETURNING *`,
          [
            category.id,
            location.room_id,
            location.building_name,
            location.floor_name,
            location.room_name,
            facilityName,
            title,
            description,
            nextPhoto,
            reportId,
          ]
        );

        const eventRes = await client.query(
          `INSERT INTO report_events (report_id, action, actor_id)
           VALUES ($1, 'edit', $2)
           RETURNING id`,
          [reportId, req.user.id]
        );

        if (changed) {
          await publishReportNotifications(client, {
            report: updatedRes.rows[0],
            actor: req.user,
            event: "edit",
            eventId: eventRes.rows[0].id,
          });
        }
      });

      if (oldPhotoToDelete && oldPhotoToDelete !== newFilename) {
        removeUploadedFile(oldPhotoToDelete);
      }

      res.status(204).end();
    } catch (error) {
      if (newFilename) removeUploadedFile(newFilename);
      next(mapPgError(error));
    }
  }
);

router.delete("/:id", requireRole("Admin", "Pelapor"), async (req, res, next) => {
  try {
    const reportId = req.params.id;
    let photosToDelete = [];

    await withTransaction(async (client) => {
      const repRes = await client.query(
        `SELECT * FROM reports WHERE id = $1 FOR UPDATE`,
        [reportId]
      );
      const report = repRes.rows[0];
      if (!report) throw new AppError("FORBIDDEN", 403);

      const isAdmin = req.user.role === "Admin";
      const isOwner = req.user.role === "Pelapor" && report.owner_id === req.user.id;
      if (!isAdmin && !isOwner) throw new AppError("FORBIDDEN", 403);

      const assignRes = await client.query(
        `SELECT 1 FROM assignments WHERE report_id = $1 LIMIT 1`,
        [reportId]
      );
      if (report.status !== "Menunggu" || report.verified || assignRes.rowCount > 0) {
        throw new AppError("FORBIDDEN", 403);
      }

      photosToDelete = [report.before_photo_path];
      await client.query(`DELETE FROM notification_dedup WHERE report_id = $1`, [reportId]);
      await client.query(`DELETE FROM reports WHERE id = $1`, [reportId]);
    });

    for (const file of photosToDelete) {
      removeUploadedFile(file);
    }

    res.status(204).end();
  } catch (error) {
    next(mapPgError(error));
  }
});

router.post(
  "/:id/actions/:action",
  requireAuth(),
  acceptOptionalImage("photo"),
  async (req, res, next) => {
    const uploadedFilename = req.uploadedFilePath;
    try {
      const reportId = req.params.id;
      const action = req.params.action;
      const values = req.parsedBody || {};
      const actor = req.user;

      const noteRequiredActions = new Set([
        "decline",
        "reject",
        "request",
        "continue",
        "schedule",
        "finish",
      ]);
      if (noteRequiredActions.has(action) && !String(values.note || "").trim()) {
        throw new AppError("REQUIRED", 400);
      }

      let parsedSchedule = null;
      if (action === "accept" || action === "schedule") {
        parsedSchedule = parseFutureCampusDate(values.date);
        if (!parsedSchedule) throw new AppError("DATE", 400);
      }

      await withTransaction(async (client) => {
        const repRes = await client.query(
          `SELECT * FROM reports WHERE id = $1 FOR UPDATE`,
          [reportId]
        );
        const report = repRes.rows[0];
        if (!report) throw new AppError("FORBIDDEN", 403);

        const assignRes = await client.query(
          `SELECT a.*, u.name AS officer_name
             FROM assignments a
             JOIN users u ON u.id = a.officer_id
            WHERE a.report_id = $1
            ORDER BY a.assigned_at DESC, a.id DESC`,
          [reportId]
        );
        const assignments = assignRes.rows;
        const activeAssignment =
          assignments.find((a) => a.status === "offered" || a.status === "accepted") || null;
        const latestAssignment = assignments[0] || null;

        const isAdmin = actor.role === "Admin";
        const isAssignedStaff =
          actor.role === "Petugas" && activeAssignment?.officer_id === actor.id;

        const pendingAdmin = report.status === "Menunggu" && !activeAssignment;
        const offeredToStaff =
          isAssignedStaff &&
          report.status === "Menunggu" &&
          activeAssignment?.status === "offered";
        const openWork =
          isAssignedStaff &&
          report.status === "Diproses" &&
          activeAssignment?.status === "accepted" &&
          !activeAssignment.rejection_request;
        const hasRejectionRequest =
          isAdmin &&
          report.status === "Diproses" &&
          activeAssignment?.status === "accepted" &&
          Boolean(activeAssignment.rejection_request);

        const note = String(values.note || "").trim();
        const fromStatus = report.status;
        let toStatus = report.status;
        let eventAction = action;
        let eventAssignmentId = activeAssignment?.id || null;
        let notifStaffId = activeAssignment?.officer_id || null;
        let notifStaffName = activeAssignment?.officer_name || null;
        let previousStaffId = null;
        let notifNote = note || undefined;
        let notifSchedule = undefined;
        let shouldNotify = true;

        switch (action) {
          case "assign": {
            if (!isAdmin || !pendingAdmin) throw new AppError("FORBIDDEN", 403);
            const staffId = String(values.staff || "").trim();
            const staffRes = await client.query(
              `SELECT id, name FROM users WHERE id = $1 AND role = 'Petugas' AND active = TRUE`,
              [staffId]
            );
            const staffRow = staffRes.rows[0];
            if (!staffRow) throw new AppError("REQUIRED", 400);

            const wasDeclined = latestAssignment?.status === "declined";
            eventAction = wasDeclined
              ? "reassign"
              : report.verified
                ? "assign"
                : "confirmAssignment";
            if (wasDeclined) previousStaffId = latestAssignment.officer_id;

            await client.query(`UPDATE reports SET verified = TRUE WHERE id = $1`, [reportId]);
            const insertedAssign = await client.query(
              `INSERT INTO assignments (report_id, officer_id, assigned_by, status)
               VALUES ($1, $2, $3, 'offered')
               RETURNING id`,
              [reportId, staffRow.id, actor.id]
            );
            eventAssignmentId = insertedAssign.rows[0].id;
            notifStaffId = staffRow.id;
            notifStaffName = staffRow.name;
            break;
          }

          case "decline": {
            if (!offeredToStaff) throw new AppError("FORBIDDEN", 403);
            await client.query(
              `UPDATE assignments
                  SET status = 'declined', responded_at = now(), decline_reason = $1
                WHERE id = $2`,
              [note, activeAssignment.id]
            );
            notifStaffId = null;
            notifStaffName = null;
            break;
          }

          case "accept": {
            if (!offeredToStaff) throw new AppError("FORBIDDEN", 403);
            toStatus = "Diproses";
            await client.query(
              `UPDATE assignments SET status = 'accepted', responded_at = now() WHERE id = $1`,
              [activeAssignment.id]
            );
            await client.query(`UPDATE reports SET status = 'Diproses' WHERE id = $1`, [reportId]);
            await client.query(
              `INSERT INTO schedules (assignment_id, scheduled_at, is_current, set_by, note)
               VALUES ($1, $2, TRUE, $3, $4)`,
              [activeAssignment.id, parsedSchedule.toISOString(), actor.id, note || null]
            );
            notifSchedule = parsedSchedule;
            break;
          }

          case "schedule": {
            if (!openWork) throw new AppError("FORBIDDEN", 403);
            const prevSchedRes = await client.query(
              `SELECT scheduled_at FROM schedules WHERE assignment_id = $1 AND is_current = TRUE`,
              [activeAssignment.id]
            );
            const prevFormatted = prevSchedRes.rows[0]
              ? formatCampusSchedule(prevSchedRes.rows[0].scheduled_at)
              : "";
            const nextFormatted = formatCampusSchedule(parsedSchedule);
            shouldNotify = prevFormatted !== nextFormatted;

            await client.query(
              `UPDATE schedules SET is_current = FALSE WHERE assignment_id = $1 AND is_current = TRUE`,
              [activeAssignment.id]
            );
            await client.query(
              `INSERT INTO schedules (assignment_id, scheduled_at, is_current, set_by, note)
               VALUES ($1, $2, TRUE, $3, $4)`,
              [activeAssignment.id, parsedSchedule.toISOString(), actor.id, note]
            );
            notifSchedule = parsedSchedule;
            break;
          }

          case "request": {
            if (!openWork) throw new AppError("FORBIDDEN", 403);
            await client.query(
              `UPDATE assignments
                  SET rejection_request = $1, rejection_requested_at = now()
                WHERE id = $2`,
              [note, activeAssignment.id]
            );
            break;
          }

          case "continue": {
            if (!hasRejectionRequest) throw new AppError("FORBIDDEN", 403);
            await client.query(
              `UPDATE assignments
                  SET rejection_request = NULL, rejection_requested_at = NULL
                WHERE id = $1`,
              [activeAssignment.id]
            );
            break;
          }

          case "approve": {
            if (!hasRejectionRequest) throw new AppError("FORBIDDEN", 403);
            toStatus = "Ditolak";
            const reason = activeAssignment.rejection_request;
            await client.query(
              `UPDATE assignments
                  SET status = 'cancelled', closed_at = now(), rejection_request = NULL
                WHERE id = $1`,
              [activeAssignment.id]
            );
            await client.query(
              `UPDATE reports SET status = 'Ditolak', rejection_reason = $1 WHERE id = $2`,
              [reason, reportId]
            );
            notifNote = reason;
            break;
          }

          case "reject": {
            if (!isAdmin || !pendingAdmin) throw new AppError("FORBIDDEN", 403);
            toStatus = "Ditolak";
            await client.query(
              `UPDATE reports SET status = 'Ditolak', rejection_reason = $1 WHERE id = $2`,
              [note, reportId]
            );
            break;
          }

          case "finish": {
            if (!openWork) throw new AppError("FORBIDDEN", 403);
            if (!uploadedFilename) throw new AppError("REQUIRED", 400);
            toStatus = "Selesai";
            await client.query(
              `UPDATE assignments SET status = 'completed', closed_at = now() WHERE id = $1`,
              [activeAssignment.id]
            );
            await client.query(
              `INSERT INTO completions (assignment_id, report_id, result_note, after_photo_path)
               VALUES ($1, $2, $3, $4)`,
              [activeAssignment.id, reportId, note, uploadedFilename]
            );
            await client.query(`UPDATE reports SET status = 'Selesai' WHERE id = $1`, [reportId]);
            break;
          }

          default:
            throw new AppError("FORBIDDEN", 403);
        }

        const eventRes = await client.query(
          `INSERT INTO report_events (
             report_id, assignment_id, action, actor_id,
             from_status, to_status, note, scheduled_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          [
            reportId,
            eventAssignmentId,
            eventAction,
            actor.id,
            fromStatus !== toStatus ? fromStatus : null,
            fromStatus !== toStatus ? toStatus : null,
            note || null,
            parsedSchedule ? parsedSchedule.toISOString() : null,
          ]
        );

        if (shouldNotify) {
          await publishReportNotifications(client, {
            report: { ...report, status: toStatus },
            actor,
            event: eventAction,
            eventId: eventRes.rows[0].id,
            staffId: notifStaffId,
            staffName: notifStaffName,
            previousStaffId,
            completedById: action === "finish" ? actor.id : null,
            note: notifNote,
            scheduledAt: notifSchedule,
          });
        }
      });

      res.status(204).end();
    } catch (error) {
      if (uploadedFilename) removeUploadedFile(uploadedFilename);
      next(mapPgError(error));
    }
  }
);

router.post("/:id/comments", requireAuth(), async (req, res, next) => {
  try {
    const reportId = req.params.id;
    const actor = req.user;
    const note = String(req.body?.note || "").trim();
    if (!note) throw new AppError("REQUIRED", 400);

    await withTransaction(async (client) => {
      const repRes = await client.query(`SELECT * FROM reports WHERE id = $1 FOR UPDATE`, [reportId]);
      const report = repRes.rows[0];
      if (!report) throw new AppError("FORBIDDEN", 403);

      const assignRes = await client.query(
        `SELECT a.*, u.name AS officer_name
           FROM assignments a
           JOIN users u ON u.id = a.officer_id
          WHERE a.report_id = $1 AND a.status IN ('accepted', 'completed')
          ORDER BY a.assigned_at DESC, a.id DESC
          LIMIT 1`,
        [reportId]
      );
      const acceptedOrCompleted = assignRes.rows[0] || null;
      const compRes = await client.query(
        `SELECT a.officer_id
           FROM completions c
           JOIN assignments a ON a.id = c.assignment_id
          WHERE c.report_id = $1`,
        [reportId]
      );
      const completedById = compRes.rows[0]?.officer_id || null;

      const isOwner = actor.role === "Pelapor" && report.owner_id === actor.id;
      const isAcceptedStaff =
        actor.role === "Petugas" &&
        ((report.status === "Selesai" && completedById === actor.id) ||
          (report.status === "Diproses" && acceptedOrCompleted?.officer_id === actor.id));

      if (!isOwner && !isAcceptedStaff) {
        throw new AppError("FORBIDDEN", 403);
      }

      await client.query(
        `INSERT INTO comments (report_id, author_id, body) VALUES ($1, $2, $3)`,
        [reportId, actor.id, note]
      );

      const eventRes = await client.query(
        `INSERT INTO report_events (report_id, assignment_id, action, actor_id, note)
         VALUES ($1, $2, 'comment', $3, $4)
         RETURNING id`,
        [reportId, acceptedOrCompleted?.id || null, actor.id, note]
      );

      await publishReportNotifications(client, {
        report,
        actor,
        event: "comment",
        eventId: eventRes.rows[0].id,
        staffId: acceptedOrCompleted?.officer_id || null,
        staffName: acceptedOrCompleted?.officer_name || null,
        completedById,
        note,
      });
    });

    res.status(204).end();
  } catch (error) {
    next(mapPgError(error));
  }
});

router.post("/:id/rating", requireRole("Pelapor"), async (req, res, next) => {
  try {
    const reportId = req.params.id;
    const actor = req.user;
    const score = Number(req.body?.score);
    const note = String(req.body?.note || "").trim();

    if (![1, 2, 3, 4, 5].includes(score) || !note) {
      throw new AppError("REQUIRED", 400);
    }

    await withTransaction(async (client) => {
      const repRes = await client.query(`SELECT * FROM reports WHERE id = $1 FOR UPDATE`, [reportId]);
      const report = repRes.rows[0];
      if (!report || report.owner_id !== actor.id || report.status !== "Selesai") {
        throw new AppError("FORBIDDEN", 403);
      }

      const existingRating = await client.query(
        `SELECT 1 FROM ratings WHERE report_id = $1`,
        [reportId]
      );
      if (existingRating.rowCount > 0) {
        throw new AppError("FORBIDDEN", 403);
      }

      const compRes = await client.query(
        `SELECT a.id AS assignment_id, a.officer_id, u.name AS officer_name
           FROM completions c
           JOIN assignments a ON a.id = c.assignment_id
           JOIN users u ON u.id = a.officer_id
          WHERE c.report_id = $1`,
        [reportId]
      );
      const completed = compRes.rows[0] || null;

      await client.query(
        `INSERT INTO ratings (report_id, rater_id, score, review) VALUES ($1, $2, $3, $4)`,
        [reportId, actor.id, score, note]
      );

      const eventRes = await client.query(
        `INSERT INTO report_events (report_id, assignment_id, action, actor_id, note)
         VALUES ($1, $2, 'rate', $3, $4)
         RETURNING id`,
        [reportId, completed?.assignment_id || null, actor.id, note]
      );

      await publishReportNotifications(client, {
        report,
        actor,
        event: "rate",
        eventId: eventRes.rows[0].id,
        staffId: completed?.officer_id || null,
        staffName: completed?.officer_name || null,
        completedById: completed?.officer_id || null,
        note,
        score,
      });
    });

    res.status(204).end();
  } catch (error) {
    next(mapPgError(error));
  }
});

export default router;
