import { Link } from "react-router";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { DashboardHeading, DashboardReportPanel, DashboardSection, StatSummary } from "../../components/reports/DashboardCards";
import { isAwaitingAcceptance, needsAdminAction, states } from "../../services/reportService";
import { rolePath } from "../../routes/menus";

const colors = ["#986411", "#00649B", "#23764D", "#AC3C35"];

export default function Dashboard() {
  const { db } = useAppData();
  const { user } = useAuth();
  const { t } = useLanguage();
  const reports = db.reports;
  const counts = states.map((status, i) => ({
    name: t(status), value: reports.filter((report) => report.status === status).length, fill: colors[i],
  }));
  const categoryCounts = new Map();
  for (const report of reports) {
    categoryCounts.set(report.category, (categoryCounts.get(report.category) || 0) + 1);
  }
  const cats = [...categoryCounts].sort((a, b) => b[1] - a[1]);
  const largestCategory = cats[0]?.[1];
  const ratings = reports.filter((report) => report.rating);
  const average = ratings.length && ratings.reduce((sum, report) => sum + report.rating.score, 0) / ratings.length;
  const recent = [...reports].sort((a, b) => b.created.localeCompare(a.created));
  const scheduled = reports.filter((report) => report.schedule && report.status === "Diproses")
    .sort((a, b) => a.schedule.localeCompare(b.schedule));
  const technicians = db.users.filter((person) => person.role === "Petugas");

  return (
    <>
      <DashboardHeading title={t("Ringkasan pengaduan")} account={user.name}>
        <Link className="btn" to={rolePath(user.role, "reports")}>{t("Kelola Pengaduan")}</Link>
      </DashboardHeading>
      <StatSummary metrics={[{ name: t("Total pengaduan"), value: reports.length }, ...counts]} />

      <div className="dashboard-grid dashboard-grid--analytics">
        <DashboardSection title="Pengaduan per kategori">
          {cats.length ? (
            <ul className="category-chart">
              {cats.map(([category, count]) => (
                <li key={category}>
                  <span>{t(category)}</span>
                  <strong>{count}</strong>
                  <div className="category-track" aria-hidden="true"><span style={{ width: (count / largestCategory) * 100 + "%" }} /></div>
                </li>
              ))}
            </ul>
          ) : <p className="empty">{t("Belum ada data")}</p>}
        </DashboardSection>
        <DashboardSection title="Status penanganan">
          {reports.length ? (
            <div className="status-overview">
              <div className="status-chart">
                <ResponsiveContainer width="100%" height={152}>
                  <PieChart>
                    <Pie data={counts.filter(({ value }) => value)} dataKey="value" innerRadius={47} outerRadius={68} paddingAngle={2} isAnimationActive={false}>
                      {counts.filter(({ value }) => value).map(({ name, fill }) => <Cell key={name} fill={fill} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="status-legend">
                {counts.map(({ name, value, fill }) => (
                  <li key={name}><i style={{ backgroundColor: fill }} aria-hidden="true" /> <span>{name}</span> <strong>{value}</strong></li>
                ))}
              </ul>
            </div>
          ) : <p className="empty">{t("Belum ada data")}</p>}
          <dl className="dashboard-submetrics">
            <div><dt>{t("Perlu tindakan Admin")}</dt><dd>{reports.filter(needsAdminAction).length}</dd></div>
            <div><dt>{t("Menunggu ACC")}</dt><dd>{reports.filter(isAwaitingAcceptance).length}</dd></div>
          </dl>
        </DashboardSection>
      </div>

      <div className="dashboard-grid dashboard-grid--operations">
        <DashboardReportPanel title="Pengaduan terbaru" reports={recent} to={rolePath(user.role, "history")} linkLabel="Riwayat Pengaduan" />
        <DashboardReportPanel title="Jadwal pengerjaan" reports={scheduled}
          details={(report) => <small>{report.schedule.replace("T", " ")}</small>} />
      </div>
      <div className="dashboard-grid dashboard-grid--operations">
        <DashboardSection title="Ringkasan penugasan">
          {technicians.length ? (
            <div className="tablewrap" tabIndex={0} role="region" aria-label={t("Ringkasan penugasan")}>
              <table>
                <thead><tr><th scope="col">{t("Petugas")}</th>
                  {states.slice(0, 3).map((status) => <th key={status} scope="col" className="numeric">{t(status)}</th>)}
                </tr></thead>
                <tbody>{technicians.map((person) => (
                  <tr key={person.id}>
                    <th scope="row">{person.name}</th>
                    {states.slice(0, 3).map((status) => (
                      <td key={status} className="numeric">{reports.filter((report) => report.staff === person.id && report.status === status).length}</td>
                    ))}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="empty">{t("Belum ada data")}</p>}
        </DashboardSection>
        <DashboardSection title="Rating Pelayanan" to={rolePath(user.role, "reviews")} linkLabel="Lihat semua">
          <p className="dashboard-rating">{average ? average.toFixed(1) + " / 5" : t("Belum ada penilaian")}</p>
        </DashboardSection>
      </div>
    </>
  );
}
