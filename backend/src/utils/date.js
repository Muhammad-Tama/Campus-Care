export const CAMPUS_TIME_ZONE = "Asia/Jakarta";

const dayFormatter = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeZone: CAMPUS_TIME_ZONE,
});

const dateTimeFormatter = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: CAMPUS_TIME_ZONE,
});

export function campusDay(date = new Date()) {
  return dayFormatter.format(new Date(date));
}

/**
 * Format a Date/timestamp into `YYYY-MM-DDTHH:mm` in Asia/Jakarta for `<input type="datetime-local">`.
 */
export function formatCampusSchedule(date) {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return dateTimeFormatter.format(parsed).replace(" ", "T");
}

/**
 * Parse a `datetime-local` or ISO string, defaulting naive timestamps to Asia/Jakarta (+07:00),
 * and ensure it is strictly in the future.
 */
export function parseFutureCampusDate(raw) {
  const value = String(raw || "").trim();
  if (!/^[0-9]{4,}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]+)?)?(Z|[+-][0-9]{2}:[0-9]{2})?$/.test(value)) {
    return null;
  }
  const hasZone = /(Z|[+-][0-9]{2}:[0-9]{2})$/.test(value);
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  const isoInput = hasZone ? withSeconds : `${withSeconds}+07:00`;
  const parsed = new Date(isoInput);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
    return null;
  }
  return parsed;
}
