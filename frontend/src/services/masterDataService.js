import { catalogKey } from "../utils/values";

function locationRecords(data, target) {
  if (target.level === "building") return data.locations;
  const building = data.locations.find((row) => row.id === target.buildingId);
  if (target.level === "floor" && building) return building.floors;
  const floor = building?.floors.find((row) => row.id === target.floorId);
  if (target.level === "room" && floor) return floor.rooms;
  throw Error("DATA_MISSING");
}

function matchesLocation(report, record, field, legacyPrefix) {
  const id = report.location[field + "Id"];
  if (id === record.id) return true;
  return (!id || id === legacyPrefix + report.id) &&
    catalogKey(report.location[field]) === catalogKey(record.name);
}

export function locationDeletionImpact(data, target) {
  const records = locationRecords(data, target);
  const record = records.find((row) => row.id === target.id);
  if (!record) throw Error("DATA_MISSING");

  const building = target.level === "building" ? record : data.locations.find((row) => row.id === target.buildingId);
  const floor = target.level === "floor" ? record : building.floors.find((row) => row.id === target.floorId);
  const floors = target.level === "building" ? building.floors : [];
  const rooms = target.level === "floor" ? floor.rooms : floors.flatMap((row) => row.rooms);
  const floorIds = new Set(floors.map((row) => row.id));
  const roomIds = new Set(rooms.map((row) => row.id));
  if (target.level === "floor") floorIds.add(record.id);
  if (target.level === "room") roomIds.add(record.id);
  const linked = data.reports.some((report) => {
    const location = report.location;
    if (!location) return false;
    if (roomIds.has(location.roomId) || floorIds.has(location.floorId)) return true;
    if (!matchesLocation(report, building, "building", "legacy-building-")) return false;
    if (target.level === "building") return true;
    if (!matchesLocation(report, floor, "floor", "legacy-floor-")) return false;
    return target.level === "floor" || matchesLocation(report, record, "room", "legacy-area-");
  });
  if (linked) throw Error("LOCATION_IN_USE");
  return { name: record.name, floors: floors.length, rooms: rooms.length };
}
