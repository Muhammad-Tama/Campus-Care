import { catalogVersion } from "./catalogData";
import { notificationVersion } from "../services/notificationService";

export const cleanStartVersion = 2;

export function seed() {
  return {
    catalogVersion,
    notificationVersion,
    cleanStartVersion,
    users: [],
    categories: [],
    locations: [],
    reports: [],
    notifications: [],
    notificationKeys: {},
  };
}