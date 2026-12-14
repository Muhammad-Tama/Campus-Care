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
