import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import { Field, Pager } from "../../components/ui/Controls";
import { catalogKey } from "../../data/catalogData";
import { locationDeletionImpact } from "../../services/masterDataService";

const levels = {
  building: { name: "Gedung", add: "Tambah gedung", edit: "Edit gedung" },
  floor: { name: "Lantai", add: "Tambah lantai", edit: "Edit lantai" },
  room: { name: "Ruangan/Area", add: "Tambah ruangan/area", edit: "Edit ruangan/area" },
};

function matchingLocations(buildings, query) {
  const term = catalogKey(query);
  if (!term) return buildings;
  return buildings.flatMap((building) => {
    if ([building.name, building.mapAddress].some((value) => catalogKey(value).includes(term))) return [building];
    const floors = building.floors.flatMap((floor) => {
      if (catalogKey(floor.name).includes(term)) return [floor];
      const rooms = floor.rooms.filter((room) => catalogKey(room.name).includes(term));
      return rooms.length ? [{ ...floor, rooms }] : [];
    });
    return floors.length ? [{ ...building, floors }] : [];
  });
}

function getMapQuery(location) {
  if (!location) return "";
  if (location.mapAddress) return location.mapAddress;
  const { lat, lng } = location;
  if (String(lat ?? "").trim() && String(lng ?? "").trim() &&
    Number.isFinite(+lat) && Number.isFinite(+lng) && Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180) {
    return lat + "," + lng;
  }
  return "";
}

function LocationMap({ location }) {
  const { t } = useLanguage();
  const query = getMapQuery(location);
  if (!query) return <p className="location-map-empty">{t("Lokasi belum ditentukan")}</p>;
  const embed = new URL("https://maps.google.com/maps");
  embed.search = new URLSearchParams({ output: "embed", q: query });
  const link = new URL("https://www.google.com/maps/search/");
  link.search = new URLSearchParams({ api: "1", query });
  return (
    <div className="location-map">
      <iframe title={t("Peta Google Maps") + " — " + (location.name || query)} loading="lazy"
        src={embed.href} />
      <p>{location.mapAddress || t("Alamat belum tercatat")}</p>
      <a className="btn quiet" href={link.href}
        target="_blank" rel="noreferrer">{t("Buka di Google Maps")}</a>
    </div>
  );
}

function LocationActions({ record, level, parent, open, remove, busy, removing, children }) {
  const { t } = useLanguage();
  const target = { ...parent, level, id: record.id };
  return (
    <div className="actions">
      {children}
      <button type="button" className="quiet" aria-label={t(levels[level].edit) + " " + record.name}
        disabled={busy} onClick={() => open(target, record)}>{t("Edit")}</button>
      <button type="button" className="quiet" aria-label={t("Hapus") + " " + record.name}
        disabled={busy} aria-busy={removing?.id === record.id && removing?.level === level} onClick={() => remove(target)}>{t("Hapus")}</button>
    </div>
  );
}

export default function Locations() {
  const { db, execute } = useAppData();
  const { t } = useLanguage();
  const [editor, setEditor] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [mapSearch, setMapSearch] = useState("");
  const [mapAddress, setMapAddress] = useState(undefined);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(null);
  const busy = saving || removing !== null;
  const preview = mapAddress === undefined ? editor?.record : { mapAddress };
  const rows = matchingLocations(db.locations, query);
  const floorCounts = new Map(db.locations.map((building) => [building.id, building.floors.length]));

  function open(target, record) {
    setEditor({ target, record });
    setMapSearch(record?.mapAddress || "");
    setMapAddress(undefined);
    setError("");
  }

  function searchMap() {
    if (!mapSearch.trim()) return;
    setMapAddress(mapSearch.trim());
    setError("");
  }

  function clearMap() {
    setMapSearch("");
    setMapAddress("");
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (editor.target.level === "building") {
      if (mapSearch.trim() !== (preview?.mapAddress || "")) {
        setError("Klik Cari Lokasi untuk meninjau alamat sebelum menyimpan.");
        return;
      }
      if (mapAddress !== undefined) values.mapAddress = mapAddress;
    }
    setSaving(true);
    setError("");
    try {
      await execute("saveLocation", editor.target, values);
      setEditor(null);
      setError("");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(target) {
    if (busy) return;
    try {
      const impact = locationDeletionImpact(db, target);
      const message = t("LOCATION_DELETE_CONFIRM")
        .replace("{floors}", String(impact.floors))
        .replace("{rooms}", String(impact.rooms))
        .replace("{name}", () => impact.name);
      if (!window.confirm(message)) return;
      setRemoving(target);
      setError("");
      await execute("removeLocation", target, impact);
      setEditor((current) => {
        const edited = current?.target;
        const removed = edited && (edited.id === target.id ||
          (target.level === "building" && edited.buildingId === target.id) ||
          (target.level === "floor" && edited.floorId === target.id));
        return removed ? null : current;
      });
      setError("");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setRemoving(null);
    }
  }

  return (
    <>
      <div className="row">
        <h1>{t("Data Lokasi")}</h1>
        <button type="button" disabled={busy} onClick={() => open({ level: "building" })}>{t(levels.building.add)}</button>
      </div>
      <div className="filters">
        <input aria-label={t("Cari lokasi")} placeholder={t("Cari lokasi")} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {editor && (
        <form className="card" key={JSON.stringify(editor.target)} onSubmit={submit}>
          <h2>{t(levels[editor.target.level][editor.record ? "edit" : "add"])}</h2>
          {editor.target.parentName && <small>{editor.target.parentName}</small>}
          <Field label={t(levels[editor.target.level].name)}>
            <input name="name" required defaultValue={editor.record?.name} autoFocus />
          </Field>
          {editor.target.level === "building" && (
            <>
              <Field label={t("Lokasi Google Maps")}>
                <input type="search" value={mapSearch} maxLength={255}
                  placeholder={t("Nama gedung, nama tempat, atau alamat jalan")}
                  onChange={(event) => setMapSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") { event.preventDefault(); searchMap(); }
                  }} />
              </Field>
              <div className="actions">
                <button type="button" className="quiet" disabled={!mapSearch.trim()} onClick={searchMap}>{t("Cari Lokasi")}</button>
                {getMapQuery(preview) && (
                  <button type="button" className="quiet" onClick={clearMap}>{t("Hapus lokasi Google Maps")}</button>
                )}
              </div>
              <LocationMap location={preview} />
            </>
          )}
          <div className="actions">
            <button disabled={busy} aria-busy={saving}>{t("Simpan")}</button>
            <button type="button" className="quiet" disabled={saving} onClick={() => { setEditor(null); setError(""); }}>{t("Batal")}</button>
          </div>
        </form>
      )}
      {error && <p role="alert">{t(error)}</p>}
      <section className="card">
        <Pager key={query} rows={rows} render={(buildings) => (
          <div className="location-tree">
            {buildings.map((building) => (
              <article className="location-building" key={building.id}>
                <h2>{building.name}</h2>
                <LocationMap location={building} />
                <LocationActions record={building} level="building" open={open} remove={remove} busy={busy} removing={removing}>
                  <button type="button" disabled={busy} onClick={() => open({ level: "floor", buildingId: building.id, parentName: building.name })}>
                    {t(levels.floor.add)}
                  </button>
                </LocationActions>
                <details className="location-floors">
                  <summary><ChevronDown size={16} aria-hidden="true" />{t("Daftar Lantai")} ({floorCounts.get(building.id)})</summary>
                  {building.floors.map((floor) => {
                    const parent = { buildingId: building.id, floorId: floor.id, parentName: building.name };
                    return (
                      <details key={floor.id}>
                        <summary><ChevronDown size={16} aria-hidden="true" />{t("Lantai")} {floor.name}</summary>
                        <LocationActions record={floor} level="floor" parent={parent} open={open} remove={remove} busy={busy} removing={removing}>
                          <button type="button" disabled={busy} onClick={() => open({ ...parent, level: "room", parentName: building.name + " / " + floor.name })}>
                            {t(levels.room.add)}
                          </button>
                        </LocationActions>
                        {floor.rooms.map((room) => (
                          <div key={room.id} className="entry row">
                            <span>{room.name}</span>
                            <LocationActions record={room} level="room" parent={{ ...parent, parentName: building.name + " / " + floor.name }}
                              open={open} remove={remove} busy={busy} removing={removing} />
                          </div>
                        ))}
                      </details>
                    );
                  })}
                </details>
              </article>
            ))}
          </div>
        )} />
      </section>
    </>
  );
}
