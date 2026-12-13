import { uid, now } from "../utils/values";
import { publishReportNotification, removeReportNotifications } from "./notificationService";

export const states = ["Menunggu", "Diproses", "Selesai", "Ditolak"];
export const actionLabels = {
  create: "Laporan dibuat",
  edit: "Laporan diperbarui",
  verify: "Verifikasi",
  assign: "Tugaskan petugas",
  reassign: "Tugaskan ulang",
  confirmAssignment: "Verifikasi dan tugaskan",
  accept: "Terima dan jadwalkan",
  decline: "Tolak penugasan",
  schedule: "Ubah jadwal",
  start: "Mulai pekerjaan",
  finish: "Selesaikan pekerjaan",
  request: "Ajukan penolakan",
  approve: "Setujui penolakan",
  continue: "Lanjutkan pekerjaan",
  reject: "Tolak laporan",
  comment: "Kirim komentar",
  rate: "Kirim penilaian",
};
export function needsAdminAction(report) {
  return report.status === "Menunggu" && !report.staff && report.assignment !== "offered";
}

export function isAwaitingAcceptance(report) {
  return report.status === "Menunggu" && !!report.staff && report.assignment === "offered";
}

export function isAcceptedWork(report) {
  return report.status === "Diproses" && report.assignment === "accepted";
}

export function completedBy(report) {
  if (report.status !== "Selesai") return null;
  return report.completedBy || report.timeline.find((event) => event.action === "finish")?.by;
}

export function staffWorkStatus(report, user) {
  const access = reportAccess(report, user);
  if (!access) return null;
  if (access === "history" || report.status === "Ditolak") return "Ditolak/Dibatalkan";
  return report.status === "Selesai" ? "Selesai" : "Belum Selesai";
}

export function reportAccess(report, user) {
  if (!report || !user || user.active === false || user.mustChangePassword) return null;
  if (user.role === "Admin") return "full";
  if (user.role === "Pelapor") return report.owner === user.id ? "full" : null;
  if (user.role !== "Petugas") return null;
  if (report.status === "Selesai") {
    if (completedBy(report) === user.id) return "full";
    if (report.staff === user.id) return "history";
  } else if (report.staff === user.id) {
    return "full";
  }
  return report.past?.includes(user.id) ? "history" : null;
}

export function reportHistory(report, user) {
  const access = reportAccess(report, user);
  if (access === "full") return report.timeline;
  if (access !== "history") return [];
  return report.timeline
    .filter((event) => event.by === user.id || event.staff === user.id || event.previousStaff === user.id)
    .map(({ action, by, time, note, date, staff, previousStaff, fromStatus, status }) => ({
      action, by, time, note, date, fromStatus, status,
      staff: staff === user.id ? staff : undefined,
      previousStaff: previousStaff === user.id ? previousStaff : undefined,
    }));
}

export function allowed(r, u) {
  if (reportAccess(r, u) !== "full") return {};
  const a = u.role === "Admin",
    p = u.role === "Pelapor" && r.owner === u.id,
    t = u.role === "Petugas" && r.staff === u.id;
  const pendingAdmin = needsAdminAction(r);
  const offered = t && isAwaitingAcceptance(r);
  const open = t && isAcceptedWork(r) && !r.request;
  return {
    edit: (a || p) && pendingAdmin && !r.verified && !r.assignment,
    remove: (a || p) && pendingAdmin && !r.verified && !r.assignment,
    reject: a && pendingAdmin,
    assign: a && pendingAdmin,
    accept: offered,
    decline: offered,
    schedule: open,
    finish: open,
    request: open,
    approve: a && !!r.request,
    continue: a && !!r.request,
    comment: p || (t && r.assignment === "accepted"),
    rate: p && r.status === states[2] && !r.rating,
  };
}
export function transition(db, r, u, action, v = {}) {
  const permissions = allowed(r, u);
  if (!Object.hasOwn(permissions, action) || !permissions[action]) throw Error("FORBIDDEN");
  const required = (x) => {
    if (!String(x || "").trim()) throw Error("REQUIRED");
  };
  if (
    [
      "decline",
      "reject",
      "request",
      "continue",
      "schedule",
      "finish",
      "comment",
      "rate",
    ].includes(action)
  )
    required(v.note);
  if (
    ["accept", "schedule"].includes(action) &&
    (!/^[0-9]{4,}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}/.test(v.date || "") || !(new Date(v.date) > new Date()))
  )
    throw Error("DATE");
  const fromStatus = r.status;
  const oldSchedule = r.schedule;
  const eventId = uid();
  const time = now();
  let previousStaff;
  let eventAction = action;
  switch (action) {
    case "assign":
      if (
        !db.users.some(
          (x) => x.active && x.role === "Petugas" && x.id === v.staff
        )
      )
        throw Error("REQUIRED");
      eventAction = r.assignment === "declined" ? "reassign" : r.verified ? "assign" : "confirmAssignment";
      if (eventAction === "reassign") {
        previousStaff = r.lastDeclinedBy || r.timeline.find((event) => event.action === "decline")?.by;
      }
      r.assignmentOfferedAt = time;
      r.assignmentOfferId = eventId;
      r.verified = true;
      r.schedule = "";
      r.staff = v.staff;
      r.assignment = "offered";
      break;
    case "decline":
      if (!r.past?.includes(u.id)) r.past = [...(r.past || []), u.id];
      r.staff = "";
      r.assignment = "declined";
      r.lastDeclinedBy = u.id;
      break;
    case "accept":
      r.assignment = "accepted";
      r.status = states[1];
      r.schedule = v.date;
      break;
    case "schedule":
      r.schedule = v.date;
      break;
    case "request":
      r.request = v.note;
      break;
    case "continue":
      r.request = "";
      break;
    case "reject":
    case "approve":
      r.rejectionReason = action === "approve" ? r.request : v.note;
      r.status = states[3];
      r.request = "";
      break;
    case "finish":
      required(v.photo);
      r.after = v.photo;
      r.result = v.note;
      r.finished = now();
      r.completedBy = u.id;
      r.status = states[2];
      break;
    case "rate":
      if (![1, 2, 3, 4, 5].includes(Number(v.score))) throw Error("REQUIRED");
      r.rating = { score: Number(v.score), note: v.note.trim(), time };
      break;
    case "comment":
      r.comments.push({ by: u.id, time: now(), note: v.note });
      break;
    default:
      throw Error("FORBIDDEN");
  }
  r.timeline.unshift({
    action: eventAction,
    by: u.id,
    time,
    note: v.note || "",
    date: v.date,
    staff: v.staff,
    fromStatus: fromStatus !== r.status ? fromStatus : undefined,
    status: fromStatus !== r.status ? r.status : undefined,
  });
  if (action !== "schedule" || oldSchedule !== r.schedule) {
    publishReportNotification(db, r, u, eventAction, {
      eventId, time, previousStaff, completedBy: completedBy(r), date: v.date,
      note: action === "approve" ? r.rejectionReason : v.note,
    });
  }
}

function withPrevious(rows, previous) {
  return previous && !rows.some((row) => row.id === previous.id) ? [...rows, previous] : rows;
}

export function getReportOptions(db, selection, previous) {
  const old = previous?.location;
  const sameBuilding = old && selection.buildingId === old.buildingId;
  const sameFloor = sameBuilding && selection.floorId === old.floorId;
  const buildings = withPrevious(db.locations, old && {
    id: old.buildingId, name: old.building, lat: old.lat, lng: old.lng, floors: [],
  });
  const building = buildings.find((row) => row.id === selection.buildingId);
  const floors = withPrevious(building?.floors || [], sameBuilding && {
    id: old.floorId, name: old.floor, rooms: [],
  });
  const floor = floors.find((row) => row.id === selection.floorId);
  return {
    categories: [...new Set([...db.categories, ...(previous ? [previous.category] : [])])],
    buildings,
    floors,
    rooms: withPrevious(floor?.rooms || [], sameFloor && { id: old.roomId, name: old.room }),
  };
}

function reportFields(db, values, photo, previous) {
  const title = values.title?.trim();
  const description = values.description?.trim();
  const facilityName = typeof values.facilityName === "string" ? values.facilityName.trim() : "";
  if (!photo || !title || !description || !facilityName || facilityName.length > 140) throw Error("Lengkapi formulir dan foto");
  const options = getReportOptions(db, values, previous);
  if (!options.categories.includes(values.category)) throw Error("REQUIRED");

  const building = options.buildings.find((row) => row.id === values.buildingId);
  const floor = options.floors.find((row) => row.id === values.floorId);
  const room = options.rooms.find((row) => row.id === values.roomId);
  if (!building || !floor || !room) throw Error("Pilih lokasi lengkap");
  return {
    title, description, category: values.category, before: photo,
    facilityName,
    location: {
      buildingId: building.id, floorId: floor.id, roomId: room.id,
      building: building.name, floor: floor.name, room: room.name,
      lat: building.lat, lng: building.lng,
    },
  };
}

function recordReportChange(db, report, account, action, changed = true) {
  const time = now();
  report.timeline.unshift({ action, by: account.id, time });
  if (changed) publishReportNotification(db, report, account, action, { eventId: uid(), time });
}

export function createReport(db, accountId, values, photo) {
  const account = db.users.find((user) => user.id === accountId && user.active);
  if (account?.role !== "Pelapor") throw Error("FORBIDDEN");
  const report = {
    ...reportFields(db, values, photo),
    id: "CC-" + uid().slice(0, 8).toUpperCase(), owner: account.id,
    status: states[0], verified: false, staff: "", assignment: "", created: now(),
    timeline: [], comments: [], past: [],
  };
  db.reports.unshift(report);
  recordReportChange(db, report, account, "create");
  return report.id;
}

export function updateReport(db, id, accountId, values, photo) {
  const account = db.users.find((user) => user.id === accountId && user.active);
  const report = db.reports.find((row) => row.id === id);
  if (!allowed(report, account).edit) throw Error("FORBIDDEN");
  const fields = reportFields(db, values, photo, report);
  const changed = Object.entries(fields).some(([key, value]) =>
    value !== report[key] && (typeof value !== "object" || JSON.stringify(value) !== JSON.stringify(report[key]))
  );
  Object.assign(report, fields);
  recordReportChange(db, report, account, "edit", changed);
}

export function removeReport(db, id, accountId) {
  const account = db.users.find((user) => user.id === accountId && user.active);
  if (!allowed(db.reports.find((row) => row.id === id), account).remove) throw Error("FORBIDDEN");
  db.reports = db.reports.filter((row) => row.id !== id);
  removeReportNotifications(db, id);
}
