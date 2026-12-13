import { campusDay, formatCampusSchedule } from "../utils/date.js";

const NOTIFICATION_TITLES = {
  reportReceived: "Pengaduan baru masuk",
  reportSent: "Pengaduan berhasil terkirim",
  reportEdited: "Pengaduan diperbarui",
  reportConfirmed: "Pengaduan dikonfirmasi",
  confirmedAndAssigned: "Pengaduan dikonfirmasi",
  staffAssigned: "Petugas telah ditentukan",
  staffChanged: "Petugas pengaduan berubah",
  newAssignment: "Penugasan baru",
  assignmentUpdated: "Informasi pengaduan berubah",
  assignmentTransferred: "Penugasan dialihkan",
  assignmentCancelled: "Penugasan dibatalkan",
  assignmentAccepted: "Penugasan diterima",
  assignmentDeclined: "Penugasan ditolak petugas",
  workScheduled: "Jadwal pengerjaan ditentukan",
  scheduleUpdated: "Jadwal pengerjaan berubah",
  rejectionRequested: "Permintaan penolakan laporan",
  workContinues: "Pengerjaan dilanjutkan",
  reportRejected: "Pengaduan ditolak",
  workFinished: "Pengerjaan selesai",
  newComment: "Komentar baru",
  reviewReceived: "Rating dan ulasan baru",
  assignmentReminder: "Penugasan belum diterima",
  scheduleReminder: "Pengerjaan dijadwalkan hari ini",
  ratingReminder: "Pengingat memberi penilaian",
};

/**
 * Insert a notification idempotently inside the current transaction using `notification_dedup`.
 */
export async function createNotification(client, { recipientId, reportId, type, eventKey, details }) {
  const dedupResult = await client.query(
    `INSERT INTO notification_dedup (recipient_id, report_id, type, event_key)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (recipient_id, report_id, type, event_key) DO NOTHING
     RETURNING event_key`,
    [recipientId, reportId, type, String(eventKey)]
  );
  if (dedupResult.rowCount === 0) return null;

  const title = NOTIFICATION_TITLES[type] || type;
  const body = JSON.stringify({ details });
  const inserted = await client.query(
    `INSERT INTO notifications (recipient_id, report_id, type, title, body)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [recipientId, reportId, type, title, body]
  );
  return inserted.rows[0]?.id || null;
}

async function getActiveAdmins(client) {
  const res = await client.query(
    `SELECT id FROM users WHERE role = 'Admin' AND active = TRUE`
  );
  return res.rows.map((r) => r.id);
}

async function isActiveWithRole(client, userId, role) {
  if (!userId) return false;
  const res = await client.query(
    `SELECT 1 FROM users WHERE id = $1 AND role = $2 AND active = TRUE`,
    [userId, role]
  );
  return res.rowCount > 0;
}

/**
 * Publish notifications for a report lifecycle event within the same SQL transaction.
 */
export async function publishReportNotifications(client, {
  report,
  actor,
  event,
  eventId,
  staffId,
  staffName,
  previousStaffId,
  completedById,
  note,
  scheduledAt,
  score,
}) {
  const details = {
    title: report.title,
    person: actor.name,
    ...(staffName ? { staff: staffName } : {}),
    ...(note ? { note } : {}),
    ...(scheduledAt ? { schedule: formatCampusSchedule(scheduledAt) } : {}),
    ...(score != null ? { score } : {}),
  };

  const send = async (type, role, recipientId, receipt = false) => {
    if (!recipientId) return;
    if (!receipt && recipientId === actor.id) return;
    if (!(await isActiveWithRole(client, recipientId, role))) return;
    await createNotification(client, {
      recipientId,
      reportId: report.id,
      type,
      eventKey: `evt:${eventId}:${type}`,
      details,
    });
  };

  const sendAdmins = async (type) => {
    const adminIds = await getActiveAdmins(client);
    for (const adminId of adminIds) {
      await send(type, "Admin", adminId);
    }
  };

  const sendOwner = (type, receipt = false) => send(type, "Pelapor", report.owner_id, receipt);
  const sendStaff = (type, targetStaffId = staffId) => send(type, "Petugas", targetStaffId);

  switch (event) {
    case "create":
      await sendAdmins("reportReceived");
      await sendOwner("reportSent", true);
      break;
    case "edit":
      if (actor.role === "Pelapor" && actor.id === report.owner_id && !report.verified) {
        await sendAdmins("reportEdited");
      }
      if (["Menunggu", "Diproses"].includes(report.status) && staffId) {
        await sendStaff("assignmentUpdated");
      }
      break;
    case "verify":
      await sendOwner("reportConfirmed");
      break;
    case "confirmAssignment":
      await sendOwner("confirmedAndAssigned");
      await sendStaff("newAssignment");
      break;
    case "assign":
      await sendOwner("staffAssigned");
      await sendStaff("newAssignment");
      break;
    case "reassign":
      await sendOwner("staffChanged");
      await sendStaff("newAssignment");
      if (previousStaffId && previousStaffId !== staffId) {
        await sendStaff("assignmentTransferred", previousStaffId);
      }
      break;
    case "accept":
      await sendAdmins("assignmentAccepted");
      await sendOwner("workScheduled");
      break;
    case "decline":
      await sendAdmins("assignmentDeclined");
      break;
    case "schedule":
      await sendAdmins("scheduleUpdated");
      await sendOwner("scheduleUpdated");
      break;
    case "request":
      await sendAdmins("rejectionRequested");
      break;
    case "continue":
      await sendStaff("workContinues");
      break;
    case "approve":
      await sendStaff("assignmentCancelled");
      await sendOwner("reportRejected");
      break;
    case "reject":
      await sendOwner("reportRejected");
      break;
    case "finish":
      await sendAdmins("workFinished");
      await sendOwner("workFinished");
      break;
    case "comment":
      if (actor.role === "Pelapor" && actor.id === report.owner_id) {
        const technicianId = report.status === "Selesai" ? completedById : staffId;
        if (technicianId) await sendStaff("newComment", technicianId);
      }
      if (actor.role === "Petugas") {
        await sendOwner("newComment");
      }
      break;
    case "rate":
      await sendAdmins("reviewReceived");
      if (completedById) await sendStaff("reviewReceived", completedById);
      break;
  }
}

/**
 * Generate due reminder notifications idempotently for the given active user.
 */
export async function ensureDueReminders(client, user) {
  if (!user || !user.active || user.must_change_password) return;
  const now = new Date();
  const today = campusDay(now);

  if (user.role === "Admin") {
    const offers = await client.query(
      `SELECT r.id AS report_id, r.title, a.id AS assignment_id, a.officer_id, u.name AS staff_name
         FROM reports r
         JOIN assignments a ON a.report_id = r.id AND a.status = 'offered'
         JOIN users u ON u.id = a.officer_id AND u.role = 'Petugas' AND u.active = TRUE
        WHERE r.status = 'Menunggu'
          AND a.assigned_at <= now() - interval '24 hours'`
    );
    for (const row of offers.rows) {
      await createNotification(client, {
        recipientId: user.id,
        reportId: row.report_id,
        type: "assignmentReminder",
        eventKey: `offer:${row.assignment_id}:${row.officer_id}`,
        details: { title: row.title, staff: row.staff_name },
      });
    }
  }

  if (user.role === "Pelapor" || user.role === "Petugas") {
    const fieldFilter = user.role === "Pelapor" ? "r.owner_id = $1" : "a.officer_id = $1";
    const scheduled = await client.query(
      `SELECT r.id AS report_id, r.title, s.scheduled_at, u.name AS staff_name
         FROM reports r
         JOIN assignments a ON a.report_id = r.id AND a.status = 'accepted' AND a.rejection_request IS NULL
         JOIN schedules s ON s.assignment_id = a.id AND s.is_current = TRUE
         JOIN users u ON u.id = a.officer_id
        WHERE r.status = 'Diproses'
          AND ${fieldFilter}`,
      [user.id]
    );
    for (const row of scheduled.rows) {
      if (campusDay(row.scheduled_at) === today) {
        await createNotification(client, {
          recipientId: user.id,
          reportId: row.report_id,
          type: "scheduleReminder",
          eventKey: `day:${today}`,
          details: {
            title: row.title,
            schedule: formatCampusSchedule(row.scheduled_at),
            staff: row.staff_name,
          },
        });
      }
    }
  }

  if (user.role === "Pelapor") {
    const unrated = await client.query(
      `SELECT r.id AS report_id, r.title
         FROM reports r
         JOIN completions c ON c.report_id = r.id
         LEFT JOIN ratings rt ON rt.report_id = r.id
        WHERE r.owner_id = $1
          AND r.status = 'Selesai'
          AND rt.report_id IS NULL
          AND c.completed_at <= now() - interval '24 hours'`,
      [user.id]
    );
    for (const row of unrated.rows) {
      await createNotification(client, {
        recipientId: user.id,
        reportId: row.report_id,
        type: "ratingReminder",
        eventKey: "review",
        details: { title: row.title },
      });
    }
  }
}
