import { useState } from "react";
import { useAppData } from "../../contexts/AppDataContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { RatingEntries, RatingSummary } from "../../components/reports/RatingEntries";

import { completedBy } from "../../services/reportService";

export default function Reviews() {
  const { db } = useAppData();
  const { t } = useLanguage();
  const [staff, setStaff] = useState("");
  const [query, setQuery] = useState("");
  const staffMembers = db.users.filter((user) => user.role === "Petugas");
  const ratings = db.reports.filter((report) => report.rating);
  const name = (id) => db.users.find((user) => user.id === id)?.name;
  const rows = ratings.filter((report) => (!staff || completedBy(report) === staff) &&
    [report.id, report.title, name(report.owner), name(completedBy(report)), report.rating.note]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <h1>{t("Rating Pelayanan")}</h1>
      <div className="stats">
        {staffMembers.filter((user) => !staff || user.id === staff).map((user) => (
          <RatingSummary key={user.id} name={user.name} reviews={ratings.filter((report) => completedBy(report) === user.id)} />
        ))}
      </div>
      <div className="filters">
        <input aria-label={t("Cari")} placeholder={t("Cari")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label={t("Petugas")} value={staff} onChange={(e) => setStaff(e.target.value)}>
          <option value="">{t("Petugas")}</option>
          {staffMembers.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
        </select>
      </div>
      <RatingEntries key={staff + ":" + query} reports={rows} people={db.users} />
    </>
  );
}
