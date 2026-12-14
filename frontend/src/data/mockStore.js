import { migrateCatalog } from "./catalogData";
import { cleanStartVersion, seed } from "./mockData";
import { migrateNotifications } from "../services/notificationService";

const key = "campuscare.v1";
function load() {
  const stored = localStorage.getItem(key);
  try { return JSON.parse(stored); } catch { return null; }
}
let pending = Promise.resolve();

function withLock(run) {
  if (navigator.locks) return navigator.locks.request(key, run);
  const result = pending.then(run);
  pending = result.catch(() => {});
  return result;
}

function upgrade(data) {
  return migrateNotifications(migrateCatalog(data));
}

export function read() {
  const data = load();
  return data?.cleanStartVersion >= cleanStartVersion ? upgrade(data) : null;
}

export function save(data) {
  localStorage.setItem(key, JSON.stringify(data));
}

export async function init() {
  return withLock(async () => {
    const existing = load();
    const data = existing?.cleanStartVersion >= cleanStartVersion ? upgrade(existing) : seed();
    if (data !== existing) save(data);
    return data;
  });
}

export async function mutate(change) {
  return withLock(async () => {
    const db = read();
    if (!db) throw Error("DATA_MISSING");
    await change(db);
    save(db);
    return db;
  });
}
