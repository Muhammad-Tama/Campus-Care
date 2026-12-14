import { catalogVersion } from "./catalogData";
import { notificationVersion } from "../services/notificationService";

export const cleanStartVersion = 2;

export function seed() {
  const accounts = [
    ["u0", "admin", "Alya Rahman", "Admin", "cfacec2faeb8098a13d4c539e98404ee78978594974fbd2f8ce5b3c39dd01e1e"],
    ["u1", "petugas", "Rafi Putra", "Petugas", "0df1797211f019119a6c01aa9890844e22d6453d501198044dc6594a80be940e"],
    ["u2", "pelapor", "Nadia Aulia", "Pelapor", "f4fdd17157f4b7f8c933cd0f073a62696773039b889e080c9bba0d6658785dce"],
  ];
  const users = accounts.map(([id, handle, name, role, hash]) => {
    const email = handle + "@campuscare.test";
    return { id, name, role, email, active: true, hash };
  });
  return {
    catalogVersion, notificationVersion, cleanStartVersion,
    users, categories: [], locations: [], reports: [], notifications: [], notificationKeys: {},
  };
}
