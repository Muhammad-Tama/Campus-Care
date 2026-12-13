import { Link } from "react-router";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { DashboardHeading, DashboardReportPanel, DashboardSection } from "../../components/reports/DashboardCards";
import { completedBy, isAcceptedWork, isAwaitingAcceptance } from "../../services/reportService";
import { rolePath } from "../../routes/menus";

export default function Dashboard() {
  const { db } = useAppData();
  const { user } = useAuth();
  const { t } = useLanguage();
  const reports = db.reports.filter((report) => report.staff === user.id);
  const assigned = reports.filter(isAwaitingAcceptance);
  const active = reports.filter(isAcceptedWork).sort((a, b) => (a.schedule || "").localeCompare(b.schedule || ""));
  const finished = db.reports.filter((report) => completedBy(report) === user.id);
  const rated = finished.filter((report) => report.rating);
  const average = rated.length && rated.reduce((sum, report) => sum + report.rating.score, 0) / rated.length;
  return (
    <>
      <DashboardHeading title={t("Ruang kerja petugas")} account={user.name}>
        <Link className="btn" to={rolePath(user.role, "assignments")}>{t("Penugasan Saya")}</Link>
      </DashboardHeading>
      <div className="dashboard-grid dashboard-grid--technician">
        <div className="dashboard-stack">
          <DashboardReportPanel title="Penugasan baru" reports={assigned} />
          <DashboardReportPanel title="Jadwal pengerjaan" reports={active}
            details={(report) => <small>{report.schedule?.replace("T", " ") || "-"}</small>} />
        </div>
        <DashboardSection title="Ringkasan pekerjaan" to={rolePath(user.role, "history")} linkLabel="Riwayat Pekerjaan">
          <dl className="dashboard-submetrics">
            <div><dt>{t("Belum Diterima")}</dt><dd>{assigned.length}</dd></div>
            <div><dt>{t("Sudah Diterima")}</dt><dd>{active.length}</dd></div>
            <div><dt>{t("Pekerjaan selesai")}</dt><dd>{finished.length}</dd></div>
            <div><dt><Link to={rolePath(user.role, "reviews")}>{t("Rating pribadi")}</Link></dt><dd>{average ? average.toFixed(1) + " / 5" : "-"}</dd></div>
          </dl>
        </DashboardSection>
      </div>
    </>
  );
}
