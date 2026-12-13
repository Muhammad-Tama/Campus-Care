import { useState } from "react";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { RatingEntries, RatingSummary } from "../../components/reports/RatingEntries";

import { completedBy } from "../../services/reportService";

export default function Reviews() {
  const { db } = useAppData();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const ratings = db.reports.filter((report) => completedBy(report) === user.id && report.rating);
  const rows = ratings.filter((report) => [
    report.id, report.title, report.rating.note, db.users.find((person) => person.id === report.owner)?.name,
  ].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <h1>{t("Penilaian Saya")}</h1>
      <div className="stats"><RatingSummary name={user.name} reviews={ratings} /></div>
      <div className="filters">
        <input aria-label={t("Cari")} placeholder={t("Cari")} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <RatingEntries key={query} reports={rows} people={db.users} />
    </>
  );
}
