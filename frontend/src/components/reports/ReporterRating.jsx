import { useLanguage } from "../../contexts/LanguageContext";
import { ReportActions } from "./ReportActions";

export function ReporterRating({ report, user }) {
  const { lang, t } = useLanguage();
  if (user.role !== "Pelapor" || report.owner !== user.id || report.status !== "Selesai") return null;

  const rating = report.rating;
  if (!rating) return <ReportActions report={report} actions={["rate"]} />;

  const timestamp = rating.time ?? report.timeline?.find((event) => event.action === "rate" && event.by === user.id)?.time;
  const date = timestamp && !Number.isNaN(Date.parse(timestamp)) ? new Date(timestamp) : null;
  return (
    <div>
      <strong><span aria-hidden="true">★ </span>{rating.score} / 5 {t("bintang")}</strong>
      <p>{rating.note || "-"}</p>
      <small>
        {t("Tanggal penilaian")}{" "}
        {date ? <time dateTime={date.toISOString()}>{date.toLocaleDateString(lang === "en" ? "en-GB" : "id-ID")}</time> : "-"}
      </small>
    </div>
  );
}
