import { Link } from "react-router";
import { useLanguage } from "../../contexts/LanguageContext";
import { Pager } from "../ui/Controls";

import { completedBy } from "../../services/reportService";

export function RatingSummary({ name, reviews }) {
  const { t } = useLanguage();
  const average = reviews.length && reviews.reduce((sum, report) => sum + report.rating.score, 0) / reviews.length;
  return (
    <section><small>{name}</small><b>{average ? average.toFixed(1) + " / 5" : "—"}</b>
      <small>{reviews.length} {t("Ulasan")}</small></section>
  );
}

export function RatingEntries({ reports, people }) {
  const { t } = useLanguage();
  const name = (id) => people.find((user) => user.id === id)?.name;
  return (
    <section className="card">
      <Pager rows={reports} render={(rows) => rows.map((report) => (
        <div className="entry" key={report.id}>
          <div>
            <Link to={"/app/report/" + report.id}>{report.title}</Link>
            <small>{t("Pelapor")} · {name(report.owner)} / {t("Petugas")} · {name(completedBy(report))}</small>
          </div>
          <span>{report.rating.score} / 5 · {report.rating.note}</span>
        </div>
      ))} />
    </section>
  );
}
