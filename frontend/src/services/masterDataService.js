import { uid } from "../utils/values";

import { catalogKey } from "../data/catalogData";

export function saveCategory(data, edit, values) {
  const name = values.name?.trim();
  if (!name) throw Error("REQUIRED");
  if (data.categories.some((category) => category !== edit.id && catalogKey(category) === catalogKey(name))) throw Error("DUPLICATE");
  if (edit.id) {
    if (!data.categories.includes(edit.id)) throw Error("DATA_MISSING");
    data.categories = data.categories.map((category) => category === edit.id ? name : category);
  } else data.categories.push(name);
}

export function removeCategory(data, row) {
  data.categories = data.categories.filter((category) => category !== row.name);
}

function locationRecords(data, target) {
  if (target.level === "building") return data.locations;
  const building = data.locations.find((row) => row.id === target.buildingId);
  if (target.level === "floor" && building) return building.floors;
  const floor = building?.floors.find((row) => row.id === target.floorId);
  if (target.level === "room" && floor) return floor.rooms;
  throw Error("DATA_MISSING");
}

export function saveLocation(data, target, values) {
  const records = locationRecords(data, target);
  const existing = records.find((row) => row.id === target.id);
  if (target.id && !existing) throw Error("DATA_MISSING");
  const name = values.name?.trim();
  if (!name) throw Error("REQUIRED");
  if (records.some((row) => row.id !== target.id && catalogKey(row.name) === catalogKey(name))) throw Error("DUPLICATE");

  const fields = { name };
  if (target.level === "building") {
    const mapAddress = values.mapAddress;
    if (mapAddress !== undefined && (typeof mapAddress !== "string" || mapAddress.trim().length > 255)) {
      throw Error("MAP_ADDRESS");
    }
    fields.floors = existing?.floors || [];
    if (mapAddress !== undefined) {
      Object.assign(fields, { mapAddress: mapAddress.trim(), lat: "", lng: "" });
    } else if (!existing) {
      Object.assign(fields, { mapAddress: "", lat: "", lng: "" });
    }
  }
  if (target.level === "floor") fields.rooms = existing?.rooms || [];

  if (existing) Object.assign(existing, fields);
  else records.push({ id: uid(), ...fields });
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

export function removeLocation(data, target, confirmed) {
  const impact = locationDeletionImpact(data, target);
  if (confirmed.name !== impact.name || confirmed.floors !== impact.floors || confirmed.rooms !== impact.rooms) {
    throw Error("LOCATION_DELETE_CHANGED");
  }
  const records = locationRecords(data, target);
  records.splice(records.findIndex((row) => row.id === target.id), 1);
}
