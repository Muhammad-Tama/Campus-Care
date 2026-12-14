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
