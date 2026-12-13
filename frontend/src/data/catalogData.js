export const categories = [
  "Ruang Kelas",
  "Laboratorium",
  "Komputer",
  "Jaringan Internet",
  "AC",
  "Proyektor",
  "Lift",
  "Fasilitas Lainnya",
  "Toilet",
];

export const catalogVersion = 3;
export const catalogKey = (name) => String(name ?? "").trim().toLowerCase();

function canonicalCategory(name) {
  return categories.find((category) => catalogKey(category) === catalogKey(name)) || name;
}

function migrateLocations(data) {
  const locations = [];
  const legacyFacilities = data.facilities || [];

  for (const source of [...(data.locations || []), ...legacyFacilities]) {
    if (!source.building) continue;
    let building = locations.find((row) => catalogKey(row.name) === catalogKey(source.building));
    if (!building) {
      building = { id: "legacy-building-" + locations.length, name: source.building, lat: "", lng: "", floors: [] };
      locations.push(building);
    }
    if (building.lat === "" && source.lat != null && source.lat !== "" && source.lng != null && source.lng !== "") {
      building.lat = source.lat;
      building.lng = source.lng;
    }
    if (!source.floor) continue;
    let floor = building.floors.find((row) => catalogKey(row.name) === catalogKey(source.floor));
    if (!floor) {
      floor = { id: building.id + "-floor-" + building.floors.length, name: source.floor, rooms: [] };
      building.floors.push(floor);
    }
    if (source.room && !floor.rooms.some((row) => catalogKey(row.name) === catalogKey(source.room))) {
      floor.rooms.push({ id: floor.id + "-area-" + floor.rooms.length, name: source.room });
    }
  }

  const reports = data.reports.map((report) => {
    if (report.location) return report;
    const old = { ...legacyFacilities.find((facility) => facility.id === report.facility?.id), ...report.facility };
    const building = locations.find((row) => catalogKey(row.name) === catalogKey(old.building));
    const floor = building?.floors.find((row) => catalogKey(row.name) === catalogKey(old.floor));
    const room = floor?.rooms.find((row) => catalogKey(row.name) === catalogKey(old.room));
    return {
      ...report,
      category: canonicalCategory(report.category || old.category),
      facilityName: report.facilityName || old.name,
      location: {
        buildingId: building?.id || "legacy-building-" + report.id,
        floorId: floor?.id || "legacy-floor-" + report.id,
        roomId: room?.id || "legacy-area-" + report.id,
        building: old.building, floor: old.floor, room: old.room,
        lat: old.lat ?? "", lng: old.lng ?? "",
      },
    };
  });

  return {
    ...data,
    locations,
    categories: [...new Set([...categories, ...(data.categories || []).map(canonicalCategory),
      ...legacyFacilities.map((facility) => canonicalCategory(facility.category)).filter(Boolean)])],
    reports,
  };
}

export function migrateCatalog(data) {
  if (!data || data.catalogVersion >= catalogVersion) return data;
  const current = data.catalogVersion >= 2 ? data : migrateLocations(data);
  const { facilities, ...catalog } = current;
  return {
    ...catalog,
    catalogVersion,
    users: current.users.map(({ technicianType, ...user }) => user),
    reports: current.reports.map(({ facility, ...report }) => ({
      ...report,
      facilityName: report.facilityName ?? facility?.name ?? facilities?.find((row) => row.id === facility?.id)?.name ?? "",
    })),
  };
}
