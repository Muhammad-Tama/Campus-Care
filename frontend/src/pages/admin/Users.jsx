import { useState } from "react";
import { Link, Navigate } from "react-router";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import { useAuth } from "../../contexts/AuthContext";
import { Avatar, Field, Pager, ReporterFields } from "../../components/ui/Controls";
import PasswordField from "../../components/ui/PasswordField";
import { reporterTypes } from "../../services/authService";
import { openAssignments, usersForAdmin } from "../../services/userService";

const tabs = { Pelapor: "Data Pelapor", Petugas: "Data Petugas" };

function UserEditor({ technician, record, save, close }) {
  const { t } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const creating = !record;
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await save(Object.fromEntries(new FormData(event.currentTarget)));
      close();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2>{t(creating ? "Tambah Petugas" : "Edit data pengguna")}</h2>
      <div className="grid2">
        <Field label={t("Nama lengkap")}>
          <input name="name" maxLength={100} defaultValue={record?.name} required />
        </Field>
        <Field label="Email">
          <input name={creating ? "email" : undefined} type="email" defaultValue={record?.email} readOnly={!creating} required />
        </Field>
        <Field label={t("Nomor telepon")}>
          <input name="phone" type="tel" maxLength={30} defaultValue={record?.phone} required={creating} />
        </Field>
        {technician ? (
          <>
            <Field label={t("ID petugas")}><input value={record?.id || t("Dibuat setelah disimpan")} readOnly /></Field>
            <Field label={t("Keahlian")}>
              <input name="skills" maxLength={160} defaultValue={record?.skills} required={creating} />
            </Field>
          </>
        ) : <ReporterFields user={record} />}
        <Field label={t("Status akun")}>
          <select name="active" defaultValue={record?.active === false ? "no" : "yes"}>
            <option value="yes">{t("Aktif")}</option>
            <option value="no">{t("Nonaktif")}</option>
          </select>
        </Field>
        {creating && (
          <>
            <PasswordField label={t("Sandi awal")} name="password" minLength={8} autoComplete="new-password" />
            <PasswordField label={t("Konfirmasi sandi")} name="confirm" minLength={8} autoComplete="new-password" />
          </>
        )}
      </div>
      {error && <p role="alert">{t(error)}</p>}
      <div className="actions">
        <button disabled={saving} aria-busy={saving}>{t("Simpan")}</button>
        <button type="button" className="quiet" disabled={saving} onClick={close}>{t("Batal")}</button>
      </div>
    </form>
  );
}

function UserDetails({ record, technician, assignments, edit, close }) {
  const { t } = useLanguage();
  const facts = [
    ["Email", record.email],
    ["Nomor telepon", record.phone],
    ["Status akun", t(record.active ? "Aktif" : "Nonaktif")],
    ...(technician ? [
      ["ID petugas", record.id], ["Keahlian", record.skills],
    ] : [
      ["Jenis pengguna", t(record.reporterType || "")],
      [record.reporterType === "Mahasiswa" ? "NIM" : record.reporterType ? "NIP" : "NIM/NIP", record.academicId],
      ["Fakultas", record.faculty], ["Program studi/jurusan", record.program],
    ]),
  ];
  return (
    <section className="card">
      <div className="row">
        <h2 className="user-identity"><Avatar user={record} />{record.name}</h2>
        <div className="actions">
          <button type="button" className="quiet" onClick={edit}>{t("Edit")}</button>
          <button type="button" className="quiet" onClick={close}>{t("Tutup")}</button>
        </div>
      </div>
      <dl className="profile-facts">
        {facts.map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value || "-"}</dd></div>)}
      </dl>
      {assignments.length > 0 && (
        <>
          <h3>{t("Penugasan belum selesai")}</h3>
          <ul>{assignments.map((report) => <li key={report.id}><Link to={"/app/report/" + report.id}>{report.id} · {report.title}</Link></li>)}</ul>
        </>
      )}
    </section>
  );
}

function Directory({ role, actorId }) {
  const { db, execute } = useAppData();
  const { t } = useLanguage();
  const [panel, setPanel] = useState(null);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [active, setActive] = useState("");
  const technician = role === "Petugas";
  const users = usersForAdmin(db, actorId, role);
  const rows = users.filter((row) =>
    (technician || !type || row.reporterType === type) &&
    (!active || row.active === (active === "yes")) &&
    [row.name, row.email, technician && row.id, technician && row.skills].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  const record = users.find((row) => row.id === panel?.id);
  const close = () => setPanel(null);
  const edit = (id) => setPanel({ mode: "edit", id });
  const headings = ["Nama lengkap", "Email", technician ? "ID petugas" : "Jenis pengguna", "Status akun", "Tindakan"];

  async function save(values) {
    if (record) await execute("updateManagedUser", actorId, record.id, role, values);
    else await execute("createTechnician", actorId, values);
  }

  return (
    <>
      <div className="row">
        <div className="filters">
          <input aria-label={t("Cari")} placeholder={t("Cari")} value={query} onChange={(e) => setQuery(e.target.value)} />
          {!technician && (
            <select aria-label={t("Jenis pengguna")} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t("Jenis pengguna")}</option>
              {reporterTypes.map((value) => <option key={value} value={value}>{t(value)}</option>)}
            </select>
          )}
          <select aria-label={t("Status akun")} value={active} onChange={(e) => setActive(e.target.value)}>
            <option value="">{t("Status akun")}</option>
            <option value="yes">{t("Aktif")}</option><option value="no">{t("Nonaktif")}</option>
          </select>
        </div>
        {technician && <button type="button" onClick={() => setPanel({ mode: "create" })}>{t("Tambah Petugas")}</button>}
      </div>
      {panel?.mode === "detail" && record && (
        <UserDetails record={record} technician={technician} assignments={technician ? openAssignments(db, record.id) : []}
          edit={() => edit(record.id)} close={close} />
      )}
      {(panel?.mode === "create" || (panel?.mode === "edit" && record)) && (
        <UserEditor key={record?.id || "create"} technician={technician} record={record} save={save} close={close} />
      )}
      <section className="card">
        <Pager key={JSON.stringify([query, type, active])} rows={rows} render={(items) => (
          <div className="tablewrap" role="region" tabIndex={0} aria-label={t(tabs[role])}>
            <table className="users-table">
              <thead><tr>{headings.map((heading) => <th scope="col" key={heading}>{t(heading)}</th>)}</tr></thead>
              <tbody>{items.map((row) => (
                <tr key={row.id}>
                  <th scope="row"><div className="user-identity"><Avatar user={row} />{row.name}</div></th>
                  <td>{row.email}</td>
                  <td>{technician ? row.id : t(row.reporterType || "") || "-"}</td>
                  <td><span className={"badge " + (row.active ? "s2" : "account-inactive")}>{t(row.active ? "Aktif" : "Nonaktif")}</span></td>
                  <td><div className="actions">
                    <button type="button" className="quiet" onClick={() => setPanel({ mode: "detail", id: row.id })}>{t("Lihat detail")}</button>
                    <button type="button" className="quiet" onClick={() => edit(row.id)}>{t("Edit")}</button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )} />
      </section>
    </>
  );
}

export default function Users() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [role, setRole] = useState("Pelapor");
  if (user?.role !== "Admin") return <Navigate to="/403" replace />;
  return (
    <>
      <h1>{t("Data Pengguna")}</h1>
      <div className="section-tabs" role="group" aria-label={t("Data Pengguna")}>
        {Object.entries(tabs).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={value === role} onClick={() => setRole(value)}>{t(label)}</button>
        ))}
      </div>
      <Directory key={role} role={role} actorId={user.id} />
    </>
  );
}
