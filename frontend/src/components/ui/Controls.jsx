import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../contexts/LanguageContext";
import { photo } from "../../utils/photo";
import { reporterTypes } from "../../services/authService";

export function Avatar({ user, className = "" }) {
  const initials = (user?.name || "").trim().split(/\s+/).slice(0, 2)
    .map((part) => part[0]).join("").toUpperCase();
  return (
    <span className={`person-avatar ${className}`} aria-hidden="true">
      {user?.avatar ? <img src={user.avatar} alt="" /> : initials || "?"}
    </span>
  );
}

export function ReporterFields({ user = {}, required = false, lockIdentity = false }) {
  const { t } = useLanguage();
  const [type, setType] = useState(user.reporterType || "");
  const locked = lockIdentity && !!user.academicId;
  const idLabel = type === "Mahasiswa" ? "NIM" : type ? "NIP" : "NIM/NIP";
  return (
    <>
      <Field label={t("Jenis pengguna")}>
        {locked ? <input value={t(type) || "—"} readOnly /> : (
          <select name="reporterType" value={type} required={required} onChange={(e) => setType(e.target.value)}>
            <option value="">—</option>
            {reporterTypes.map((value) => <option key={value} value={value}>{t(value)}</option>)}
          </select>
        )}
      </Field>
      <Field label={idLabel}>
        <input name={locked ? undefined : "academicId"} defaultValue={user.academicId}
          maxLength={40} readOnly={locked} required={!locked && !!type} disabled={!type && !locked} />
      </Field>
      <Field label={t("Fakultas")}>
        <input name="faculty" maxLength={100} defaultValue={user.faculty} required={required} />
      </Field>
      <Field label={t("Program studi/jurusan")}>
        <input name="program" maxLength={100} defaultValue={user.program} required={required && type === "Mahasiswa"} />
      </Field>
    </>
  );
}

export function Field({ label, children }) {
  return (
    <label>
      {label}
      {children}
    </label>
  );
}
export function Status({ value }) {
  const { t } = useLanguage();
  return (
    <span
      className={
        "badge s" +
        ["Menunggu", "Diproses", "Selesai", "Ditolak"].indexOf(value)
      }
    >
      {t(value)}
    </span>
  );
}
export function Pager({ rows, render }) {
  const { t } = useLanguage(),
    [size, S] = useState(10),
    [page, P] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    p = Math.min(page, pages);
  return (
    <>
      {rows.length ? (
        <div className="pager-results" key={`${p}:${size}`}>
          {render(rows.slice((p - 1) * size, p * size))}
        </div>
      ) : (
        <p className="empty">{t("Belum ada data")}</p>
      )}
      <div className="pager">
        <span>
          {rows.length ? (p - 1) * size + 1 : 0}–
          {Math.min(p * size, rows.length)} / {rows.length}
        </span>
        <select
          aria-label={t("Per halaman")}
          value={size}
          onChange={(e) => {
            S(+e.target.value);
            P(1);
          }}
        >
          {[10, 20, 50].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <button disabled={p === 1} onClick={() => P(p - 1)}>
          ‹
        </button>
        <span>
          {p} / {pages}
        </span>
        <button disabled={p === pages} onClick={() => P(p + 1)}>
          ›
        </button>
      </div>
    </>
  );
}
export function Picture({ onChange, required = false }) {
  const { t } = useLanguage(),
    [preview, P] = useState(""),
    [err, E] = useState("");
  return (
    <Field label={t("Foto JPG/PNG · maks. 5 MB")}>
      <input
        type="file"
        accept="image/jpeg,image/png"
        required={required}
        onChange={async (e) => {
          const el = e.target;
          try {
            const data = await photo(el.files[0]);
            P(data);
            onChange(data);
            E("");
          } catch {
            el.value = "";
            P("");
            onChange("");
            E(t("Foto tidak valid"));
          }
        }}
      />
      {err}
      {preview && <img className="proof" alt={t("Pratinjau")} src={preview} />}
    </Field>
  );
}
