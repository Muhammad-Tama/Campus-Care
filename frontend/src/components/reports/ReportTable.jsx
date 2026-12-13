import { useState } from "react";
import { Link } from "react-router";
import { useAppData } from "../../contexts/AppDataContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { isAwaitingAcceptance } from "../../services/reportService";
import { Pager, Status } from "../ui/Controls";

const reportDate = (report) => new Date(report.created).toLocaleDateString("sv-SE");

export function ReportStatus({ report, note }) {
  const { t } = useLanguage();
  const detail = note ?? (isAwaitingAcceptance(report) ? "Menunggu ACC" :
    report.status === "Menunggu" && report.assignment === "declined" ? "Perlu penugasan ulang" : "");
  return <><Status value={report.status} />{detail && <small>{t(detail)}</small>}</>;
}

export function ReportTabs({ tabs, active, onChange, label = "Status" }) {
  const { t } = useLanguage();
  return (
    <div className="section-tabs" role="group" aria-label={t(label)}>
      {tabs.map((tab) => (
        <button key={tab} type="button" className={tab === active ? undefined : "quiet"}
          aria-pressed={tab === active} onClick={() => onChange(tab)}>
          {t(tab)}
        </button>
      ))}
    </div>
  );
}

export function reportColumns(status = (report) => <ReportStatus report={report} />) {
  return [
    ["Pengaduan", (report) => (
      <><Link to={"/app/report/" + report.id}>{report.title}</Link><small>{report.id}</small></>
    )],
    ["Nama barang/fasilitas", (report) => report.facilityName || "-"],
    ["Lokasi", (report) => [report.location.building, report.location.floor, report.location.room].filter(Boolean).join(" · ")],
    ["Status", status],
  ];
}

export const createdColumn = ["Tanggal", reportDate];
export const scheduleColumn = ["Jadwal", (report) => report.schedule?.replace("T", " ") || "-"];

export function ReportList({ rows, columns, scope, mode = "standard" }) {
  const { db } = useAppData();
  const { t } = useLanguage();
  const [filters, setFilters] = useState({});
  const set = (key) => (event) => setFilters({ ...filters, [key]: event.target.value });
  const groups = [
    ["category", "Kategori", [...new Set([...db.categories, ...rows.map((r) => r.category)])]],
    ["building", "Gedung", [...new Set([...db.locations.map((building) => building.name), ...rows.map((r) => r.location.building)])]],
  ];
  if (mode === "people") {
    for (const [key, role] of [["owner", "Pelapor"], ["staff", "Petugas"]]) {
      groups.push([key, role, db.users.filter((user) => user.role === role).map((user) => user.id)]);
    }
  }
  const filtered = rows.filter((report) => {
    const query = [report.id, report.title, report.facilityName, report.location.building, report.location.room].join(" ").toLowerCase();
    return query.includes((filters.query || "").trim().toLowerCase()) &&
      (!filters.category || report.category === filters.category) &&
      (!filters.building || report.location.building === filters.building) &&
      (!filters.owner || report.owner === filters.owner) &&
      (!filters.staff || report.staff === filters.staff || report.past?.includes(filters.staff)) &&
      (!filters.date || reportDate(report) === filters.date);
  }).sort((a, b) => filters.sort === "old" ? a.created.localeCompare(b.created) : b.created.localeCompare(a.created));

  return (
    <>
      <div className="filters">
        <input aria-label={t("Cari laporan")} placeholder={t("Cari laporan")} value={filters.query || ""} onChange={set("query")} />
        {groups.map(([key, label, values]) => (
          <select key={key} aria-label={t(label)} value={filters[key] || ""} onChange={set(key)}>
            <option value="">{t(label)}</option>
            {values.map((value) => (
              <option key={value} value={value}>{key === "owner" || key === "staff" ? db.users.find((user) => user.id === value)?.name : t(value)}</option>
            ))}
          </select>
        ))}
        <input aria-label={t("Tanggal")} type="date" value={filters.date || ""} onChange={set("date")} />
        {mode !== "intake" && (
          <select aria-label={t("Urutan")} value={filters.sort || "new"} onChange={set("sort")}>
            <option value="new">{t("Terbaru")}</option>
            <option value="old">{t("Terlama")}</option>
          </select>
        )}
      </div>
      <section key={scope} className="card motion-tab">
        <Pager key={JSON.stringify([scope, filters])} rows={filtered} render={(page) => (
          <div>
            <small className="table-hint">{t("Geser tabel untuk melihat kolom lainnya.")}</small>
            <div className="tablewrap report-table" tabIndex={0} role="region" aria-label={t("Daftar pengaduan")}>
              <table>
                <thead><tr>{columns.map(([label]) => <th key={label} scope="col">{t(label)}</th>)}</tr></thead>
                <tbody>{page.map((report) => (
                  <tr key={report.id}>{columns.map(([label, cell]) => <td key={label}>{cell(report)}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        )} />
      </section>
    </>
  );
}
