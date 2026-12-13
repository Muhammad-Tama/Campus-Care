import { useState } from "react";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { ReportActions } from "../../components/reports/ReportActions";
import { ReportList, ReportTabs, createdColumn, reportColumns, scheduleColumn } from "../../components/reports/ReportTable";
import { isAcceptedWork, isAwaitingAcceptance } from "../../services/reportService";

const tabs = ["Belum Diterima", "Sudah Diterima"];

export default function Assignments() {
  const { db } = useAppData();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [tab, setTab] = useState(tabs[0]);
  const offered = tab === tabs[0];
  const matches = offered ? isAwaitingAcceptance : isAcceptedWork;
  const reports = db.reports.filter((report) => report.staff === user.id && matches(report));
  const columns = [
    ...reportColumns(),
    offered ? createdColumn : scheduleColumn,
    ["Tindakan", (report) => report.request ? t("Pengajuan penolakan") : (
      <ReportActions report={report} actions={offered ? ["accept", "decline"] : ["schedule", "finish"]} />
    )],
  ];
  return (
    <>
      <h1>{t("Penugasan Saya")}</h1>
      <ReportTabs tabs={tabs} active={tab} onChange={setTab} label="Penugasan" />
      <ReportList rows={reports} columns={columns} scope={tab} />
    </>
  );
}
