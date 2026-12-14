import { useMotionPresence } from "../../components/ui/useMotionPresence";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  CalendarClock, CheckCircle2, ClipboardCheck, ClipboardList, Clock3, FilePenLine,
  Info, MessageSquare, Send, Star, Trash2, TriangleAlert, UserCheck, X, XCircle,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import { campusDay, campusTimeZone, notificationsFor } from "../../services/notificationService";
import { notificationDestination } from "../../services/notificationDestination";

const icons = {
  reportReceived: ClipboardList, reportSent: Send, reportEdited: FilePenLine, reportConfirmed: ClipboardCheck,
  confirmedAndAssigned: UserCheck, staffAssigned: UserCheck, staffChanged: UserCheck, newAssignment: ClipboardList,
  assignmentUpdated: FilePenLine, assignmentTransferred: Info, assignmentCancelled: XCircle,
  assignmentAccepted: CheckCircle2, assignmentDeclined: TriangleAlert, workScheduled: CalendarClock,
  scheduleUpdated: CalendarClock, rejectionRequested: TriangleAlert, workContinues: ClipboardCheck,
  reportRejected: XCircle, workFinished: CheckCircle2, newComment: MessageSquare, reviewReceived: Star,
  assignmentReminder: Clock3, scheduleReminder: CalendarClock, ratingReminder: Star,
};

function notificationGroups(items) {
  const now = Date.now();
  const today = campusDay(now);
  const yesterday = campusDay(now - 86400000);
  const groups = [["Hari Ini", []], ["Kemarin", []], ["Sebelumnya", []]];
  for (const item of items) {
    const day = campusDay(item.time);
    groups[day === today ? 0 : day === yesterday ? 1 : 2][1].push(item);
  }
  return groups.filter(([, rows]) => rows.length);
}

function NotificationItem({ item, destination, compact, selected, toggle, act, onOpen, pending }) {
  const { t, lang } = useLanguage();
  const Icon = icons[item.type] || Info;
  const title = t("notification." + item.type + ".title");
  const details = { ...item.details, schedule: item.details.schedule?.replace("T", " ") };
  const message = t("notification." + item.type + ".message").replace(/\{(\w+)\}/g, (_, key) => details[key] ?? "—");
  const time = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "id-ID", {
    dateStyle: "medium", timeStyle: "short", timeZone: campusTimeZone,
  }).format(new Date(item.time));
  const actionable = destination?.requiresAction;
  const readAction = "read-" + item.id;
  const removeAction = "remove-" + item.id;
  const content = (
    <>
      <span className="notification-title">{!item.read && <span className="notification-dot" />}<strong>{title}</strong></span>
      <span className="notification-message">{message}</span>
      {item.details.note && <span className="notification-note">{item.details.note}</span>}
      <span className="notification-meta">
        <time dateTime={item.time}>{time}</time>
        {!item.read && <span>{t("Belum Dibaca")}</span>}
        <span className={actionable ? "notification-attention" : undefined}>
          {t(actionable ? "Perlu tindakan" : "Informasi")}
        </span>
      </span>
      {destination && <span className="notification-link">{t(destination.label)}</span>}
    </>
  );
  return (
    <li className={"notification-entry" + (item.read ? "" : " notification-unread")}>
      {!compact && <input type="checkbox" checked={selected} onChange={toggle} aria-label={t("Pilih notifikasi") + " " + title + " " + item.reportId} />}
      <span className="notification-icon" aria-hidden="true"><Icon size={18} /></span>
      {destination ? (
        <Link className="notification-content" to={destination.to} onClick={(event) => onOpen(event, item, destination.to)}>
          {content}
        </Link>
      ) : <div className="notification-content">{content}</div>}
      <div className="notification-item-actions">
        {!item.read && (
          <button type="button" className="quiet" aria-label={t("Tandai dibaca") + " " + title} title={t("Tandai dibaca")}
            disabled={Boolean(pending)} aria-busy={pending === readAction}
            onClick={() => act("markRead", [item.id], readAction)}><CheckCircle2 size={16} aria-hidden="true" /></button>
        )}
        <button type="button" className="quiet" aria-label={t("Hapus notifikasi") + " " + title} title={t("Hapus notifikasi")}
          disabled={Boolean(pending)} aria-busy={pending === removeAction}
          onClick={() => act("remove", [item.id], removeAction)}><Trash2 size={16} aria-hidden="true" /></button>
      </div>
    </li>
  );
}

function Inbox({ compact, user, onNavigate }) {
  const { db, execute } = useAppData();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [selection, setSelection] = useState([]);
  const [message, setToast] = useState(null);
  const [pending, setPending] = useState("");
  const { content: toast, ref: toastRef, exiting } = useMotionPresence(message);
  const rows = notificationsFor(db, user);
  const unread = rows.filter((item) => !item.read);
  const visible = compact ? rows.slice(0, 4) : onlyUnread ? unread : rows;
  const selected = visible.filter((item) => selection.includes(item.id)).map((item) => item.id);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [message]);

  async function act(operation, ids, control = operation, silent = false) {
    if (pending) return false;
    setPending(control);
    try {
      await execute("changeInbox", user, operation, ids);
      if (operation !== "markRead") setSelection([]);
      if (!silent) setToast({ message: operation === "markRead" ? "Notifikasi ditandai dibaca." : "Notifikasi dihapus." });
      return true;
    } catch (failure) {
      setToast({ message: "Tindakan notifikasi gagal.", error: t(failure.message) });
      return false;
    } finally {
      setPending("");
    }
  }

  async function onOpen(event, item, to) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    if (item.read) {
      onNavigate?.();
      return;
    }
    event.preventDefault();
    if (await act("markRead", [item.id], "open-" + item.id, true)) {
      navigate(to);
      onNavigate?.();
    }
  }

  const switchTab = (value) => {
    setOnlyUnread(value);
    setSelection([]);
  };
  const toggle = (id) => setSelection((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  return (
    <section className="card notification-center">
      <div className="row">
        {compact ? <h2>{t("Notifikasi")}</h2> : <h1>{t("Notifikasi")}</h1>}
        <button type="button" className="quiet" disabled={!unread.length || Boolean(pending)}
          aria-busy={pending === "markRead"} onClick={() => act("markRead")}>
          {t("Tandai semua dibaca")}
        </button>
      </div>
      {!compact && (
        <div className="notification-toolbar">
          <div className="section-tabs" role="group" aria-label={t("Tampilkan notifikasi")}>
            <button type="button" aria-pressed={!onlyUnread} className={onlyUnread ? "quiet" : undefined} onClick={() => switchTab(false)}>
              {t("Semua")}
            </button>
            <button type="button" aria-pressed={onlyUnread} className={onlyUnread ? undefined : "quiet"} onClick={() => switchTab(true)}>
              {t("Belum Dibaca")} ({unread.length})
            </button>
          </div>
          <div className="actions">
            {visible.length > 0 && (
              <label className="notification-select">
                <input type="checkbox" checked={selected.length === visible.length}
                  onChange={(event) => setSelection(event.target.checked ? visible.map(({ id }) => id) : [])} />
                {t("Pilih semua di tab ini")}
              </label>
            )}
            <button type="button" className="quiet" disabled={!selected.length || Boolean(pending)}
              aria-busy={pending === "removeSelected"} onClick={() => act("remove", selected, "removeSelected")}>
              {t("Hapus terpilih")}{selected.length ? " (" + selected.length + ")" : ""}
            </button>
            <button type="button" className="quiet" disabled={rows.length === unread.length || Boolean(pending)}
              aria-busy={pending === "removeRead"} onClick={() => act("removeRead")}>
              {t("Hapus yang sudah dibaca")}
            </button>
            <button type="button" className="quiet" disabled={!rows.length || Boolean(pending)} aria-busy={pending === "remove"}
              onClick={() => { if (window.confirm(t("Hapus seluruh notifikasi Anda?"))) act("remove"); }}>
              {t("Hapus semua")}
            </button>
          </div>
        </div>
      )}
      <div key={String(onlyUnread)} className="notification-results">
        {!visible.length && <p className="empty">{t(onlyUnread ? "Tidak ada notifikasi belum dibaca." : "Belum ada notifikasi.")}</p>}
        {notificationGroups(visible).map(([group, items]) => (
          <div className="notification-group" key={group}>
            {compact ? <h3>{t(group)}</h3> : <h2>{t(group)}</h2>}
            <ul>
              {items.map((item) => <NotificationItem key={item.id} item={item} compact={compact}
                destination={notificationDestination(db, user, item)} selected={selected.includes(item.id)}
                toggle={() => toggle(item.id)} act={act} onOpen={onOpen} pending={pending} />)}
            </ul>
          </div>
        ))}
      </div>
      {compact && <Link to="/app/notifications" onClick={onNavigate}>{t("Lihat semua")}</Link>}
      {toast && (
        <div ref={toastRef} data-exiting={exiting || undefined} inert={exiting} className="notification-toast" role={toast.error ? "alert" : "status"}>
          <div><strong>{t(toast.message)}</strong>{toast.error && <small>{toast.error}</small>}</div>
          <button type="button" className="quiet" aria-label={t("Tutup pesan")} onClick={() => setToast(null)}><X size={16} aria-hidden="true" /></button>
        </div>
      )}
    </section>
  );
}

export default function Notifications({ compact = false, onNavigate }) {
  const { user } = useAuth();
  return user ? <Inbox key={user.id + ":" + user.role} user={user} compact={compact} onNavigate={onNavigate} /> : null;
}
