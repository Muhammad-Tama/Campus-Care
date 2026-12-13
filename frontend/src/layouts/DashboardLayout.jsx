import { useMockApi } from "../services/campusService";
import { useMotionPresence } from "../components/ui/useMotionPresence";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, NavLink } from "react-router";
import {
  Bell, ClipboardList, ClipboardPlus, History,
  LayoutDashboard, LogOut, MapPin, Menu, Star, Tags, UserCheck, Users, X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";
import { useAppData } from "../contexts/AppDataContext";
import { Avatar } from "../components/ui/Controls";
import { Brand, Lang } from "../components/layout/Branding";
import { menus, rolePath } from "../routes/menus";
import Notifications from "../pages/shared/Notifications";
import { dueReminders, notificationsFor } from "../services/notificationService";

const icons = {
  "": LayoutDashboard, reports: ClipboardList, assignments: UserCheck,
  history: History, reviews: Star, categories: Tags,
  locations: MapPin, users: Users, new: ClipboardPlus,
};

const sharedTitles = {
  report: "Detail laporan",
  edit: "Edit laporan",
  notifications: "Notifikasi",
  profile: "Profil Saya",
};

export default function DashboardLayout() {
  const { user } = useAuth();
  const { db, execute } = useAppData();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [bell, setBell] = useState(false);
  const inbox = useMotionPresence(bell);
  const { pathname } = useLocation();
  const menuTrigger = useRef(null);
  const drawerClose = useRef(null);

  function closeDrawer() {
    setOpen(false);
    menuTrigger.current?.focus();
  }

  useEffect(() => {
    if (open && window.matchMedia("(max-width: 900px)").matches) drawerClose.current?.focus();
  }, [open]);

  useEffect(() => {
    setOpen(false);
    setBell(false);
  }, [pathname]);

  useEffect(() => {
    if (!open && !bell) return;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        if (open) {
          setOpen(false);
          menuTrigger.current?.focus();
        }
        setBell(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open, bell]);

  useEffect(() => {
    if (!useMockApi || !user) return undefined;
    async function checkReminders() {
      if (!dueReminders(db, user).length) return;
      try {
        await execute("saveDueReminders", user);
      } catch (failure) {
        console.warn("CampusCare reminders:", failure.message);
      }
    }
    checkReminders();
    const timer = window.setInterval(checkReminders, 60000);
    window.addEventListener("focus", checkReminders);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", checkReminders);
    };
  }, [db, user, execute]);

  if (!user) return <Navigate to="/login" replace />;

  const roleMenus = menus[user.role];
  const page = pathname.split("/")[2];
  const menu = Object.keys(roleMenus).find((item) => rolePath(user.role, item) === pathname.replace(/\/$/, ""));
  const title = t(roleMenus[menu] || sharedTitles[page] || "Dashboard");
  const unread = notificationsFor(db, user).filter((item) => !item.read).length;

  return (
    <div className="shell">
      <a href="#workspace-main" className="skip-link">{t("Lewati ke konten")}</a>
      {open && (
        <button className="workspace-scrim" type="button" aria-hidden="true" tabIndex={-1} onClick={closeDrawer} />
      )}
      <aside id="workspace-sidebar" className={open ? "side open" : "side"}>
        <div className="side-brand">
          <Brand />
          <button className="mobile" ref={drawerClose} type="button" aria-label={t("Tutup menu")} onClick={closeDrawer}>
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        <small>{t(user.role)}</small>
        <nav aria-label={t("Navigasi utama")}>
          {Object.entries(roleMenus).map(([path, label]) => {
            const Icon = icons[path];
            return (
              <NavLink end key={path} to={rolePath(user.role, path)} onClick={() => setOpen(false)}>
                <Icon size={18} aria-hidden="true" />
                <span>{t(label)}</span>
              </NavLink>
            );
          })}
        </nav>
        <button className="logout" type="button" onClick={() => execute("logout").catch((failure) => setSessionError(failure.message))}>
          <LogOut size={17} aria-hidden="true" />
          {t("Keluar")}
        </button>
      </aside>

      <div className="workspace">
        <header className="workspace-header">
          <div className="workspace-heading">
            <button
              className="mobile"
              ref={menuTrigger}
              type="button"
              aria-label={t("Buka menu")}
              aria-expanded={open}
              aria-controls="workspace-sidebar"
              onClick={() => setOpen(!open)}
            >
              <Menu size={21} aria-hidden="true" />
            </button>
            <span className="workspace-title">{title}</span>
          </div>
          <div className="workspace-tools">
            <Lang />
            <button
              className="quiet workspace-bell"
              type="button"
              aria-label={unread ? t("Notifikasi") + " (" + unread + ")" : t("Notifikasi")}
              aria-expanded={bell}
              aria-controls={bell ? "workspace-notifications" : undefined}
              onClick={() => setBell(!bell)}
            >
              <Bell size={19} aria-hidden="true" />
              {unread > 0 && <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
            </button>
            <Link className="workspace-profile" to="/app/profile" aria-label={t("Profil") + " · " + user.name}>
              <Avatar user={user} className="workspace-avatar" />
              <span className="workspace-profile-name">
                <strong>{user.name}</strong>
                <small>{t(user.role)}</small>
              </span>
            </Link>
            {inbox.content && (
              <div ref={inbox.ref} data-exiting={inbox.exiting || undefined} inert={inbox.exiting} id="workspace-notifications" className="dropdown">
                <Notifications compact onNavigate={() => setBell(false)} />
              </div>
            )}
          </div>
        </header>
        {sessionError && <p role="alert">{t(sessionError)}</p>}
        <main key={pathname} className="content motion-page" id="workspace-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
