import { Link, Outlet, useMatch } from "react-router";
import { ArrowLeft } from "lucide-react";
import { Lang } from "../components/layout/Branding";
import { useLanguage } from "../contexts/LanguageContext";
import logo from "../assets/images/uin.jpg";
import campus from "../assets/images/landing-hero.jpeg";

export default function AuthLayout() {
  const { t, lang } = useLanguage();
  const registering = Boolean(useMatch("/register"));
  return (
    <main className="auth-screen">
      <aside className="auth-brand-panel">
        <Link className="auth-identity" to="/">
          <img src={logo} alt="UIN Syarif Hidayatullah Jakarta" />
          <span>CampusCare</span>
        </Link>
        <div className="auth-story">
          <img className="auth-campus" src={campus} alt="" />
          <p className="auth-tagline" lang="en">Better Facilities.<br />Better Campus.</p>
          <p>{lang === "en" ? "Report campus facility issues and track repairs through to completion." : "Laporkan kendala fasilitas kampus dan pantau perbaikannya hingga selesai."}</p>
        </div>
        <Link className="auth-back" to="/"><ArrowLeft size={16} aria-hidden="true" />{t("Kembali ke beranda")}</Link>
      </aside>
      <section className="auth-form-panel">
        <div className="auth-toolbar">
          <Lang />
          <Link to={registering ? "/login" : "/register"}>{t(registering ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar")}</Link>
        </div>
        <div key={registering ? "register" : "login"} className={registering ? "auth-form-content auth-register" : "auth-form-content"}><Outlet /></div>
      </section>
    </main>
  );
}
