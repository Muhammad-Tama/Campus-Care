import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import { ReportFields } from "../../components/reports/ReportFields";
import { allowed } from "../../services/reportService";

export default function EditReport() {
  const { id } = useParams();
  const { user } = useAuth();
  const { db, execute } = useAppData();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const report = db.reports.find((row) => row.id === id);
  if (!allowed(report, user).edit) return <Navigate to="/403" replace />;

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      const photo = draft?.id === id ? draft.photo || report.before : report.before;
      await execute("updateReport", id, user.id, values, photo);
      navigate("/app/report/" + id);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <h1>{t("Edit laporan")}</h1>
      <form key={id} className="card" onSubmit={submit}>
        <ReportFields report={report} onPhotoChange={(photo) => setDraft({ id, photo })} />
        <button disabled={saving} aria-busy={saving}>{t("Simpan")}</button>
        {error && <p role="alert">{t(error)}</p>}
      </form>
    </>
  );
}
