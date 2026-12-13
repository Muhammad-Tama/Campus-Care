import { ErrorPage } from "../../components/layout/ErrorPage";
import { useLanguage } from "../../contexts/LanguageContext";

export default function NotFound() {
  const { t } = useLanguage();
  return <ErrorPage code={404}><h1>{t("Halaman tidak ditemukan")}</h1></ErrorPage>;
}
