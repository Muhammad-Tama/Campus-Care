import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import { Avatar, Field, ReporterFields } from "../../components/ui/Controls";
import { photo } from "../../utils/photo";

export default function Profile() {
  const { user } = useAuth();
  const { execute } = useAppData();
  const { t } = useLanguage();
  const [email, setEmail] = useState(user.email);
  const [avatarDraft, setAvatarDraft] = useState(undefined);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [feedback, setFeedback] = useState({});
  const [passwordFeedback, setPasswordFeedback] = useState({});
  const avatar = avatarDraft ?? user.avatar;
  const emailChanged = email.trim().toLowerCase() !== user.email;
  const accountFacts = [["Peran", t(user.role)], ["Status akun", t(user.active ? "Aktif" : "Nonaktif")]];
  if (user.role === "Petugas") {
    accountFacts.push(["ID petugas", user.id]);
  }
  if (user.role === "Admin") accountFacts.push(["ID admin", user.id], ["Jabatan", user.jobTitle]);

  async function previewPhoto(event) {
    const input = event.currentTarget;
    const [file] = input.files;
    if (!file) return;
    setPhotoBusy(true);
    setFeedback({});
    try {
      setAvatarDraft(await photo(file, 256));
    } catch {
      setFeedback({ error: "Foto tidak valid" });
    } finally {
      input.value = "";
      setPhotoBusy(false);
    }
  }

  async function submitProfile(event) {
    event.preventDefault();
    if (photoBusy || saving || passwordBusy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setFeedback({});
    try {
      await execute("saveProfile", user.id, values, avatarDraft);
      setEmail(values.email.trim().toLowerCase());
      setAvatarDraft(undefined);
      setFeedback({ message: "Tersimpan" });
    } catch (error) {
      setFeedback({ error: error.message });
    } finally {
      setSaving(false);
    }
  }

  async function submitPassword(event) {
    event.preventDefault();
    if (passwordBusy || saving) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setPasswordBusy(true);
    setPasswordFeedback({});
    try {
      await execute("changePassword", user.id, values);
      form.reset();
      setPasswordFeedback({ message: "Sandi berhasil diubah" });
    } catch (error) {
      setPasswordFeedback({ error: error.message });
    } finally {
      setPasswordBusy(false);
    }
  }

  return (
    <>
      <h1>{t("Profil Saya")}</h1>
      <form className="card profile-form" onSubmit={submitProfile}>
        <div className="profile-photo">
          <Avatar user={{ ...user, avatar }} className="profile-avatar" />
          <div>
            <Field label={t(avatar ? "Ganti foto profil" : "Unggah foto profil")}>
              <input type="file" accept="image/jpeg,image/png" disabled={photoBusy || saving} onChange={previewPhoto} />
            </Field>
            <small>{t("Foto JPG/PNG, maksimal 5 MB")}</small>
            {avatar && (
              <button type="button" className="quiet" disabled={photoBusy || saving} onClick={() => {
                setAvatarDraft("");
                setFeedback({});
              }}>
                {t("Hapus foto profil")}
              </button>
            )}
          </div>
        </div>
        <dl className="profile-facts">
          {accountFacts.map(([label, value]) => (
            <div key={label}><dt>{t(label)}</dt><dd>{value || "—"}</dd></div>
          ))}
        </dl>
        <h2>{t("Biodata pribadi")}</h2>
        <div className="grid2">
          <Field label={t("Nama lengkap")}>
            <input name="name" autoComplete="name" maxLength={100} defaultValue={user.name} required />
          </Field>
          <Field label="Email">
            <input name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label={t("Nomor telepon")}>
            <input type="tel" name="phone" autoComplete="tel" maxLength={30} defaultValue={user.phone} />
          </Field>
          {user.role === "Pelapor" && <ReporterFields user={user} lockIdentity />}
          {user.role === "Petugas" && (
            <Field label={t("Keahlian")}>
              <input name="skills" maxLength={160} defaultValue={user.skills} />
            </Field>
          )}
          {emailChanged && (
            <Field label={t("Sandi saat ini untuk mengubah email")}>
              <input type="password" name="currentPassword" autoComplete="current-password" required />
            </Field>
          )}
        </div>
        <button disabled={photoBusy || saving || passwordBusy} aria-busy={saving}>{t("Simpan")}</button>
        {feedback.error && <small role="alert">{t(feedback.error)}</small>}
        {feedback.message && <small role="status">{t(feedback.message)}</small>}
      </form>

      <form className="card profile-form" onSubmit={submitPassword}>
        <h2>{t("Ubah sandi")}</h2>
        <div className="grid2">
          <Field label={t("Sandi saat ini")}>
            <input type="password" name="currentPassword" autoComplete="current-password" required />
          </Field>
          <Field label={t("Sandi baru")}>
            <input type="password" name="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label={t("Konfirmasi sandi")}>
            <input type="password" name="confirm" autoComplete="new-password" minLength={8} required />
          </Field>
        </div>
        <button disabled={passwordBusy || saving} aria-busy={passwordBusy}>{t("Ubah sandi")}</button>
        {passwordFeedback.error && <small role="alert">{t(passwordFeedback.error)}</small>}
        {passwordFeedback.message && <small role="status">{t(passwordFeedback.message)}</small>}
      </form>
    </>
  );
}
