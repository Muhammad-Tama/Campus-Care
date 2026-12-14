import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { rolePath } from "../../routes/menus";
import { actionLabels, allowed } from "../../services/reportService";
import { Field, Picture } from "../ui/Controls";

const noteLabels = {
  decline: "Alasan penolakan",
  reject: "Alasan penolakan",
  request: "Alasan penolakan",
  continue: "Catatan atau alasan",
  schedule: "Alasan perubahan jadwal",
  finish: "Hasil perbaikan",
  comment: "Komentar",
  rate: "Ulasan",
  accept: "Catatan atau alasan",
};

function labelFor(action, report) {
  if (action !== "assign") return actionLabels[action];
  if (report.assignment === "declined") return actionLabels.reassign;
  return report.verified ? actionLabels.assign : actionLabels.confirmAssignment;
}

function ReportActionForm({ action, report, onClose }) {
  const { db, execute } = useAppData();
  const { user } = useAuth();
  const { t } = useLanguage();
  const dialog = useRef(null);
  const technicians = db.users.filter((person) => person.role === "Petugas" && person.active);
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { dialog.current.showModal(); }, []);

  function closeDialog() {
    const node = dialog.current;
    if (!node?.open || node.dataset.exiting) return;
    node.dataset.exiting = "true";
    node.inert = true;
    const animations = node.getAnimations?.() || [];
    if (!animations.length) node.close();
    else Promise.allSettled(animations.map((animation) => animation.finished)).then(() => node.close());
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      await execute("reportAction", report.id, user.id, action, { ...values, photo });
      closeDialog();
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} className="card report-action-dialog" aria-label={t(labelFor(action, report))}
      onClose={onClose} onCancel={(event) => { event.preventDefault(); if (!saving) closeDialog(); }}>
      <form onSubmit={submit}>
        <div>
          <h2>{t(labelFor(action, report))}</h2>
          <small>{report.id} · {report.title}</small>
        </div>
        {action === "assign" && (
          <Field label={t("Petugas")}>
            <select name="staff" required defaultValue="">
              <option value="">-</option>
              {technicians.map((person) => (
                <option key={person.id} value={person.id}>
                  {[person.name, person.skills || t("Keahlian belum diisi")].join(" · ")}
                </option>
              ))}
            </select>
          </Field>
        )}
        {action === "assign" && !technicians.length && <p role="status">{t("ASSIGN_TECHNICIAN_REQUIRED")}</p>}
        {["accept", "schedule"].includes(action) && (
          <Field label={t("Tanggal dan jam")}>
            <input name="date" type="datetime-local" defaultValue={action === "schedule" ? report.schedule : ""} required />
          </Field>
        )}
        {action === "finish" && <Picture required onChange={setPhoto} />}
        {action === "rate" && (
          <Field label={t("Rating Pelayanan")}>
            <select name="score" defaultValue="" required>
              <option value="">-</option>
              {[5, 4, 3, 2, 1].map((score) => <option key={score} value={score}>{score} / 5</option>)}
            </select>
          </Field>
        )}
        {noteLabels[action] && (
          <Field label={t(noteLabels[action])}>
            <textarea name="note" required={action !== "accept"} />
          </Field>
        )}
        {error && <p role="alert">{t(error)}</p>}
        <div className="actions">
          <button aria-busy={saving} disabled={saving || (action === "finish" && !photo) || (action === "assign" && !technicians.length)}>{t("Konfirmasi")}</button>
          <button type="button" className="quiet" disabled={saving} onClick={closeDialog}>
            {t("Batal")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function ReportActions({ report, actions }) {
  const { user } = useAuth();
  const { execute } = useAppData();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [action, setAction] = useState("");
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const permissions = allowed(report, user);
  const available = (actions || Object.keys(permissions)).filter((key) => permissions[key]);
  if (!available.length) return null;

  async function remove() {
    if (removing || !confirm(t("Hapus laporan ini?"))) return;
    setRemoving(true);
    setError("");
    try {
      await execute("removeReport", report.id, user.id);
      navigate(rolePath(user.role, user.role === "Admin" ? "reports" : "history"));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <div className="actions">
        {available.map((key) => {
          if (key === "edit") return <Link key={key} className="btn" to={"/app/edit/" + report.id}>{t("Edit laporan")}</Link>;
          if (key === "remove") return <button key={key} type="button" className="quiet" disabled={removing} aria-busy={removing} onClick={remove}>{t("Hapus")}</button>;
          return <button key={key} type="button" className="quiet" disabled={removing} onClick={() => setAction(key)}>{t(key === "rate" ? "Berikan Rating" : labelFor(key, report))}</button>;
        })}
      </div>
      {action && permissions[action] && <ReportActionForm action={action} report={report} onClose={() => setAction("")} />}
      {error && <p role="alert">{t(error)}</p>}
    </>
  );
}
