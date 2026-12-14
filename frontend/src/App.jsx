import { useEffect } from "react";
import { AppDataProvider } from "./contexts/AppDataContext";
import { AuthProvider } from "./contexts/AuthContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import AppRoutes from "./routes/AppRoutes";

const touchControls = ":is(button:not(.workspace-scrim), .btn, .side nav a, .workspace-profile, summary):not(:disabled, [aria-disabled='true'])";

export default function App() {
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    function animateTouch(event) {
      if (event.pointerType !== "touch" || !event.isPrimary || !motion.matches) return;
      const control = event.target.closest(touchControls);
      // A quick tap can end before the browser paints its native :active state.
      control?.animate([{ scale: "1" }, { scale: "0.97", offset: 0.35 }, { scale: "1" }],
        { duration: 120, easing: "ease-out" });
    }
    document.addEventListener("pointerdown", animateTouch, { passive: true });
    return () => document.removeEventListener("pointerdown", animateTouch);
  }, []);

  return (
    <LanguageProvider>
      <AppDataProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </AppDataProvider>
    </LanguageProvider>
  );
}
