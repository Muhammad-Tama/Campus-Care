import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import PasswordField from "../../components/ui/PasswordField";
import { Field, ReporterFields } from "../../components/ui/Controls";
import { rolePath } from "../../routes/menus";

export default function Register() {
  const { user } = useAuth();
  const { execute } = useAppData();
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  if (user) return <Navigate to={rolePath(user.role)} replace />;

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    try {
      if (!values.name.trim() || values.password !== values.confirm) {
        throw Error("Periksa nama dan konfirmasi sandi");
      }
      await execute("register", values);
      navigate("/pelapor/dashboard", { replace: true });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <h1>{lang === "en" ? "Create Your Account" : "Buat akun Anda"}</h1>
      <p className="auth-intro">{lang === "en" ? "Register a reporter account to submit campus facility reports." : "Daftarkan akun pelapor untuk mengajukan pengaduan fasilitas."}</p>
      <form onSubmit={submit}>
        <Field label={t("Nama lengkap")}><input name="name" autoComplete="name" maxLength={100} required /></Field>
        <Field label="Email"><input name="email" type="email" autoComplete="email" required /></Field>
        <Field label={t("Nomor telepon")}><input name="phone" type="tel" autoComplete="tel" maxLength={30} required /></Field>
        <div className="registration-details"><ReporterFields required /></div>
        <PasswordField label={t("Kata sandi")} name="password" minLength={8} autoComplete="new-password" />
        <PasswordField label={t("Konfirmasi sandi")} name="confirm" autoComplete="new-password" />
        <button disabled={saving} aria-busy={saving}>{t("Daftar")}</button>
      </form>
      {error && <p role="alert">{t(error)}</p>}
    </>
  );
}
