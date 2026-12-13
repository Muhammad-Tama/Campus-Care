import { ApiError, request, withImage } from "./api";

const segment = encodeURIComponent;
const list = (items) => Array.isArray(items) ? items.filter((item) => item != null) : [];
const userFields = ({ hash, password, ...account }) => account;
const reportPath = (id) => "/reports/" + segment(id);

export async function initialize() {
  let data;
  try {
    data = await request("/workspace");
  } catch (error) {
    if (error.status !== 401) throw error;
  }
  if (data != null && typeof data !== "object") throw new ApiError("API_RESPONSE");
  const user = data?.user ? userFields(data.user) : undefined;
  const users = list(data?.users).map(userFields);
  return {
    user,
    users: user ? [...users.filter((account) => account.id !== user.id), user] : users,
    categories: list(data?.categories),
    locations: list(data?.locations).map((building) => ({
      ...building,
      floors: list(building.floors).map((floor) => ({ ...floor, rooms: list(floor.rooms) })),
    })),
    reports: list(data?.reports).map((report) => ({
      ...report,
      location: report.location || {},
      timeline: list(report.timeline),
      comments: list(report.comments),
      past: list(report.past),
    })),
    notifications: list(data?.notifications),
  };
}

const send = (method, path, body) => request(path, { method, body });
const operations = {
  async login(values) {
    let response;
    try { response = await send("POST", "/auth/login", values); } catch (error) {
      if (error.status === 401) throw Error("Email atau sandi salah");
      throw error;
    }
    if (!response?.user?.id || !response.user.role) throw new ApiError("API_RESPONSE");
    return userFields(response.user);
  },
  logout: () => send("POST", "/auth/logout"),
  register: (values) => send("POST", "/auth/register", values),
  changeInitialPassword: (_id, values) => send("PATCH", "/auth/initial-password", values),
  saveProfile: (_id, values, avatar) => send("PATCH", "/profile",
    withImage(avatar === "" ? { ...values, removeAvatar: true } : values, "avatar", avatar)),
  changePassword: (_id, values) => send("PATCH", "/profile/password", values),
  createTechnician: (_actor, values) => send("POST", "/users/technicians", values),
  updateManagedUser: (_actor, id, _role, values) => send("PATCH", "/users/" + segment(id), values),
  saveCategory: (edit, values) => edit.id
    ? send("PATCH", "/categories/" + segment(edit.id), values)
    : send("POST", "/categories", values),
  removeCategory: (row) => send("DELETE", "/categories/" + segment(row.id)),
  saveLocation: ({ level, id, buildingId, floorId }, values) => send(
    id ? "PATCH" : "POST", "/locations/" + level + (id ? "/" + segment(id) : ""), { ...values, buildingId, floorId }),
  removeLocation: ({ level, id }, confirmed) =>
    send("DELETE", "/locations/" + level + "/" + segment(id), confirmed),
  async createReport(_actor, values, photo) {
    const response = await send("POST", "/reports", withImage(values, "photo", photo));
    if (!response?.id) throw new ApiError("API_RESPONSE");
    return response.id;
  },
  updateReport: (id, _actor, values, photo) => send("PATCH", reportPath(id), withImage(values, "photo", photo)),
  removeReport: (id) => send("DELETE", reportPath(id)),
  reportAction(id, _actor, action, { photo, ...values }) {
    const resource = action === "rate" ? "/rating" : action === "comment" ? "/comments" : "/actions/" + segment(action);
    return send("POST", reportPath(id) + resource, withImage(values, "photo", photo));
  },
  changeInbox: (_user, operation, ids) => send("POST", "/notifications/actions", { operation, ids }),
};

export function execute(operation, ...args) {
  return operations[operation](...args);
}
