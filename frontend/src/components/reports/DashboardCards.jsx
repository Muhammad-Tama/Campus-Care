import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext";
import { Status } from "../ui/Controls";

export function DashboardHeading({ title, account, children }) {
  return (
    <header className="dashboard-heading">
      <div>
        <h1>{title}</h1>
        <p>{account}</p>
      </div>
      {children}
    </header>
  );
}

export function StatSummary({ metrics, className = "" }) {
  return (
    <dl className={"metric-summary " + className}>
      {metrics.map(({ name, value }) => (
        <div className="metric" key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DashboardSection({ title, to, linkLabel, children }) {
  const { t } = useLanguage();
  return (
    <section className="dashboard-panel">
      <header className="dashboard-panel-header">
        <h2>{t(title)}</h2>
        {to && <Link to={to} className="dashboard-panel-link">{t(linkLabel)} <ArrowRight size={15} aria-hidden="true" /></Link>}
      </header>
      {children}
    </section>
  );
}

export function DashboardReportPanel({ title, reports, details, to, linkLabel }) {
  const { t } = useLanguage();
  return (
    <DashboardSection title={title} to={to} linkLabel={linkLabel}>
      {!reports.length && <p className="empty">{t("Belum ada data")}</p>}
      {reports.length > 0 && (
        <ul className="dashboard-report-list">
          {reports.slice(0, 5).map((report) => (
            <li className="dashboard-report-row" key={report.id}>
              <div className="dashboard-report-name">
                <Link to={"/app/report/" + report.id}>{report.title}</Link>
                <small>{report.id}</small>
              </div>
              <div className="dashboard-report-details">
                {details ? details(report) : <Status value={report.status} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}
