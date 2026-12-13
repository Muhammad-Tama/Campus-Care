import { Link } from "react-router";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { Brand } from "./Branding";

export function ErrorPage({ code, children }) {
  const { user } = useAuth(),
    { t } = useLanguage();
  return (
    <>
      <header className="error-header">
        <Brand />
      </header>
      <main className="content error-page">
        <small>{code}</small>
        {children}
        <Link to={user ? "/app" : "/"}>← {t("Kembali")}</Link>
      </main>
    </>
  );
}
