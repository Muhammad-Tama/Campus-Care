import { uid } from "../utils/values";

export const reporterTypes = ["Mahasiswa", "Dosen", "Tenaga Kependidikan"];
export async function passwordHash(email, password) {
  const data = new TextEncoder().encode(
    email.trim().toLowerCase() + "|" + password
  );
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
}

export async function signIn(db, { email, password }) {
  const address = email.trim().toLowerCase();
  const hash = await passwordHash(address, password);
  const user = db.users.find((u) => u.active && u.email === address && u.hash === hash);
  if (!user) throw Error("Email atau sandi salah");
  return user.id;
}

export function reporterDetails(values, required = false) {
  const reporterType = values.reporterType || "";
  const academicId = values.academicId?.trim() || "";
  const faculty = values.faculty?.trim() || "";
  const program = values.program?.trim() || "";
  if (reporterType || academicId || required) {
    if (!reporterTypes.includes(reporterType) || !academicId) throw Error("REQUIRED");
  }
  if (required && (!faculty || (reporterType === "Mahasiswa" && !program))) {
    throw Error("REQUIRED");
  }
  return { reporterType, academicId, faculty, program };
}

export async function registerReporter(write, { name, email, password, confirm, phone, ...details }) {
  if (!name.trim() || password !== confirm) throw Error("Periksa nama dan konfirmasi sandi");
  if (password.length < 8) throw Error("Sandi minimal 8 karakter");
  const biodata = reporterDetails(details, true);
  if (!phone?.trim()) throw Error("REQUIRED");
  const address = email.trim().toLowerCase();
  const hash = await passwordHash(address, password);
  const id = uid();
  await write((db) => {
    if (db.users.some((u) => u.email === address)) throw Error("Email sudah terdaftar");
    db.users.push({ id, email: address, hash, name: name.trim(), phone: phone.trim(), active: true, role: "Pelapor", ...biodata });
  });
  return id;
}

function activeAccount(db, id) {
  const account = db.users.find((user) => user.id === id && user.active);
  if (!account) throw Error("FORBIDDEN");
  return account;
}

async function verifyCurrentPassword(account, password) {
  if (!password || (await passwordHash(account.email, password)) !== account.hash) {
    throw Error("Sandi saat ini salah");
  }
}

export async function saveProfile(db, id, values, avatar) {
  const account = activeAccount(db, id);
  if (account.mustChangePassword) throw Error("FORBIDDEN");
  const name = values.name.trim();
  const email = values.email.trim().toLowerCase();
  if (!name || !email) throw Error("REQUIRED");
  const profile = { name, phone: values.phone?.trim() || "" };
  if (email !== account.email) {
    await verifyCurrentPassword(account, values.currentPassword);
    if (db.users.some((user) => user.id !== id && user.email === email)) {
      throw Error("Email sudah terdaftar");
    }
    profile.email = email;
    profile.hash = await passwordHash(email, values.currentPassword);
  }
  if (account.role === "Pelapor") {
    const identity = account.academicId
      ? { reporterType: account.reporterType, academicId: account.academicId }
      : {};
    Object.assign(profile, reporterDetails({ ...values, ...identity }));
  }
  if (account.role === "Petugas") profile.skills = values.skills?.trim() || "";
  if (avatar !== undefined) profile.avatar = avatar;
  Object.assign(account, profile);
}

export function validateNewPassword(password, confirm) {
  if (!password || password.length < 8 || !password.trim()) throw Error("Sandi minimal 8 karakter");
  if (password !== confirm) throw Error("Konfirmasi sandi tidak cocok");
}

export async function changePassword(db, id, { currentPassword, password, confirm }) {
  const account = activeAccount(db, id);
  if (account.mustChangePassword) throw Error("FORBIDDEN");
  validateNewPassword(password, confirm);
  await verifyCurrentPassword(account, currentPassword);
  account.hash = await passwordHash(account.email, password);
}

export async function changeInitialPassword(db, id, { currentPassword, password, confirm }) {
  const account = activeAccount(db, id);
  if (account.role !== "Petugas" || !account.mustChangePassword) throw Error("FORBIDDEN");
  validateNewPassword(password, confirm);
  await verifyCurrentPassword(account, currentPassword);
  if (password === currentPassword) throw Error("Sandi baru harus berbeda dari sandi awal");
  account.hash = await passwordHash(account.email, password);
  account.mustChangePassword = false;
}
