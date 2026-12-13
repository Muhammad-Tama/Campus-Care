import { allowed, isAcceptedWork, isAwaitingAcceptance, needsAdminAction, reportAccess } from "./reportService";

const assignmentTypes = new Set([
  "newAssignment", "assignmentUpdated", "assignmentReminder", "assignmentTransferred", "assignmentCancelled", "workContinues",
]);
const adminActionTypes = new Set(["reportReceived", "reportEdited", "assignmentDeclined"]);
const scheduleTypes = new Set(["workScheduled", "scheduleUpdated", "scheduleReminder"]);

export function notificationDestination(db, user, item) {
  const account = db.users.find(({ id, role, active }) => id === user?.id && role === user?.role && active);
  if (!account || item.recipient.id !== account.id || item.recipient.role !== account.role) return null;
  const report = db.reports.find(({ id }) => id === item.reportId);
  const access = reportAccess(report, account);
  if (!access) return null;

  let label = "Lihat Pengaduan";
  if (access === "full") {
    if (item.type === "ratingReminder" && allowed(report, account).rate) {
      label = "Berikan Rating";
    } else if (scheduleTypes.has(item.type) && report.schedule && isAcceptedWork(report)) {
      label = "Lihat Jadwal";
    } else if (assignmentTypes.has(item.type) &&
      (isAwaitingAcceptance(report) || (account.role === "Petugas" && isAcceptedWork(report)))) {
      label = "Lihat Penugasan";
    }
  }
  const requiresAction = label === "Berikan Rating" ||
    (["newAssignment", "assignmentReminder"].includes(item.type) && isAwaitingAcceptance(report)) ||
    (adminActionTypes.has(item.type) && needsAdminAction(report)) ||
    (item.type === "rejectionRequested" && !!report.request);
  return { to: "/app/report/" + encodeURIComponent(report.id), label, requiresAction };
}
