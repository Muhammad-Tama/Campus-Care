import { createContext, useContext, useEffect, useState } from "react";
import id from "../locales/id.json";
import en from "../locales/en.json";

const translations = { id, en };
const LanguageContext = createContext(null);
export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem("cc.lang") === "en" ? "en" : "id");
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("cc.lang", lang);
  }, [lang]);
  const t = (key) => translations[lang][key] ?? key;
  return <LanguageContext.Provider value={{ lang, setLang, t }}>{children}</LanguageContext.Provider>;
}
