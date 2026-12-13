import { uid } from "../utils/values";
import { passwordHash, reporterDetails, validateNewPassword } from "./authService";

const managedRoles = ["Pelapor", "Petugas"];

function requireAdmin(db, actorId) {
  if (!db.users.some((user) => user.id === actorId && user.active && user.role === "Admin")) throw Error("FORBIDDEN");
}

export function usersForAdmin(db, actorId, role) {
  requireAdmin(db, actorId);
  if (!managedRoles.includes(role)) throw Error("FORBIDDEN");
  return db.users.filter((user) => user.role === role).map((user) => {
    const { id, name, email, active, phone, avatar } = user;
    return {
      id, name, email, active, phone, avatar,
      ...(role === "Petugas"
        ? { skills: user.skills }
        : { reporterType: user.reporterType, academicId: user.academicId, faculty: user.faculty, program: user.program }),
    };
  });
}

export const openAssignments = (db, id) => db.reports.filter((report) =>
  report.staff === id && ["Menunggu", "Diproses"].includes(report.status)
);

function generalFields(values) {
  const name = values.name?.trim();
  const phone = values.phone?.trim() || "";
  if (!name || name.length > 100 || phone.length > 30 || !["yes", "no"].includes(values.active)) throw Error("REQUIRED");
  return { name, phone, active: values.active === "yes" };
}

function technicianFields(values) {
  const skills = values.skills?.trim() || "";
  if (skills.length > 160) throw Error("REQUIRED");
  return { skills };
}

export async function createTechnician(db, actorId, values) {
  requireAdmin(db, actorId);
  if (Object.hasOwn(values, "role")) throw Error("FORBIDDEN");
  const profile = generalFields(values);
  const technician = technicianFields(values);
  const email = values.email?.trim().toLowerCase() || "";
  if (!profile.phone || !technician.skills || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error("REQUIRED");
  validateNewPassword(values.password, values.confirm);
  if (db.users.some((user) => user.email.toLowerCase() === email)) throw Error("Email sudah terdaftar");
  const hash = await passwordHash(email, values.password);
  if (db.users.some((user) => user.email.toLowerCase() === email)) throw Error("Email sudah terdaftar");
  let id;
  do { id = "PTG-" + uid().replaceAll("-", "").slice(0, 12).toUpperCase(); } while (db.users.some((user) => user.id === id));
  db.users.push({ id, ...profile, ...technician, email, hash, role: "Petugas", mustChangePassword: true });
  return id;
}

export function updateManagedUser(db, actorId, targetId, role, values) {
  requireAdmin(db, actorId);
  if (!managedRoles.includes(role) || ["role", "password", "hash", "email"].some((key) => Object.hasOwn(values, key))) throw Error("FORBIDDEN");
  const account = db.users.find((user) => user.id === targetId && user.role === role);
  if (!account) throw Error("DATA_MISSING");
  const profile = generalFields(values);
  if (role === "Petugas" && !profile.active && openAssignments(db, targetId).length) throw Error("PETUGAS_ASSIGNED");
  const fields = role === "Petugas" ? technicianFields(values) : reporterDetails(values);
  Object.assign(account, profile, fields);
}
