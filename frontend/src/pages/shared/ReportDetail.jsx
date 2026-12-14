import { Fragment } from "react";
import { Link, Navigate, useParams } from "react-router";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import { Avatar } from "../../components/ui/Controls";
import { ReportActions } from "../../components/reports/ReportActions";
import { ReporterRating } from "../../components/reports/ReporterRating";
import { ReportStatus } from "../../components/reports/ReportTable";
import { actionLabels, allowed, completedBy, reportAccess, reportHistory } from "../../services/reportService";
import { rolePath } from "../../routes/menus";

function getLocationMap(location) {
  const address = location.mapAddress?.trim() || "";
  let query = address;
  let link;

  if (URL.canParse(address)) {
    const url = new URL(address);
    const mapsHost = /^(?:(?:www|maps)\.)?google\.(?:com|co\.id)$/.test(url.hostname);
    const mapsPage = mapsHost && (url.pathname === "/maps" || url.pathname.startsWith("/maps/"));
    const shareLink = url.hostname === "maps.app.goo.gl" ||
      (url.hostname === "goo.gl" && url.pathname.startsWith("/maps/"));
    if (url.protocol !== "https:" || (!mapsPage && !shareLink)) return null;

    link = url.href;
    if (mapsPage && (url.pathname === "/maps/embed" || url.pathname.startsWith("/maps/embed/"))) {
      return { link, embed: link };
    }
    query = mapsPage ? (url.searchParams.get("query") || url.searchParams.get("q") || "").trim() : "";
    if (!query) return { link };
  } else if (!address) {
    const lat = String(location.lat ?? "").trim();
    const lng = String(location.lng ?? "").trim();
    if (!lat || !lng || !Number.isFinite(+lat) || !Number.isFinite(+lng)) return null;
    query = lat + "," + lng;
  }

  const encoded = encodeURIComponent(query);
  return {
    link: link || "https://www.google.com/maps/search/?api=1&query=" + encoded,
    embed: "https://maps.google.com/maps?output=embed&q=" + encoded,
  };
}

export default function ReportDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { db } = useAppData();
  const { t } = useLanguage();
  const report = db.reports.find((row) => row.id === id);
  const access = reportAccess(report, user);
  if (!access) return <Navigate to="/403" replace />;

  const back = rolePath(user.role, "history");
  const history = reportHistory(report, user);
  const place = report.location;
  const location = [place.building, place.floor, place.room].join(" / ");
  if (access === "history") {
    const schedule = history.find((event) => event.date)?.date;
    return (
      <section className="card">
        <Link to={back}>← {t("Riwayat Pekerjaan")}</Link>
        <small>{report.id}</small>
        <h1>{report.title}</h1>
        <p>{t("Ditolak/Dibatalkan")}</p>
        <p>{t("Nama barang/fasilitas")} — {report.facilityName || "-"}</p>
        <p>{location}</p>
        {schedule && <p>{t("Jadwal")} · {schedule.replace("T", " ")}</p>}
        <h2>{t("Riwayat aktivitas")}</h2>
        {history.map((event, index) => (
          <article key={index}>
            <strong>{t(actionLabels[event.action] || event.action)}</strong>
            <small>{new Date(event.time).toLocaleString()}</small>
            {event.note && <p>{event.note}</p>}
          </article>
        ))}
      </section>
    );
  }

  const name = (accountId) => db.users.find((person) => person.id === accountId)?.name || "-";
  const building = db.locations.find((row) => row.id === place.buildingId);
  const map = getLocationMap(building || place);
  const permissions = allowed(report, user);
  const reporter = user.role === "Pelapor";
  const otherActions = Object.keys(permissions).filter((action) => action !== "rate" && permissions[action]);
  const rating = user.role === "Admin" || completedBy(report) === user.id ? report.rating : null;
  const decline = report.status === "Menunggu" && report.assignment === "declined" &&
    report.timeline.find((event) => event.action === "decline");

  return (
    <>
      <Link to={back}>← {t(user.role === "Petugas" ? "Riwayat Pekerjaan" : "Riwayat Pengaduan")}</Link>
      <small>{report.id}</small>
      <h1>{report.title}</h1>
      <div className="row">
        <div><ReportStatus report={report} /></div>
        <span>{t(report.verified ? "Terverifikasi" : "Belum diverifikasi")}</span>
      </div>
      <div className="grid2">
        <section className="card">
          <h2>{t("Detail laporan")}</h2>
          <p>{report.description}</p>
          <dl>
            {Object.entries({
              Pelapor: name(report.owner),
              Petugas: name(report.staff),
              Kategori: t(report.category),
              "Nama barang/fasilitas": report.facilityName,
              Lokasi: location,
              Jadwal: report.schedule?.replace("T", " "),
              "Selesai aktual": report.finished && new Date(report.finished).toLocaleString(),
            }).map(([label, value]) => (
              <Fragment key={label}>
                <dt>{t(label)}</dt>
                <dd>{value || "-"}</dd>
              </Fragment>
            ))}
          </dl>
          {map ? (
            <div className="location-map">
              {map.embed && <iframe title={t("Peta Google Maps")} loading="lazy" src={map.embed} />}
              <a className="btn quiet" href={map.link} target="_blank" rel="noreferrer">{t("Buka di Google Maps")}</a>
            </div>
          ) : <p>{t("Lokasi belum ditentukan")}</p>}
        </section>
        <section className="card">
          <h2>{t("Dokumentasi")}</h2>
          {[["Sebelum", report.before], ["Sesudah", report.after]].map(([label, image]) => (
            <div key={label}>
              <h4>{t(label)}</h4>
              {image ? (
                <a href={image} download={label + ".jpg"}>
                  <img className="proof" src={image} alt={t(label)} />
                </a>
              ) : <span>-</span>}
            </div>
          ))}
          {report.result && <p><strong>{t("Hasil perbaikan")}</strong><br />{report.result}</p>}
          {(decline || report.status === "Ditolak") && (
            <p><strong>{t("Alasan penolakan")}</strong>{" "}
              {decline?.note || report.rejectionReason || report.timeline.find((event) => ["reject", "request"].includes(event.action))?.note}
            </p>
          )}
          {reporter && report.status === "Selesai" && (
            <div>
              <h3>{t("Rating Pelayanan")}</h3>
              <ReporterRating report={report} user={user} />
            </div>
          )}
          {!reporter && rating && (
            <div>
              <h3>{t("Rating Pelayanan")}</h3>
              <p>{rating.score} / 5</p>
              <p>{rating.note}</p>
            </div>
          )}
        </section>
      </div>
      {(otherActions.length > 0 || report.request) && (
        <section className="card">
          <h2>{t("Tindakan")}</h2>
          {report.request && <p>{t("Pengajuan penolakan")} · {report.request}</p>}
          <ReportActions key={report.id} report={report} actions={otherActions} />
        </section>
      )}
      <div className="grid2">
        {[["Riwayat aktivitas", history], ["Komentar", report.comments]].map(([title, items]) => (
          <section className="card" key={title}>
            <h2>{t(title)}</h2>
            {!items.length && <p>{t("Belum ada data")}</p>}
            {items.map((item, index) => {
              const author = db.users.find((person) => person.id === item.by);
              return (
                <article key={index} className={title === "Komentar" ? "profile-comment" : undefined}>
                  {title === "Komentar" && <Avatar user={author} />}
                  <div>
                    <strong>{item.action ? t(actionLabels[item.action] || item.action) : name(item.by)}</strong>
                    <small>
                      {item.action && name(item.by) + " · "}
                      {author?.role && t(author.role) + " · "}{new Date(item.time).toLocaleString()}
                    </small>
                    {item.fromStatus && item.status && <small>{t(item.fromStatus)} → {t(item.status)}</small>}
                    <p>{[item.note, item.date?.replace("T", " "), item.staff && name(item.staff)].filter(Boolean).join(" · ")}</p>
                  </div>
                </article>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}
