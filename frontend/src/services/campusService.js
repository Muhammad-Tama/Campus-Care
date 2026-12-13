export const useMockApi = import.meta.env.VITE_USE_MOCK_API !== "false";

export function loadCampusService() {
  return import.meta.env.VITE_USE_MOCK_API !== "false"
    ? import("./mockCampusService")
    : import("./apiCampusService");
}
