import { useAppData } from "../../contexts/AppDataContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { ReportActions } from "../../components/reports/ReportActions";
import { ReportList, createdColumn, reportColumns } from "../../components/reports/ReportTable";
import { needsAdminAction } from "../../services/reportService";

export default function Reports() {
  const { db } = useAppData();
  const { t } = useLanguage();
  const columns = [
    ...reportColumns(),
    ["Kategori", (report) => t(report.category)],
    createdColumn,
    ["Tindakan", (report) => <ReportActions report={report} actions={["assign", "reject"]} />],
  ];
  return (
    <>
      <h1>{t("Kelola Pengaduan")}</h1>
      <ReportList mode="intake" rows={db.reports.filter(needsAdminAction)} columns={columns} />
    </>
  );
}
