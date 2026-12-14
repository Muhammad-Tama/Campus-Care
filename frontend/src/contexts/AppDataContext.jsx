import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { loadCampusService, useMockApi } from "../services/campusService";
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
      const service = await loadCampusService();
      setDb(await service.initialize());
    } catch (failure) {
      setDb(null);
      setError(failure.message);
    }
  }, []);

  useEffect(() => {
    refresh();
    if (!useMockApi) return;
    const sync = (event) => {
      if (event.key === null || event.key === "campuscare.v1") refresh();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [refresh]);

  const execute = useCallback((operation, ...args) => {
    const next = queue.current.then(async () => {
      const service = await loadCampusService();
      let result;
      try {
        result = await service.execute(operation, ...args);
      } catch (failure) {
        if (!useMockApi && failure.status === 401) await refresh();
        throw failure;
      }
      if (operation === "login" && result.mustChangePassword) return result;
      if (useMockApi) setDb(service.workspace());
      else await refresh();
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
