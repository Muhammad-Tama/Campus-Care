import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { actionLabels, states } from "../../services/reportService";
import { ReportStatus } from "../../components/reports/ReportTable";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { DashboardHeading, DashboardReportPanel, StatSummary } from "../../components/reports/DashboardCards";
import { rolePath } from "../../routes/menus";

export default function Dashboard() {
  const { db } = useAppData();
  const { user } = useAuth();
  const { t } = useLanguage();
  const reports = db.reports.filter((report) => report.owner === user.id);
  const recent = [...reports].sort((a, b) => b.created.localeCompare(a.created));
  const scheduled = reports.filter((report) => report.schedule && report.status === "Diproses")
    .sort((a, b) => a.schedule.localeCompare(b.schedule));
  const results = recent.filter((report) => report.status === "Selesai");

  return (
    <>
      <DashboardHeading title={t("Pengaduan saya")} account={user.name}>
        <Link className="btn" to={rolePath(user.role, "new")}>{t("Buat Pengaduan")} <ArrowRight size={17} aria-hidden="true" /></Link>
      </DashboardHeading>
      <StatSummary className="metric-summary--reporter" metrics={[
        { name: t("Total pengaduan"), value: reports.length },
        ...states.map((status) => ({ name: t(status), value: reports.filter((report) => report.status === status).length })),
      ]} />
      <div className="dashboard-grid dashboard-grid--reporter">
        <DashboardReportPanel title="Lacak pengaduan" reports={recent} to={rolePath(user.role, "history")} linkLabel="Riwayat Pengaduan"
          details={(report) => (
            <><ReportStatus report={report} /><small>{t(actionLabels[report.timeline[0]?.action] || "Perkembangan terakhir")}</small></>
          )} />
        <div className="dashboard-stack">
          <DashboardReportPanel title="Jadwal perbaikan" reports={scheduled}
            details={(report) => <small>{report.schedule.replace("T", " ")}</small>} />
          <DashboardReportPanel title="Hasil pengaduan" reports={results}
            details={(report) => <small>{report.result || t("Selesai")}</small>} />
        </div>
      </div>
    </>
  );
}
