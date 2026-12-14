import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as campusService from "../services/apiCampusService";
import { useLanguage } from "./LanguageContext";

const AppDataContext = createContext(null);
export const useAppData = () => useContext(AppDataContext);

export function AppDataProvider({ children }) {
  const { t } = useLanguage();
  const [db, setDb] = useState(null);
  const [error, setError] = useState("");
  const queue = useRef(Promise.resolve());

  const refresh = useCallback(async () => {
    setError("");
    try {
      setDb(await campusService.initialize());
    } catch (failure) {
      setDb(null);
      setError(failure.message);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const execute = useCallback((operation, ...args) => {
    const next = queue.current.then(async () => {
      let result;
      try {
        result = await campusService.execute(operation, ...args);
      } catch (failure) {
        if (failure.status === 401) await refresh();
        throw failure;
      }
      if (operation === "login" && result.mustChangePassword) return result;
      await refresh();
      return result;
    });
    queue.current = next.catch(() => {});
    return next;
  }, [refresh]);

  if (!db) return (
    <main className="content">
      {error ? (
        <>
          <p role="alert">{t(error)}</p>
          <button type="button" onClick={refresh}>{t("Coba lagi")}</button>
        </>
      ) : <p role="status">{t("Memuat data CampusCare...")}</p>}
    </main>
  );
  return <AppDataContext.Provider value={{ db, execute }}>{children}</AppDataContext.Provider>;
}
