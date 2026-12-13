import { query, withTransaction } from "../config/db.js";
import { formatCampusSchedule } from "../utils/date.js";
import { serializeNotification, serializeReport, serializeUser } from "../utils/serializers.js";
import { ensureDueReminders } from "./notificationService.js";

/**
 * Load nested locations tree (buildings -> floors -> rooms) with string IDs for frontend compatibility.
 */
export async function loadLocationsTree(db = { query }) {
  const [buildingsRes, floorsRes, roomsRes] = await Promise.all([
    db.query(`SELECT id, name, map_address FROM buildings ORDER BY id ASC`),
    db.query(`SELECT id, building_id, name FROM floors ORDER BY id ASC`),
    db.query(`SELECT id, floor_id, name FROM rooms ORDER BY id ASC`),
  ]);

  const roomsByFloor = new Map();
  for (const r of roomsRes.rows) {
    const list = roomsByFloor.get(r.floor_id) || [];
    list.push({ id: String(r.id), name: r.name });
    roomsByFloor.set(r.floor_id, list);
  }

  const floorsByBuilding = new Map();
  for (const f of floorsRes.rows) {
    const list = floorsByBuilding.get(f.building_id) || [];
    list.push({
      id: String(f.id),
      name: f.name,
      rooms: roomsByFloor.get(f.id) || [],
    });
    floorsByBuilding.set(f.building_id, list);
  }

  return buildingsRes.rows.map((b) => ({
    id: String(b.id),
    name: b.name,
    mapAddress: b.map_address || "",
    lat: "",
    lng: "",
    floors: floorsByBuilding.get(b.id) || [],
  }));
}

/**
 * Hydrate report rows with assignments, schedules, completions, ratings, comments, and timeline events.
 */
export async function hydrateReports(reportRows, req, db = { query }) {
  if (!reportRows.length) return [];
  const reportIds = reportRows.map((r) => r.id);

  const [assignmentsRes, schedulesRes, completionsRes, ratingsRes, commentsRes, eventsRes] =
    await Promise.all([
      db.query(
        `SELECT * FROM assignments
          WHERE report_id = ANY($1)
          ORDER BY assigned_at DESC, id DESC`,
        [reportIds]
      ),
      db.query(
        `SELECT s.*, a.report_id
           FROM schedules s
           JOIN assignments a ON a.id = s.assignment_id
          WHERE a.report_id = ANY($1) AND s.is_current = TRUE`,
        [reportIds]
      ),
      db.query(`SELECT * FROM completions WHERE report_id = ANY($1)`, [reportIds]),
      db.query(`SELECT * FROM ratings WHERE report_id = ANY($1)`, [reportIds]),
      db.query(
        `SELECT * FROM comments
          WHERE report_id = ANY($1)
          ORDER BY created_at ASC, id ASC`,
        [reportIds]
      ),
      db.query(
        `SELECT e.*, a.officer_id AS assignment_officer_id
           FROM report_events e
           LEFT JOIN assignments a ON a.id = e.assignment_id
          WHERE e.report_id = ANY($1)
          ORDER BY e.created_at DESC, e.id DESC`,
        [reportIds]
      ),
    ]);

  const assignmentsByReport = new Map();
  for (const row of assignmentsRes.rows) {
    const list = assignmentsByReport.get(row.report_id) || [];
    list.push(row);
    assignmentsByReport.set(row.report_id, list);
  }

  const scheduleByAssignment = new Map();
  for (const row of schedulesRes.rows) {
    scheduleByAssignment.set(row.assignment_id, row);
  }

  const completionByReport = new Map();
  for (const row of completionsRes.rows) {
    completionByReport.set(row.report_id, row);
  }

  const ratingByReport = new Map();
  for (const row of ratingsRes.rows) {
    ratingByReport.set(row.report_id, row);
  }

  const commentsByReport = new Map();
  for (const row of commentsRes.rows) {
    const list = commentsByReport.get(row.report_id) || [];
    list.push({
      by: row.author_id,
      time: new Date(row.created_at).toISOString(),
      note: row.body,
    });
    commentsByReport.set(row.report_id, list);
  }

  const eventsByReport = new Map();
  for (const row of eventsRes.rows) {
    const list = eventsByReport.get(row.report_id) || [];
    list.push(row);
    eventsByReport.set(row.report_id, list);
  }

  return reportRows.map((reportRow) => {
    const assignments = assignmentsByReport.get(reportRow.id) || [];
    const activeAssignment =
      assignments.find((a) => a.status === "offered" || a.status === "accepted") || null;
    const latestAssignment = assignments[0] || null;
    const currentAssignment = activeAssignment || latestAssignment;
    const currentSchedule = currentAssignment
      ? scheduleByAssignment.get(currentAssignment.id) || null
      : null;

    const pastSet = new Set();
    for (const a of assignments) {
      if (a.status === "declined") pastSet.add(a.officer_id);
    }

    const rawEvents = eventsByReport.get(reportRow.id) || [];
    const timeline = rawEvents.map((e, idx) => {
      let previousStaff;
      if (e.action === "reassign") {
        // Find the preceding decline event's actor_id
        for (let j = idx + 1; j < rawEvents.length; j += 1) {
          if (rawEvents[j].action === "decline") {
            previousStaff = rawEvents[j].actor_id;
            break;
          }
        }
      }
      return {
        action: e.action,
        by: e.actor_id,
        time: new Date(e.created_at).toISOString(),
        note: e.note || "",
        ...(e.scheduled_at ? { date: formatCampusSchedule(e.scheduled_at) } : {}),
        ...(e.assignment_officer_id && ["assign", "reassign", "confirmAssignment"].includes(e.action)
          ? { staff: e.assignment_officer_id }
          : {}),
        ...(previousStaff ? { previousStaff } : {}),
        ...(e.from_status ? { fromStatus: e.from_status } : {}),
        ...(e.to_status ? { status: e.to_status } : {}),
      };
    });

    return serializeReport(
      reportRow,
      {
        categoryName: reportRow.category_name,
        buildingId: reportRow.building_id,
        floorId: reportRow.floor_id,
        activeAssignment,
        latestAssignment,
        currentSchedule,
        completion: completionByReport.get(reportRow.id) || null,
        rating: ratingByReport.get(reportRow.id) || null,
        pastOfficerIds: [...pastSet],
        timeline,
        comments: commentsByReport.get(reportRow.id) || [],
      },
      req
    );
  });
}

/**
 * Build the full `/api/workspace` snapshot tailored to the authenticated user's role.
 */
export async function getWorkspaceSnapshot(user, req) {
  if (user.must_change_password) {
    return {
      user: serializeUser(user, req),
      users: [],
      categories: [],
      locations: [],
      reports: [],
      notifications: [],
    };
  }

  // Generate due reminders idempotently inside a transaction first.
  await withTransaction(async (client) => {
    await ensureDueReminders(client, user);
  });

  const isAdmin = user.role === "Admin";

  const [usersRes, categoriesRes, locations, reportsRes, notificationsRes] = await Promise.all([
    query(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar_path, u.role, u.active, u.must_change_password,
              ap.job_title, op.skills, rp.reporter_type, rp.academic_id, rp.faculty, rp.program
         FROM users u
         LEFT JOIN admin_profiles ap ON ap.user_id = u.id
         LEFT JOIN officer_profiles op ON op.user_id = u.id
         LEFT JOIN reporter_profiles rp ON rp.user_id = u.id
        ORDER BY u.created_at ASC, u.id ASC`
    ),
    query(`SELECT name FROM categories ORDER BY id ASC`),
    loadLocationsTree(),
    (async () => {
      const baseSelect = `
        SELECT r.*, c.name AS category_name, rm.floor_id, fl.building_id
          FROM reports r
          JOIN categories c ON c.id = r.category_id
          JOIN rooms rm ON rm.id = r.room_id
          JOIN floors fl ON fl.id = rm.floor_id`;
      if (isAdmin) {
        return query(`${baseSelect} ORDER BY r.created_at DESC`);
      }
      if (user.role === "Pelapor") {
        return query(`${baseSelect} WHERE r.owner_id = $1 ORDER BY r.created_at DESC`, [user.id]);
      }
      return query(
        `${baseSelect}
          WHERE EXISTS (
            SELECT 1 FROM assignments a WHERE a.report_id = r.id AND a.officer_id = $1
          )
          ORDER BY r.created_at DESC`,
        [user.id]
      );
    })(),
    query(
      `SELECT n.*, u.role AS recipient_role
         FROM notifications n
         JOIN users u ON u.id = n.recipient_id
        WHERE n.recipient_id = $1
        ORDER BY n.created_at DESC, n.id DESC`,
      [user.id]
    ),
  ]);

  const reports = await hydrateReports(reportsRes.rows, req);
  const users = usersRes.rows.map((row) =>
    serializeUser(row, req, { publicOnly: !isAdmin && row.id !== user.id })
  );

  return {
    user: serializeUser(user, req),
    users,
    categories: categoriesRes.rows.map((r) => r.name),
    locations,
    reports,
    notifications: notificationsRes.rows.map((row) => serializeNotification(row)),
  };
}
