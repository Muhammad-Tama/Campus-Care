import { ErrorPage } from "../../components/layout/ErrorPage";
import { useLanguage } from "../../contexts/LanguageContext";

export default function Forbidden() {
  const { t } = useLanguage();
  return <ErrorPage code={403}><h1>{t("Akses dibatasi")}</h1></ErrorPage>;
}
