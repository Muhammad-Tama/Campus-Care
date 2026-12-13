import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext";
import { Field } from "./Controls";

export default function PasswordField({ label, name, minLength, autoComplete }) {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);
  const toggleLabel = t(visible ? "Sembunyikan sandi" : "Tampilkan sandi");
  return (
    <div className="auth-password">
      <Field label={label}>
        <input
          id={`auth-${name}`}
          name={name}
          type={visible ? "text" : "password"}
          minLength={minLength}
          autoComplete={autoComplete}
          required
        />
      </Field>
      <button
        type="button"
        aria-label={`${toggleLabel} (${label})`}
        aria-controls={`auth-${name}`}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
