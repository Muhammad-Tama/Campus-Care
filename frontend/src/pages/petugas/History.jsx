import { useState } from "react";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { ReportList, ReportStatus, ReportTabs, reportColumns, scheduleColumn } from "../../components/reports/ReportTable";
import { completedBy, reportAccess, reportHistory, staffWorkStatus } from "../../services/reportService";

const tabs = ["Belum Selesai", "Selesai", "Ditolak/Dibatalkan"];

export default function History() {
  const { db } = useAppData();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [tab, setTab] = useState(tabs[0]);
  const reports = db.reports.filter((report) => staffWorkStatus(report, user) === tab).map((report) => {
    if (reportAccess(report, user) === "full") return report;
    const history = reportHistory(report, user);
    return {
      id: report.id,
      title: report.title,
      created: report.created,
      category: report.category,
      facilityName: report.facilityName,
      location: report.location,
      status: "Ditolak",
      schedule: history.find((event) => event.date)?.date,
      rejectionReason: history.find((event) => event.action === "decline")?.note,
    };
  });
  const columns = [
    ...reportColumns((report) => <ReportStatus report={report} note={tab === tabs[2] ? tabs[2] : undefined} />),
    scheduleColumn,
    tab === tabs[2] ? ["Alasan penolakan", (report) => report.rejectionReason || "-"] : [
      "Hasil perbaikan", (report) => completedBy(report) === user.id ? (
        <>{report.result || "-"}{report.after && <small><a href={report.after} download>{t("Sesudah")}</a></small>}</>
      ) : "-",
    ],
  ];
  return (
    <>
      <h1>{t("Riwayat Pekerjaan")}</h1>
      <ReportTabs tabs={tabs} active={tab} onChange={setTab} />
      <ReportList rows={reports} columns={columns} scope={tab} />
    </>
  );
}
