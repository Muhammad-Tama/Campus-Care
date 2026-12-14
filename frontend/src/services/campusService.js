export const useMockApi = import.meta.env.VITE_USE_MOCK_API === "true";

export function loadCampusService() {
  return useMockApi
    ? import("./mockCampusService")
    : import("./apiCampusService");
}
