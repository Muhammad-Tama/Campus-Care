import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import { ReportFields } from "../../components/reports/ReportFields";

export default function CreateReport() {
  const { user } = useAuth();
  const { execute, db } = useAppData();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  if (user.role !== "Pelapor") return <Navigate to="/403" replace />;

  const ready = db.categories.length > 0 && db.locations.some((building) =>
    building.floors.some((floor) => floor.rooms.length > 0));

  async function submit(event) {
    event.preventDefault();
    if (!ready || saving) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      const id = await execute("createReport", user.id, values, photo);
      navigate("/app/report/" + id);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <h1>{t("Buat Pengaduan")}</h1>
      <form className="card" onSubmit={submit}>
        {!ready && <p role="status">{t("REPORT_MASTER_REQUIRED")}</p>}
        <ReportFields onPhotoChange={setPhoto} />
        <button disabled={!ready || saving} aria-busy={saving}>{t("Simpan")}</button>
        {error && <p role="alert">{t(error)}</p>}
      </form>
    </>
  );
}
