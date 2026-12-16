import type { RegistrationField } from "@/lib/domain/registration";
import { Field, Input, Select, inputClass } from "./ui";
import { InlineLinkedText } from "./LinkedText";
import { t } from "@/i18n/de";

/** Formularfeld für ein Zusatzfeld der Anmeldung; Name im Formular: extra.<id> */
export function ExtraFieldInput({
  field,
  defaultValue,
  enforceRequired = true,
}: {
  field: RegistrationField;
  defaultValue?: string | boolean;
  enforceRequired?: boolean;
}) {
  const name = `extra.${field.id}`;
  const id = `extra-${field.id}`;
  const required = enforceRequired && field.required;
  const label = field.required ? `${field.label} *` : field.label;

  if (field.type === "CHECKBOX") {
    return (
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name={name}
          defaultChecked={defaultValue === true}
          required={required}
          className="mt-0.5 size-4 accent-brand-600"
        />
        <span>
          <InlineLinkedText text={field.label} />
          {field.required && " *"}
        </span>
      </label>
    );
  }
  return (
    <Field label={label} htmlFor={id}>
      {field.type === "TEXT" && (
        <Input id={id} name={name} defaultValue={typeof defaultValue === "string" ? defaultValue : ""} required={required} maxLength={200} />
      )}
      {field.type === "TEXTAREA" && (
        <textarea
          id={id}
          name={name}
          rows={3}
          className={inputClass}
          defaultValue={typeof defaultValue === "string" ? defaultValue : ""}
          required={required}
          maxLength={2000}
        />
      )}
      {field.type === "SELECT" && (
        <Select id={id} name={name} defaultValue={typeof defaultValue === "string" ? defaultValue : ""} required={required}>
          <option value="">–</option>
          {field.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** Werte der Zusatzfelder aus FormData lesen */
export function readExtraFields(formData: FormData): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("extra.") && typeof v === "string") out[k.slice(6)] = v;
  }
  return out;
}

/** Anzeige eines gespeicherten Werts */
export function formatExtraValue(v: string | boolean | undefined): string {
  if (v === undefined || v === "") return t.common.none;
  if (typeof v === "boolean") return v ? t.common.yes : t.common.no;
  return v;
}
