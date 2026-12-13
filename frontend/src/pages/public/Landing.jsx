import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { ArrowRight, Building2, Laptop, MapPin } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { rolePath } from "../../routes/menus";
import { Brand, Lang } from "../../components/layout/Branding";

const photos = import.meta.glob("/src/assets/images/landing-*.{jpg,jpeg,png,webp}", {
  eager: true,
  import: "default",
  query: "?url",
});

const services = [
  [Building2, "Ruang Kelas dan Laboratorium", "Laporkan kerusakan ruang belajar, AC, atau proyektor."],
  [Laptop, "Komputer dan Jaringan", "Laporkan kendala komputer kampus atau koneksi internet."],
  [MapPin, "Fasilitas Umum", "Laporkan kendala lift, toilet, dan fasilitas bersama di kampus."],
];

const steps = [
  "Kirim laporan dan foto kerusakan.",
  "Admin memverifikasi dan memilih petugas.",
  "Petugas menjadwalkan dan memperbaiki fasilitas.",
  "Pelapor menilai hasil perbaikan.",
];

function CampusPhoto({ slot, alt }) {
  const source = Object.entries(photos).find(([path]) =>
    path.split("/").at(-1).startsWith("landing-" + slot + ".")
  )?.[1];

  return source ? <img className={"landing-photo landing-photo--" + slot}
    src={source} alt={alt} loading={slot === "about" ? "lazy" : "eager"} /> : null;
}

export default function Landing() {
  const main = useRef(null);
  useEffect(() => {
    if (!window.IntersectionObserver || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("motion-reveal");
        observer.unobserve(entry.target);
      }
    });
    for (const section of main.current.children) observer.observe(section);
    return () => observer.disconnect();
  }, []);
  const { user } = useAuth();
  const { t } = useLanguage();
  const workspace = user && user.role !== "Pelapor";
  const reportPath = user ? rolePath(user.role, workspace ? "" : "new") : "/login";
  const reportLabel = t(workspace ? "Dashboard" : "Buat Pengaduan");

  return (
    <div className="landing">
      <a href="#landing-main" className="skip-link">{t("Lewati ke konten")}</a>
      <header className="landing-header">
        <div className="landing-wrap landing-nav">
          <Brand />
          <div className="actions landing-nav-actions">
            <Lang />
            <Link className="btn quiet" to="/login">{t("Masuk")}</Link>
            <Link className="btn" to="/register">{t("Daftar")}</Link>
          </div>
        </div>
      </header>

      <main ref={main} id="landing-main" tabIndex={-1}>
        <section className="landing-wrap landing-hero">
          <div>
            <p className="landing-institution">UIN Syarif Hidayatullah Jakarta</p>
            <h1>{t("Pengaduan fasilitas kampus")}</h1>
            <p className="landing-lead">{t("Laporkan kerusakan, pantau jadwal pengerjaan, dan lihat hasil perbaikan.")}</p>
            <div className="actions">
              <Link className="btn" to={reportPath}>{reportLabel} <ArrowRight size={17} aria-hidden="true" /></Link>
              <a className="landing-text-link" href="#alur">{t("Lihat alur pelaporan")}</a>
            </div>
          </div>
          <CampusPhoto slot="hero" alt={t("Suasana kampus")} />
        </section>

        <section id="layanan" className="landing-services">
          <div className="landing-wrap">
            <h2>{t("Fasilitas yang bisa dilaporkan")}</h2>
            <div className="landing-service-grid">
              {services.map(([Icon, title, description]) => (
                <article key={title}>
                  <Icon size={22} aria-hidden="true" />
                  <h3>{t(title)}</h3>
                  <p>{t(description)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="tentang" className="landing-wrap landing-about">
          <CampusPhoto slot="about" alt={t("Fasilitas kampus")} />
          <div id="alur">
            <h2>{t("Alur pelaporan")}</h2>
            <ol className="landing-steps">
              {steps.map((step) => <li key={step}>{t(step)}</li>)}
            </ol>
          </div>
        </section>

        <section className="landing-cta">
          <div className="landing-wrap">
            <div>
              <h2>{t("Ada fasilitas yang perlu diperbaiki?")}</h2>
              <p>{t("Sertakan lokasi dan foto fasilitas.")}</p>
            </div>
            <Link className="btn" to={reportPath}>{reportLabel} <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-wrap">
          <Brand showLogo={false} />
          <p lang="en">© 2026 CampusCare. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
