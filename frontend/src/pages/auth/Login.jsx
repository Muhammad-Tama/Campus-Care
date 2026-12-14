import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import PasswordField from "../../components/ui/PasswordField";
import { Field } from "../../components/ui/Controls";
import { rolePath } from "../../routes/menus";

export default function Login() {
  const { user } = useAuth();
  const { db, execute } = useAppData();
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState(() => db.user?.mustChangePassword ? db.user.id : "");
  const [saving, setSaving] = useState(false);
  if (user) return <Navigate to={rolePath(user.role)} replace />;

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (!values.email.trim() || !values.password) throw Error("REQUIRED");
      const account = await execute("login", values);
      setError("");
      if (account.mustChangePassword) {
        setPendingId(account.id);
        return;
      }
      navigate(rolePath(account.role), { replace: true });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function replaceInitialPassword(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await execute("changeInitialPassword", pendingId, values);
      navigate(rolePath("Petugas"), { replace: true });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  if (pendingId) return (
    <>
      <h1>{t("Ganti sandi awal")}</h1>
      <form onSubmit={replaceInitialPassword}>
        <PasswordField label={t("Sandi awal")} name="currentPassword" minLength={1} autoComplete="current-password" />
        <PasswordField label={t("Sandi baru")} name="password" minLength={8} autoComplete="new-password" />
        <PasswordField label={t("Konfirmasi sandi")} name="confirm" minLength={8} autoComplete="new-password" />
        <button disabled={saving} aria-busy={saving}>{t("Simpan dan masuk")}</button>
      </form>
      {error && <p role="alert">{t(error)}</p>}
      <button type="button" className="quiet" disabled={saving} onClick={() => { setPendingId(""); setError(""); }}>{t("Batal")}</button>
    </>
  );

  return (
    <>
      <h1>{lang === "en" ? "Welcome Back" : "Selamat datang kembali"}</h1>
      <p className="auth-intro">{lang === "en" ? "Sign in to access campus facility services." : "Masuk untuk mengakses layanan fasilitas kampus."}</p>
      <form onSubmit={submit}>
        <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field>
        <PasswordField label={t("Kata sandi")} name="password" minLength={1} autoComplete="current-password" />
        <button disabled={saving} aria-busy={saving}>{t("Masuk")}</button>
      </form>
      {error && <p role="alert">{t(error)}</p>}
    </>
  );
}
