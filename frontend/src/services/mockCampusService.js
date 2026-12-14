import { changeInitialPassword, changePassword, registerReporter, saveProfile, signIn } from "./authService";
import { changeInbox, saveDueReminders } from "./notificationService";
import { createReport, removeReport, transition, updateReport } from "./reportService";
import { createTechnician, updateManagedUser } from "./userService";
import { removeCategory, removeLocation, saveCategory, saveLocation } from "./masterDataService";
import { cleanStartVersion } from "../data/mockData";
import { init, mutate, read } from "../data/mockStore";

const legacySessionKey = "cc.session";
const sessionKey = legacySessionKey + ".v" + cleanStartVersion;
const operations = {
  saveCategory, removeCategory, saveLocation, removeLocation, createTechnician, updateManagedUser,
  createReport, updateReport, removeReport, changeInbox, saveDueReminders, saveProfile, changePassword,
  reportAction(data, id, actorId, action, values) {
    return transition(data, data.reports.find((report) => report.id === id),
      data.users.find((user) => user.id === actorId), action, values);
  },
};

export function workspace(data = read()) {
  const users = data.users.map(({ hash, ...user }) => user);
  const user = users.find((record) => record.id === sessionStorage.getItem(sessionKey) && record.active);
  return { ...data, users, user };
}

export async function initialize() {
  const data = await init();
  sessionStorage.removeItem(legacySessionKey);
  return workspace(data);
}

export async function execute(operation, ...args) {
  if (operation === "login") {
    const data = read();
    const id = await signIn(data, ...args);
    const { hash, ...user } = data.users.find((account) => account.id === id);
    if (!user.mustChangePassword) sessionStorage.setItem(sessionKey, id);
    return user;
  }
  if (operation === "logout") {
    sessionStorage.removeItem(sessionKey);
    return;
  }
  if (operation === "register") {
    const id = await registerReporter(mutate, ...args);
    sessionStorage.setItem(sessionKey, id);
    return;
  }
  if (operation === "changeInitialPassword") {
    await mutate((data) => changeInitialPassword(data, ...args));
    sessionStorage.setItem(sessionKey, args[0]);
    return;
  }
  let result;
  await mutate(async (data) => { result = await operations[operation](data, ...args); });
  return result;
}
