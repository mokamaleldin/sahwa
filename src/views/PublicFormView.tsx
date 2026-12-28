"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Lock, Send } from "lucide-react";
import DynamicFormFields, { readDynamicFields, type DynamicField } from "../components/Team/DynamicFormFields";

export interface PublicFormData {
  id: string;
  slug: string;
  title: string;
  description: string;
  logoUrl: string;
  privacyNotice: string;
  successMessage: string;
  status: string;
  open: boolean;
  fields: DynamicField[];
}

export default function PublicFormView({ form }: { form: PublicFormData }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState("");
  const [hp, setHp] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.open || busy) return;
    setBusy(true);
    setError("");
    try {
      const formData = new FormData(event.currentTarget);
      const answers = await readDynamicFields(form.fields, formData);
      const response = await fetch(`/api/public/forms/${encodeURIComponent(form.slug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, _hp: hp }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; successMessage?: string };
      if (!response.ok) {
        throw new Error(payload.error || "تعذر إرسال النموذج. حاول مرة أخرى.");
      }
      setSubmittedMessage(payload.successMessage || form.successMessage || "تم استلام ردك بنجاح، شكرًا لمشاركتك.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر إرسال النموذج.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-shell py-10 sm:py-16" dir="rtl">
      <div className="page-container max-w-2xl">
        <div className="section-card p-6 sm:p-10 border border-[#752026]/15 bg-[#fffaf5]">
          <div className="flex flex-col items-center text-center mb-8">
            <img
              src={form.logoUrl || "/logo.png"}
              alt="صحوة"
              width={64}
              height={76}
              className="mb-4 object-contain rounded-xl"
            />
            <span className="section-divider mb-3" />
            <h1 className="text-2xl sm:text-3xl font-heading font-bold text-[#752026] m-0">
              {form.title}
            </h1>
            {form.description && (
              <p className="text-sm sm:text-base text-[#350E15]/85 mt-3 mb-0 leading-relaxed max-w-xl whitespace-pre-line">
                {form.description}
              </p>
            )}
          </div>

          {submittedMessage ? (
            <div className="text-center py-6 px-4 rounded-2xl bg-[#edf4ef] border border-[#6f987e]/40" role="status">
              <CheckCircle2 size={44} className="mx-auto text-[#355d43] mb-3" aria-hidden="true" />
              <h2 className="font-heading text-xl text-[#355d43] mb-2">تم الإرسال بنجاح</h2>
              <p className="text-sm sm:text-base text-[#350E15]/90 leading-relaxed mb-6">
                {submittedMessage}
              </p>
              <Link
                href="/"
                className="tap-target inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#752026] text-[#F2E9E2] text-sm font-medium hover:bg-[#350E15] transition-colors"
              >
                العودة إلى الرئيسية
              </Link>
            </div>
          ) : !form.open ? (
            <div className="text-center py-6 px-4 rounded-2xl bg-[#fff3f0] border border-[#c47070]/40" role="status">
              <p className="text-base font-medium text-[#8b2026] mb-4">
                عذرًا، هذا النموذج مغلق حاليًا ولا يستقبل ردودًا جديدة.
              </p>
              <Link
                href="/"
                className="tap-target inline-flex items-center justify-center px-6 py-2.5 rounded-xl border border-[#752026]/25 text-[#752026] text-sm font-medium hover:bg-[#752026]/5 transition-colors"
              >
                العودة إلى الرئيسية
              </Link>
            </div>
          ) : (
            <form className="platform-form space-y-4" onSubmit={handleSubmit} aria-busy={busy}>
              {form.privacyNotice && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#752026]/[0.04] border border-[#752026]/15 text-xs sm:text-sm text-[#350E15]/85 leading-relaxed">
                  <Lock size={16} className="shrink-0 mt-0.5 text-[#752026]" aria-hidden="true" />
                  <p className="m-0">{form.privacyNotice}</p>
                </div>
              )}

              {/* Honeypot field for spam protection */}
              <div className="hidden" aria-hidden="true">
                <label>
                  اترك هذا الحقل فارغًا
                  <input type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
                </label>
              </div>

              <DynamicFormFields fields={form.fields} disabled={busy} />

              {error && (
                <p className="team-error" role="alert">
                  {error}
                </p>
              )}

              <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                <button type="submit" className="team-button w-full sm:w-auto min-w-[180px]" disabled={busy}>
                  {busy ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
                  {busy ? "جارٍ الإرسال…" : "إرسال الطلب"}
                </button>
                <span className="text-xs text-[var(--text-muted)]">
                  الحقول المعلّمة بدون «اختياري» مطلوبة.
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
