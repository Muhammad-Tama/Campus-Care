export const campusTimeZone = "Asia/Jakarta";
const dayFormatter = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: campusTimeZone });
export const campusDay = (time) => dayFormatter.format(new Date(time));

function activeAccount(db, id, role) {
  return db.users.find((user) => user.id === id && user.role === role && user.active);
}

export function notificationsFor(db, user) {
  if (!user || !activeAccount(db, user.id, user.role)) return [];
  return db.notifications.filter(({ recipient }) => recipient?.id === user.id && recipient.role === user.role)
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}
