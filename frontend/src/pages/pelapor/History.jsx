import { useState } from "react";
import { Link } from "react-router";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { ReportList, ReportTabs, createdColumn, reportColumns, scheduleColumn } from "../../components/reports/ReportTable";
import { ReporterRating } from "../../components/reports/ReporterRating";
import { rolePath } from "../../routes/menus";
import { states } from "../../services/reportService";

const tabs = ["Semua", ...states];

export default function History() {
  const { db } = useAppData();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [tab, setTab] = useState(tabs[0]);
  const reports = db.reports.filter((report) => report.owner === user.id && (tab === tabs[0] || report.status === tab));
  const columns = [
    ...reportColumns(),
    ["Petugas", (report) => db.users.find((person) => person.id === report.staff)?.name || "-"],
    scheduleColumn,
    createdColumn,
    ["Rating Pelayanan", (report) => report.status === "Selesai" ? <ReporterRating report={report} user={user} /> : "-"],
  ];
  return (
    <>
      <div className="row">
        <h1>{t("Riwayat Pengaduan")}</h1>
        <Link className="btn" to={rolePath(user.role, "new")}>{t("Buat Pengaduan")}</Link>
      </div>
      <ReportTabs tabs={tabs} active={tab} onChange={setTab} />
      <ReportList rows={reports} columns={columns} scope={tab} />
    </>
  );
}
