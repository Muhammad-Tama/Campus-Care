import { uid } from "../utils/values";

export const notificationVersion = 1;
export const campusTimeZone = "Asia/Jakarta";
const dayFormatter = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: campusTimeZone });
export const campusDay = (time) => dayFormatter.format(new Date(time));

const hour = 60 * 60 * 1000;

function activeAccount(db, id, role) {
  return db.users.find((user) => user.id === id && user.role === role && user.active);
}

function keyFor(item) {
  return JSON.stringify([item.type, item.recipient.role, item.recipient.id, item.reportId, item.eventId]);
}

function storeNotification(db, item) {
  const key = keyFor(item);
  db.notificationKeys ??= {};
  if (db.notificationKeys[key]) return;
  // Keep the event key when its inbox entry is deleted.
  db.notificationKeys[key] = true;
  db.notifications.unshift({ ...item, id: uid(), read: false });
}

export function notificationsFor(db, user) {
  if (!user || !activeAccount(db, user.id, user.role)) return [];
  return db.notifications.filter(({ recipient }) => recipient?.id === user.id && recipient.role === user.role)
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}

export function changeInbox(db, user, operation, ids) {
  if (!user || !activeAccount(db, user.id, user.role)) throw Error("FORBIDDEN");
  const scope = ids ? new Set(ids) : null;
  const matches = ({ id, recipient }) =>
    recipient?.id === user.id && recipient.role === user.role && (!scope || scope.has(id));
  if (operation === "markRead") {
    for (const item of db.notifications) {
      if (matches(item)) item.read = true;
    }
    return;
  }
  if (operation === "remove" || operation === "removeRead") {
    db.notifications = db.notifications.filter((item) =>
      !matches(item) || (operation === "removeRead" && !item.read)
    );
    return;
  }
  throw Error("FORBIDDEN");
}

export function removeReportNotifications(db, reportId) {
  db.notifications = db.notifications.filter((item) => item.reportId !== reportId);
}

export function publishReportNotification(db, report, actor, event, data) {
  const item = {
    reportId: report.id,
    eventId: data.eventId,
    time: data.time,
    details: {
      title: report.title,
      person: actor.name,
      staff: db.users.find((user) => user.id === report.staff)?.name,
      note: data.note,
      schedule: data.date,
      score: report.rating?.score,
    },
  };
  const send = (type, role, id, receipt = false) => {
    if ((receipt || id !== actor.id) && activeAccount(db, id, role)) {
      storeNotification(db, { ...item, type, recipient: { role, id } });
    }
  };
  const admins = (type) => {
    for (const user of db.users.filter((account) => account.role === "Admin")) send(type, "Admin", user.id);
  };
  const owner = (type, receipt) => send(type, "Pelapor", report.owner, receipt);
  const staff = (type, id = report.staff) => send(type, "Petugas", id);

  switch (event) {
    case "create":
      admins("reportReceived");
      owner("reportSent", true);
      break;
    case "edit":
      if (actor.role === "Pelapor" && actor.id === report.owner && !report.verified) admins("reportEdited");
      if (["Menunggu", "Diproses"].includes(report.status) && report.staff) staff("assignmentUpdated");
      break;
    case "verify":
      owner("reportConfirmed");
      break;
    case "confirmAssignment":
      owner("confirmedAndAssigned");
      staff("newAssignment");
      break;
    case "assign":
      owner("staffAssigned");
      staff("newAssignment");
      break;
    case "reassign":
      owner("staffChanged");
      staff("newAssignment");
      if (data.previousStaff && data.previousStaff !== report.staff) staff("assignmentTransferred", data.previousStaff);
      break;
    case "accept":
      admins("assignmentAccepted");
      owner("workScheduled");
      break;
    case "decline":
      admins("assignmentDeclined");
      break;
    case "schedule":
      admins("scheduleUpdated");
      owner("scheduleUpdated");
      break;
    case "request":
      admins("rejectionRequested");
      break;
    case "continue":
      staff("workContinues");
      break;
    case "approve":
      staff("assignmentCancelled");
      owner("reportRejected");
      break;
    case "reject":
      owner("reportRejected");
      break;
    case "finish":
      admins("workFinished");
      owner("workFinished");
      break;
    case "comment":
      if (actor.role === "Pelapor" && actor.id === report.owner) {
        const technician = report.status === "Selesai" ? data.completedBy : report.staff;
        if (technician) staff("newComment", technician);
      }
      if (actor.role === "Petugas") owner("newComment");
      break;
    case "rate":
      admins("reviewReceived");
      if (data.completedBy) staff("reviewReceived", data.completedBy);
      break;
  }
}

function offerTime(report) {
  return report.assignmentOfferedAt || report.timeline.find((event) =>
    ["assign", "confirmAssignment", "reassign"].includes(event.action)
  )?.time;
}

export function dueReminders(db, user, now = new Date()) {
  if (!user || !activeAccount(db, user.id, user.role)) return [];
  const today = campusDay(now);
  const reminders = [];
  for (const report of db.reports) {
    const add = (type, eventId) => {
      const item = {
        type, eventId, reportId: report.id, time: now.toISOString(),
        recipient: { role: user.role, id: user.id },
        details: {
          title: report.title, schedule: report.schedule,
          staff: db.users.find((account) => account.id === report.staff)?.name,
        },
      };
      if (!db.notificationKeys?.[keyFor(item)]) reminders.push(item);
    };
    if (user.role === "Admin" && report.status === "Menunggu" && report.assignment === "offered" &&
      activeAccount(db, report.staff, "Petugas")) {
      const offered = offerTime(report);
      if (offered && now - Date.parse(offered) >= 24 * hour) add("assignmentReminder", "offer:" + (report.assignmentOfferId || offered + ":" + report.staff));
    }
    const ownsReport = user.role === "Pelapor" && report.owner === user.id;
    const worksOnReport = user.role === "Petugas" && report.staff === user.id;
    if ((ownsReport || worksOnReport) && report.status === "Diproses" && report.assignment === "accepted" &&
      !report.request && report.schedule?.slice(0, 10) === today) add("scheduleReminder", "day:" + today);
    if (ownsReport && report.status === "Selesai" && !report.rating &&
      now - Date.parse(report.finished) >= 24 * hour) add("ratingReminder", "review");
  }
  return reminders;
}

export function saveDueReminders(db, user, now) {
  for (const item of dueReminders(db, user, now)) storeNotification(db, item);
}

export function migrateNotifications(data) {
  if (!data || data.notificationVersion >= notificationVersion) return data;
  const upgraded = { ...data, notificationVersion, notifications: [], notificationKeys: {} };
  const reports = new Map(data.reports.map((report) => [report.id, report]));
  for (const old of data.notifications || []) {
    const report = reports.get(old.report);
    if (!report) continue;
    // Legacy inbox entries stored only the action. Recover context once without replaying report history.
    const event = report.timeline.find((item) => item.action === old.action && item.time <= old.time);
    const actor = event && data.users.find((user) => user.id === event.by);
    if (!actor) continue;
    const completedBy = report.completedBy || report.timeline.find((item) => item.action === "finish")?.by;
    const snapshot = { ...report, staff: event.staff || (old.action === "accept" || old.action === "schedule" ? actor.id : report.staff) };
    if (old.action === "edit") Object.assign(snapshot, { verified: false, staff: "" });
    const inbox = { ...upgraded, notifications: [], notificationKeys: {} };
    publishReportNotification(inbox, snapshot, actor, old.action, {
      eventId: event.time + ":" + event.action, time: old.time, completedBy,
      note: event.note || (old.action === "approve" ? report.rejectionReason : undefined),
      date: event.date,
    });
    const migrated = inbox.notifications.find((item) => item.recipient.id === old.target);
    if (migrated && !upgraded.notificationKeys[keyFor(migrated)]) {
      upgraded.notificationKeys[keyFor(migrated)] = true;
      upgraded.notifications.push({ ...migrated, id: old.id, read: old.read });
    }
  }
  return upgraded;
}
