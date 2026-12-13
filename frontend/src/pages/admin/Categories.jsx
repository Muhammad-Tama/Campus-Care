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
  const rows = db.categories.map((name) => ({ id: name, name })).filter((row) =>
    [row.name, t(row.name)].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );

  function open(row) {
    setEdit(row);
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]));
    try {
      await execute("saveCategory", edit, values);
      setEdit(null);
      setError("");
    } catch (failure) {
      setError(failure.message);
    }
  }

  async function remove(row) {
    if (!confirm(t("Hapus data ini?"))) return;
    try {
      await execute("removeCategory", row);
      setError("");
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <>
      <div className="row"><h1>{t("Data Kategori")}</h1><button onClick={() => open({})}>{t("Tambah")}</button></div>
      <input aria-label={t("Cari")} placeholder={t("Cari")} value={query} onChange={(e) => setQuery(e.target.value)} />
      {edit && (
        <form className="card" key={edit.id || "new"} onSubmit={submit}>
          <h2>{t(edit.id ? "Edit" : "Tambah")}</h2>
          <Field label={t("Nama")}><input name="name" defaultValue={edit.name} required /></Field>
          <div className="actions">
            <button>{t("Simpan")}</button>
            <button type="button" className={edit.id ? "quiet" : undefined} onClick={() => setEdit(null)}>{t("Batal")}</button>
          </div>
        </form>
      )}
      {error && <p role="alert">{t(error)}</p>}
      <section className="card">
        <Pager key={query} rows={rows} render={(items) => items.map((row) => (
          <div key={row.id} className="entry">
            <div><strong>{t(row.name)}</strong></div>
            <div className="actions"><button type="button" className="quiet" onClick={() => open(row)}>{t("Edit")}</button><button type="button" className="quiet" onClick={() => remove(row)}>{t("Hapus")}</button></div>
          </div>
        ))} />
      </section>
    </>
  );
}
