import { useState } from "react";
import { useAppData } from "../../contexts/AppDataContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { getReportOptions } from "../../services/reportService";
import { Field, Picture } from "../ui/Controls";

export function ReportFields({ report, onPhotoChange }) {
  const { db } = useAppData();
  const { t } = useLanguage();
  const [selection, setSelection] = useState({
    category: report?.category || "",
    buildingId: report?.location.buildingId || "",
    floorId: report?.location.floorId || "",
    roomId: report?.location.roomId || "",
  });
  const options = getReportOptions(db, selection, report);
  const fields = [
    ["category", "Kategori", options.categories.map((name) => ({ id: name, name })), []],
    ["buildingId", "Gedung", options.buildings, []],
    ["floorId", "Lantai", options.floors, ["buildingId"]],
    ["roomId", "Ruangan/Area", options.rooms, ["buildingId", "floorId"]],
  ];

  function change(key, value) {
    setSelection((current) => ({
      ...current,
      ...Object.fromEntries(fields.filter((field) => field[3].includes(key)).map(([child]) => [child, ""])),
      [key]: value,
    }));
  }

  return (
    <>
      <Field label={t("Judul")}>
        <input name="title" required maxLength={140} defaultValue={report?.title} />
      </Field>
      <Field label={t("Nama barang/fasilitas")}>
        <input name="facilityName" required maxLength={140} defaultValue={report?.facilityName} />
      </Field>
      <div className="grid2">
        {fields.map(([key, label, choices, parents]) => (
          <Field key={key} label={t(label)}>
            <select name={key} required value={selection[key]}
              disabled={parents.some((parent) => !selection[parent])}
              onChange={(event) => change(key, event.target.value)}>
              <option value="">-</option>
              {choices.map(({ id, name }) => <option key={id} value={id}>{key === "category" ? t(name) : name}</option>)}
            </select>
          </Field>
        ))}
      </div>
      {((selection.buildingId && !options.floors.length) || (selection.floorId && !options.rooms.length)) && (
        <p role="status">{t("REPORT_LOCATION_INCOMPLETE")}</p>
      )}
      <Field label={t("Deskripsi")}>
        <textarea name="description" required defaultValue={report?.description} />
      </Field>
      <Picture onChange={onPhotoChange} required={!report?.before} />
      {report?.before && <img className="proof" src={report.before} alt={t("Sebelum")} />}
    </>
  );
}
