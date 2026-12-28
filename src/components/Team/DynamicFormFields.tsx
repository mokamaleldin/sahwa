"use client";

export interface DynamicField {
  id: string;
  label: string;
  description?: string;
  type: string;
  required: boolean;
  options?: string[];
  dynamicSource?: string;
  validation?: {
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
  };
}

export async function fileValue(file: File | null) {
  if (!file || !file.size) return null;
  if (file.size > 512000) throw new Error("حجم الملف الأقصى 500 كيلوبايت.");
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("تعذر قراءة الملف."));
    reader.readAsDataURL(file);
  });
  return { name: file.name, type: file.type, data };
}

export async function readDynamicFields(fields: DynamicField[], data: FormData) {
  const entries = await Promise.all(
    fields
      .filter((f) => f.type !== "section" && f.type !== "info_text")
      .map(async (f) => [
        f.id,
        f.type === "file"
          ? await fileValue(data.get(f.id) as File | null)
          : f.type === "multi_select"
            ? data.getAll(f.id).map(String)
            : String(data.get(f.id) || ""),
      ]),
  );
  return Object.fromEntries(entries);
}

export default function DynamicFormFields({
  fields,
  disabled = false,
}: {
  fields: DynamicField[];
  disabled?: boolean;
}) {
  return (
    <>
      {fields.map((f) => {
        if (f.type === "section") {
          return (
            <div key={f.id} className="pt-4 mt-2 border-t border-[var(--line)] first:border-t-0 first:pt-0 first:mt-0">
              <h3 className="font-heading text-lg text-[#752026] m-0">{f.label}</h3>
              {f.description && <p className="platform-muted mt-1 m-0">{f.description}</p>}
            </div>
          );
        }
        if (f.type === "info_text") {
          return (
            <div key={f.id} className="p-3.5 rounded-xl bg-[#d6ad6314] border border-[#d6ad6345] text-sm text-[#350E15] leading-relaxed">
              <strong className="block text-[#752026] mb-1">{f.label}</strong>
              {f.description && <p className="m-0 text-[#350E15]/85 whitespace-pre-line">{f.description}</p>}
            </div>
          );
        }
        if (f.type === "multi_select") {
          return (
            <fieldset className="team-field" key={f.id}>
              <legend className="text-[#350E15] font-medium text-[13px] mb-1.5">
                {f.label} {!f.required && <small className="text-[var(--text-muted)] font-normal">اختياري</small>}
              </legend>
              {f.description && <small className="platform-muted block mb-2">{f.description}</small>}
              <div className="flex flex-wrap gap-2">
                {(f.options || []).map((o) => (
                  <label key={o} className="platform-radio-pill">
                    <input type="checkbox" name={f.id} value={o} disabled={disabled} />
                    <span>{o}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        if (f.type === "select" && (f.options?.length || 0) <= 5) {
          return (
            <fieldset className="team-field" key={f.id}>
              <legend className="text-[#350E15] font-medium text-[13px] mb-1.5">
                {f.label} {!f.required && <small className="text-[var(--text-muted)] font-normal">اختياري</small>}
              </legend>
              {f.description && <small className="platform-muted block mb-2">{f.description}</small>}
              <div className="platform-radio-group">
                {(f.options || []).map((o) => (
                  <label key={o} className="platform-radio-pill">
                    <input type="radio" name={f.id} value={o} required={f.required} disabled={disabled} />
                    <span>{o}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        return (
          <label className="team-field" key={f.id}>
            <span>
              {f.label} {!f.required && <small>اختياري</small>}
            </span>
            {f.description && <small className="platform-muted">{f.description}</small>}
            {f.type === "long_text" ? (
              <textarea
                name={f.id}
                required={f.required}
                minLength={f.validation?.minLength}
                maxLength={f.validation?.maxLength || 3000}
                rows={4}
                disabled={disabled}
              />
            ) : f.type === "select" || f.type === "dropdown" ? (
              <select name={f.id} defaultValue="" required={f.required} disabled={disabled}>
                <option value="">اختر…</option>
                {f.options?.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <input
                name={f.id}
                type={
                  f.type === "phone"
                    ? "tel"
                    : f.type === "email"
                      ? "email"
                      : ["number", "date", "url", "file"].includes(f.type)
                        ? f.type
                        : "text"
                }
                dir={f.type === "phone" || f.type === "email" || f.type === "url" ? "ltr" : undefined}
                placeholder={f.type === "phone" ? "+90 5XX XXX XX XX" : f.type === "email" ? "name@example.com" : undefined}
                step={f.type === "number" ? "any" : undefined}
                min={f.type === "number" ? f.validation?.min : undefined}
                max={f.type === "number" ? f.validation?.max : undefined}
                minLength={f.type === "short_text" ? f.validation?.minLength : undefined}
                maxLength={f.type === "short_text" ? f.validation?.maxLength || 300 : undefined}
                accept={f.type === "file" ? "application/pdf,image/jpeg,image/png,image/webp" : undefined}
                required={f.required}
                disabled={disabled}
              />
            )}
          </label>
        );
      })}
    </>
  );
}

export function AttachmentLink({ value }: { value: unknown }) {
  if (!value || typeof value !== "object" || !("data" in value) || !("type" in value) || !("name" in value)) return null;
  const { data, type, name } = value as { data: string; type: string; name: string };
  return (
    <button
      type="button"
      className="team-text-button"
      onClick={() => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type }));
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      تنزيل {name}
    </button>
  );
}
