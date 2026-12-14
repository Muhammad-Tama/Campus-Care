import { useState } from "react";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAppData } from "../../contexts/AppDataContext";
import { Field, Pager } from "../../components/ui/Controls";

export default function Categories() {
  const { db, execute } = useAppData();
  const { t } = useLanguage();
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(null);
  const busy = saving || removing !== null;
  const rows = db.categories.map((name) => ({ id: name, name })).filter((row) =>
    [row.name, t(row.name)].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );

  function open(row) {
    setEdit(row);
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]));
    setSaving(true);
    setError("");
    try {
      await execute("saveCategory", edit, values);
      setEdit(null);
      setError("");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(row) {
    if (busy || !confirm(t("Hapus data ini?"))) return;
    setRemoving(row.id);
    setError("");
    try {
      await execute("removeCategory", row);
      setError("");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setRemoving(null);
    }
  }

  return (
    <>
      <div className="row"><h1>{t("Data Kategori")}</h1><button disabled={busy} onClick={() => open({})}>{t("Tambah")}</button></div>
      <input aria-label={t("Cari")} placeholder={t("Cari")} value={query} onChange={(e) => setQuery(e.target.value)} />
      {edit && (
        <form className="card" key={edit.id || "new"} onSubmit={submit}>
          <h2>{t(edit.id ? "Edit" : "Tambah")}</h2>
          <Field label={t("Nama")}><input name="name" defaultValue={edit.name} required /></Field>
          <div className="actions">
            <button disabled={busy} aria-busy={saving}>{t("Simpan")}</button>
            <button type="button" className={edit.id ? "quiet" : undefined} disabled={saving} onClick={() => setEdit(null)}>{t("Batal")}</button>
          </div>
        </form>
      )}
      {error && <p role="alert">{t(error)}</p>}
      <section className="card">
        <Pager key={query} rows={rows} render={(items) => items.map((row) => (
          <div key={row.id} className="entry">
            <div><strong>{t(row.name)}</strong></div>
            <div className="actions">
              <button type="button" className="quiet" disabled={busy} onClick={() => open(row)}>{t("Edit")}</button>
              <button type="button" className="quiet" disabled={busy} aria-busy={removing === row.id} onClick={() => remove(row)}>{t("Hapus")}</button>
            </div>
          </div>
        ))} />
      </section>
    </>
  );
}
