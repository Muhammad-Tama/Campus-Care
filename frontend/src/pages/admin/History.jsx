import { useState } from "react";
import { useAppData } from "../../contexts/AppDataContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { ReportList, ReportTabs, createdColumn, reportColumns, scheduleColumn } from "../../components/reports/ReportTable";
import { states } from "../../services/reportService";

export default function History() {
  const { db } = useAppData();
  const { t } = useLanguage();
  const [tab, setTab] = useState(states[0]);
  const columns = [
    ...reportColumns(),
    ["Petugas", (report) => db.users.find((user) => user.id === report.staff)?.name || "-"],
    scheduleColumn,
    createdColumn,
  ];
  return (
    <>
      <h1>{t("Riwayat Pengaduan")}</h1>
      <ReportTabs tabs={states} active={tab} onChange={setTab} />
      <ReportList mode="people" rows={db.reports.filter((report) => report.status === tab)} columns={columns} scope={tab} />
    </>
  );
}
