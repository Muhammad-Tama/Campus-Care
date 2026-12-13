import { Link } from "react-router";
import { useLanguage } from "../../contexts/LanguageContext";
import logo from "../../assets/images/uin.jpg";
export function Brand({ showLogo = true }) {
  return (
    <Link className="brand" to="/">
      {showLogo && <img src={logo} alt="UIN Syarif Hidayatullah Jakarta" />}
      <strong>Campus<span>Care</span></strong>
    </Link>
  );
}
const languages = [
  { code: "id", name: "Bahasa Indonesia" },
  { code: "en", name: "English" },
];

export function Lang() {
  const { lang, setLang, t } = useLanguage();
  return (
    <div className="language-switcher" role="group" aria-label={t("Bahasa")}>
      {languages.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-label={code.toUpperCase() + " - " + name}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
