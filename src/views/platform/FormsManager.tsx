"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Eye,
  Inbox,
  Link2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { FINANCE_FORM_SLUG, FINANCE_CORE_IDS } from "../../../shared/finance-form.js";
import { ROLE_CATEGORIES } from "../../../shared/platform-roles.js";
import { normalizeSearch } from "../../../shared/team-options.js";
import DynamicFormFields, { AttachmentLink } from "../../components/Team/DynamicFormFields";
import SearchableMultiSelect from "../../components/Team/SearchableMultiSelect";
import PageHeading from "../../components/shared/PageIdentity";
import { displayDate, teamRequest } from "../../lib/team";

type Json = Record<string, unknown>;
const SECTOR: Record<string, string> = { youth: "الشباب", women: "الطالبات" };
const STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  draft: { label: "مسودة", cls: "platform-chip-muted" },
  published: { label: "منشور", cls: "" },
  closed: { label: "مغلق", cls: "platform-chip-gold" },
  archived: { label: "مؤرشف", cls: "platform-chip-muted" },
};
const CATEGORY_TITLES = new Map(ROLE_CATEGORIES.map((c) => [c.id, c.title]));

interface FieldDef {
  id: string;
  label: string;
  type: string;
  required: boolean;
  options?: string[];
  description?: string;
  dynamicSource?: string;
  validation?: { minLength?: number; maxLength?: number; min?: number; max?: number };
}

interface FormDef {
  id: string;
  slug: string;
  title: string;
  description: string;
  formType: "public" | "internal";
  status: "draft" | "published" | "closed" | "archived";
  logoUrl: string;
  successMessage: string;
  privacyNotice: string;
  opensAt: string | null;
  closesAt: string | null;
  isTemplate: boolean;
  templateCategory: string;
  responseViewers: string[];
  fields: FieldDef[];
  audience: { sectors: string[]; scope?: string; roles?: string[]; people?: string[]; universities?: string[]; teams?: string[] };
  active: boolean;
  confidential: boolean;
  sortOrder: number;
  revision: number;
  routing: Json;
  responseCount?: number;
  createdAt?: string;
}

type Role = { id: string; title: string; scope: string; team: string; category: string; level: string };
type Person = { id: string; fullName: string; university: string };
type Target = { roleId?: string; personId?: string; university?: string | null; sector?: string | null };

interface SubmissionRow {
  id: string;
  formId: string;
  form: { title?: string; fields?: FieldDef[]; submitter?: { name?: string; university?: string } };
  answers: Record<string, unknown>;
  status: string;
  statusLabel: string;
  applicationStatus: string | null;
  applicationStatusLabel: string | null;
  isPublic: boolean;
  response: string;
  respondedBy: string;
  revision: number;
  createdAt: string;
  submitterName: string | null;
  submitterUniversity: string | null;
}

const BUILTIN_TEMPLATES: { id: string; title: string; desc: string; form: Partial<FormDef> }[] = [
  {
    id: "blank",
    title: "نموذج فارغ",
    desc: "ابدأ من الصفر ببناء الحقول والأقسام.",
    form: {
      title: "",
      description: "",
      formType: "internal",
      fields: [{ id: "title", label: "العنوان", type: "short_text", required: true }],
    },
  },
  {
    id: "volunteer",
    title: "قالب التطوع",
    desc: "نموذج عام لاستقبال طلبات المتطوعين الجدد.",
    form: {
      title: "طلب تطوع جديد",
      description: "سجّل بياناتك للانضمام إلى فريق صحوة.",
      formType: "public",
      privacyNotice: "تُجمع هذه البيانات لغرض التواصل معك وتنسيق مشاركتك التطوعية في صحوة فقط.",
      fields: [
        { id: "full_name", label: "الاسم الثلاثي", type: "short_text", required: true },
        { id: "phone", label: "رقم الهاتف (واتساب)", type: "phone", required: true },
        { id: "gender", label: "النوع", type: "select", required: true, options: ["شاب", "طالبة"] },
        { id: "university", label: "الجامعة", type: "dropdown", required: true, dynamicSource: "universities", options: ["أخرى / غير مدرجة"] },
        { id: "major", label: "التخصص الدراسي", type: "short_text", required: true },
      ],
    },
  },
  {
    id: "event",
    title: "قالب تسجيل فعالية",
    desc: "نموذج عام أو داخلي لتسجيل الحضور في الفعاليات.",
    form: {
      title: "التسجيل في الفعالية",
      description: "يسعدنا تسجيلك لحضور الفعالية القادمة.",
      formType: "public",
      fields: [
        { id: "full_name", label: "الاسم الكامل", type: "short_text", required: true },
        { id: "phone", label: "رقم الهاتف", type: "phone", required: true },
        { id: "email", label: "البريد الإلكتروني", type: "email", required: false },
        { id: "university", label: "الجامعة", type: "dropdown", required: true, dynamicSource: "universities", options: ["أخرى / غير مدرجة"] },
        { id: "notes", label: "ملاحظات أو استفسارات", type: "long_text", required: false },
      ],
    },
  },
  {
    id: "program",
    title: "قالب تسجيل برنامج",
    desc: "نموذج للتقديم على البرامج والدورات التدريبية.",
    form: {
      title: "التقديم على البرنامج",
      description: "عبّئ الاستمارة للتسجيل في البرنامج.",
      formType: "public",
      fields: [
        { id: "full_name", label: "الاسم الكامل", type: "short_text", required: true },
        { id: "phone", label: "رقم الهاتف (واتساب)", type: "phone", required: true },
        { id: "university", label: "الجامعة", type: "dropdown", required: true, dynamicSource: "universities", options: ["أخرى / غير مدرجة"] },
        { id: "motivation", label: "سبب الرغبة في المشاركة", type: "long_text", required: true },
      ],
    },
  },
  {
    id: "survey",
    title: "قالب استبيان",
    desc: "استبيان لجمع الآراء والتغذية الراجعة.",
    form: {
      title: "استبيان تقييم ومقترحات",
      description: "نقدّر مشاركتك برأيك لتطوير عملنا.",
      formType: "internal",
      fields: [
        { id: "rating", label: "التقييم العام", type: "select", required: true, options: ["ممتاز", "جيد جدًا", "جيد", "يحتاج تحسين"] },
        { id: "strengths", label: "أبرز نقاط القوة", type: "long_text", required: false },
        { id: "suggestions", label: "مقترحات التطوير", type: "long_text", required: false },
      ],
    },
  },
];

function TargetEditor({
  targets,
  roles,
  people,
  universities,
  change,
}: {
  targets: Target[];
  roles: Role[];
  people: Person[];
  universities: string[];
  change: (targets: Target[]) => void;
}) {
  return (
    <div className="platform-list">
      {targets.map((t, i) => (
        <div key={i} className="platform-item">
          <div className="team-simple-filters">
            <label className="team-field">
              <span>المستقبل</span>
              <select
                value={t.personId ? "p:" + t.personId : "r:" + (t.roleId || "")}
                onChange={(e) => {
                  const [type, id] = e.target.value.split(":");
                  change(
                    targets.map((x, j) =>
                      j === i ? { ...x, roleId: type === "r" ? id : undefined, personId: type === "p" ? id : undefined } : x,
                    ),
                  );
                }}
              >
                <option value="r:">اختر المستقبل…</option>
                <optgroup label="الأدوار التنظيمية">
                  {roles.map((r) => (
                    <option key={r.id} value={"r:" + r.id}>
                      {r.title}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="أشخاص محددون">
                  {people.map((p) => (
                    <option key={p.id} value={"p:" + p.id}>
                      {p.fullName} {p.university ? `— ${p.university}` : ""}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label className="team-field">
              <span>الجامعة</span>
              <select
                value={t.university || ""}
                onChange={(e) => change(targets.map((x, j) => (j === i ? { ...x, university: e.target.value || null } : x)))}
              >
                <option value="">افتراضي حسب الدور</option>
                <option value="submitter">جامعة مقدم الطلب</option>
                {universities.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <label className="team-field">
              <span>القطاع</span>
              <select
                value={t.sector || ""}
                onChange={(e) => change(targets.map((x, j) => (j === i ? { ...x, sector: e.target.value || null } : x)))}
              >
                <option value="">افتراضي حسب الدور</option>
                <option value="submitter">قطاع مقدم الطلب</option>
                <option value="youth">الشباب</option>
                <option value="women">الطالبات</option>
              </select>
            </label>
          </div>
          <button type="button" className="team-text-button team-delete-action mt-2" onClick={() => change(targets.filter((_, j) => i !== j))}>
            إزالة المستقبل
          </button>
        </div>
      ))}
      <button type="button" className="team-text-button" onClick={() => change([...targets, { roleId: "" }])}>
        <Plus size={15} aria-hidden="true" /> إضافة مستقبل
      </button>
    </div>
  );
}

function FormBuilderPage({
  form,
  routeRoles,
  people,
  universities,
  onBack,
  onSaved,
}: {
  form: FormDef;
  routeRoles: Role[];
  people: Person[];
  universities: string[];
  onBack: () => void;
  onSaved: (message: string) => void;
}) {
  const [draft, setDraft] = useState<FormDef>(form);
  const [step, setStep] = useState<"basics" | "fields" | "audience" | "preview">("basics");
  const financial = form.slug === FINANCE_FORM_SLUG;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audiencePreview, setAudiencePreview] = useState<{ count: number; sample: { id: string; fullName: string; university: string }[] } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  const setField = (i: number, patch: Partial<FieldDef>) =>
    setDraft((d) => ({ ...d, fields: d.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) }));

  const roleOptions = useMemo(
    () =>
      routeRoles.map((r) => ({
        id: r.id,
        label: r.title,
        group: CATEGORY_TITLES.get(r.category) || r.category,
      })),
    [routeRoles],
  );
  const quickRoleGroups = useMemo(
    () => [
      { title: "المتطوعون", ids: routeRoles.filter((r) => r.level === "volunteer").map((r) => r.id) },
      { title: "مسؤولو الجامعات", ids: routeRoles.filter((r) => r.category === "universities").map((r) => r.id) },
      { title: "المسؤولون المركزيون", ids: routeRoles.filter((r) => r.scope === "central" && r.level === "lead").map((r) => r.id) },
    ],
    [routeRoles],
  );
  const personOptions = useMemo(
    () => people.map((p) => ({ id: p.id, label: p.fullName, subtitle: p.university || "مركزي" })),
    [people],
  );
  const universityOptions = useMemo(() => universities.map((u) => ({ id: u, label: u })), [universities]);
  const viewerOptions = useMemo(
    () => [
      ...routeRoles.map((r) => ({ id: r.id, label: r.title, group: "الأدوار" })),
      ...people.map((p) => ({ id: p.id, label: p.fullName, subtitle: p.university || "مركزي", group: "الأشخاص" })),
    ],
    [routeRoles, people],
  );

  async function loadAudiencePreview() {
    setPreviewBusy(true);
    setError("");
    try {
      const res = await teamRequest<{ count: number; sample: { id: string; fullName: string; university: string }[] }>(
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "audience-preview", audience: draft.audience }),
        },
        "/api/forms",
      );
      setAudiencePreview(res);
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر معاينة الجمهور.");
    } finally {
      setPreviewBusy(false);
    }
  }

  async function save(nextStatus?: "draft" | "published") {
    setBusy(true);
    setError("");
    const payload = nextStatus ? { ...draft, status: nextStatus, active: nextStatus === "published" } : draft;
    try {
      await teamRequest(
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save-form",
            id: form.id,
            revision: form.revision,
            form: payload,
          }),
        },
        "/api/forms",
      );
      onSaved(form.id ? "تم حفظ تعديلات النموذج." : "تم إنشاء النموذج الجديد.");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر الحفظ.");
      setBusy(false);
    }
  }

  return (
    <section dir="rtl" className="space-y-5">
      <div className="platform-row">
        <button type="button" className="team-text-button" onClick={onBack} disabled={busy}>
          <ArrowRight size={16} aria-hidden="true" />
          العودة إلى قائمة النماذج
        </button>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="team-button team-button-secondary" onClick={() => void save("draft")} disabled={busy}>
            حفظ كمسودة
          </button>
          <button type="button" className="team-button" onClick={() => void save(draft.status === "closed" ? undefined : "published")} disabled={busy}>
            {busy && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {draft.status === "published" ? "حفظ التعديلات" : "حفظ ونشر النموذج"}
          </button>
        </div>
      </div>

      <div className="platform-tabs" role="tablist" aria-label="خطوات بناء النموذج">
        {[
          { id: "basics", label: "١. البيانات الأساسية" },
          { id: "fields", label: `٢. الحقول والأسئلة (${draft.fields.length})` },
          { id: "audience", label: "٣. الجمهور والتوجيه والصلاحيات" },
          { id: "preview", label: "٤. معاينة النموذج" },
        ].map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={step === t.id} onClick={() => setStep(t.id as typeof step)}>
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <p className="team-error" role="alert">
          {error}
        </p>
      )}

      {step === "basics" && (
        <div className="platform-card platform-form space-y-4">
          <div className="team-form-grid">
            <label className="team-field team-field-full">
              <span>اسم النموذج *</span>
              <input value={draft.title} disabled={financial} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={120} />
            </label>
            <label className="team-field team-field-full">
              <span>وصف النموذج</span>
              <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={600} rows={3} />
            </label>
            {!financial && (
              <>
                <label className="team-field">
                  <span>نوع النموذج</span>
                  <select
                    value={draft.formType}
                    onChange={(e) => setDraft({ ...draft, formType: e.target.value === "public" ? "public" : "internal" })}
                  >
                    <option value="internal">نموذج داخلي (للأعضاء والمتطوعين فقط)</option>
                    <option value="public">نموذج عام (مفتوح للجميع برابط مباشر)</option>
                  </select>
                </label>
                <label className="team-field">
                  <span>حالة النموذج</span>
                  <select
                    value={draft.status}
                    disabled={form.confidential}
                    onChange={(e) => {
                      const st = e.target.value as FormDef["status"];
                      setDraft({ ...draft, status: st, active: st === "published" });
                    }}
                  >
                    <option value="draft">مسودة</option>
                    <option value="published">منشور</option>
                    <option value="closed">مغلق</option>
                    <option value="archived">مؤرشف</option>
                  </select>
                </label>
              </>
            )}
            <label className="team-field">
              <span>تاريخ فتح النموذج (اختياري)</span>
              <input
                type="datetime-local"
                dir="ltr"
                value={draft.opensAt ? draft.opensAt.slice(0, 16) : ""}
                onChange={(e) => setDraft({ ...draft, opensAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
              />
            </label>
            <label className="team-field">
              <span>تاريخ إغلاق النموذج (اختياري)</span>
              <input
                type="datetime-local"
                dir="ltr"
                value={draft.closesAt ? draft.closesAt.slice(0, 16) : ""}
                onChange={(e) => setDraft({ ...draft, closesAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
              />
            </label>
            <label className="team-field">
              <span>رابط شعار أو صورة النموذج (اختياري)</span>
              <input
                dir="ltr"
                placeholder="/logo.png"
                value={draft.logoUrl}
                onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
                maxLength={500}
              />
            </label>
            <label className="team-field">
              <span>رسالة تأكيد الإرسال</span>
              <input
                value={draft.successMessage}
                onChange={(e) => setDraft({ ...draft, successMessage: e.target.value })}
                maxLength={600}
              />
            </label>
            <label className="team-field team-field-full">
              <span>تنبيه الخصوصية (يظهر أعلى النموذج العام)</span>
              <input
                value={draft.privacyNotice}
                onChange={(e) => setDraft({ ...draft, privacyNotice: e.target.value })}
                placeholder="مثال: تُجمع هذه البيانات لغرض التواصل وتنسيق المشاركة فقط."
                maxLength={600}
              />
            </label>
          </div>
        </div>
      )}

      {step === "fields" && (
        <div className="space-y-3">
          {draft.fields.map((f, i) => {
            const locked = f.id === "scope" || (financial && FINANCE_CORE_IDS.has(f.id));
            return (
              <div key={`${f.id}-${i}`} className="platform-card">
                <div className="team-simple-filters mb-3">
                  <label className="team-field">
                    <span>عنوان السؤال / الحقل *</span>
                    <input
                      disabled={financial && FINANCE_CORE_IDS.has(f.id)}
                      value={f.label}
                      onChange={(e) => setField(i, { label: e.target.value })}
                      maxLength={120}
                    />
                  </label>
                  <label className="team-field">
                    <span>نوع الحقل</span>
                    <select
                      value={f.type}
                      onChange={(e) =>
                        setField(i, {
                          type: e.target.value,
                          options: ["select", "dropdown", "multi_select"].includes(e.target.value) ? f.options || [] : undefined,
                        })
                      }
                      disabled={locked}
                    >
                      <option value="short_text">نص قصير</option>
                      <option value="long_text">نص طويل</option>
                      <option value="number">رقم</option>
                      <option value="phone">رقم هاتف</option>
                      <option value="email">بريد إلكتروني</option>
                      <option value="date">تاريخ</option>
                      <option value="select">اختيار واحد</option>
                      <option value="multi_select">اختيار متعدد</option>
                      <option value="dropdown">قائمة منسدلة</option>
                      <option value="url">رابط</option>
                      <option value="file">رفع ملف</option>
                      <option value="section">عنوان قسم / مرحلة</option>
                      <option value="info_text">نص توضيحي</option>
                    </select>
                  </label>
                  <div className="flex items-end gap-3 pb-2">
                    {!["section", "info_text"].includes(f.type) && (
                      <label className="platform-check">
                        <input
                          type="checkbox"
                          checked={f.required}
                          onChange={(e) => setField(i, { required: e.target.checked })}
                          disabled={locked}
                        />
                        إجباري
                      </label>
                    )}
                  </div>
                </div>

                <label className="team-field mb-3">
                  <span>وصف اختياري</span>
                  <input
                    placeholder="توضيح يظهر أسفل السؤال"
                    value={f.description || ""}
                    onChange={(e) => setField(i, { description: e.target.value })}
                    maxLength={300}
                  />
                </label>

                {["select", "dropdown", "multi_select"].includes(f.type) && (
                  <label className="team-field mb-3">
                    <span>الخيارات (مفصولة بفاصلة)</span>
                    <input
                      value={(f.options || []).join("، ")}
                      onChange={(e) =>
                        setField(i, {
                          options: e.target.value
                            .split(/[،,]/)
                            .map((o) => o.trim())
                            .filter(Boolean),
                        })
                      }
                      disabled={locked}
                      placeholder="خيار 1، خيار 2، خيار 3"
                    />
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line)]">
                  <button
                    type="button"
                    disabled={i === 0}
                    className="team-text-button"
                    onClick={() =>
                      setDraft((d) => {
                        const fields = [...d.fields];
                        [fields[i - 1], fields[i]] = [fields[i], fields[i - 1]];
                        return { ...d, fields };
                      })
                    }
                  >
                    <ArrowUp size={14} aria-hidden="true" /> لأعلى
                  </button>
                  <button
                    type="button"
                    disabled={i === draft.fields.length - 1}
                    className="team-text-button"
                    onClick={() =>
                      setDraft((d) => {
                        const fields = [...d.fields];
                        [fields[i + 1], fields[i]] = [fields[i], fields[i + 1]];
                        return { ...d, fields };
                      })
                    }
                  >
                    <ArrowDown size={14} aria-hidden="true" /> لأسفل
                  </button>
                  {!locked && draft.fields.length < 50 && (
                    <button
                      type="button"
                      className="team-text-button"
                      onClick={() =>
                        setDraft((d) => {
                          const copy = { ...f, id: `f${Date.now().toString(36)}` };
                          const fields = [...d.fields];
                          fields.splice(i + 1, 0, copy);
                          return { ...d, fields };
                        })
                      }
                    >
                      <Copy size={14} aria-hidden="true" /> نسخ الحقل
                    </button>
                  )}
                  {!locked && draft.fields.length > 1 && (
                    <button
                      type="button"
                      className="team-text-button team-delete-action"
                      onClick={() => setDraft((d) => ({ ...d, fields: d.fields.filter((_, j) => j !== i) }))}
                    >
                      <Trash2 size={14} aria-hidden="true" /> حذف
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {draft.fields.length < 50 && (
            <button
              type="button"
              className="team-button team-button-secondary"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  fields: [
                    ...d.fields,
                    { id: `f${Date.now().toString(36)}`, label: "سؤال جديد", type: "short_text", required: false },
                  ],
                }))
              }
            >
              <Plus size={16} aria-hidden="true" />
              إضافة حقل جديد
            </button>
          )}
        </div>
      )}

      {step === "audience" && (
        <div className="space-y-5">
          {!financial && draft.formType === "internal" && (
            <div className="platform-card space-y-4">
              <div className="platform-row">
                <div>
                  <h3 className="font-heading m-0">الجمهور المستهدف (للنموذج الداخلي)</h3>
                  <p className="platform-muted m-0">حدد من يظهر له النموذج داخل المنصة. عدم اختيار أدوار أو أشخاص يعني جميع الأعضاء.</p>
                </div>
                <button type="button" className="team-button team-button-secondary" onClick={() => void loadAudiencePreview()} disabled={previewBusy}>
                  {previewBusy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Users size={15} aria-hidden="true" />}
                  معاينة الجمهور
                </button>
              </div>

              {audiencePreview && (
                <div className="p-3.5 rounded-xl bg-[#d6ad6314] border border-[#d6ad6345] text-sm">
                  <strong>سيصل النموذج إلى {audiencePreview.count.toLocaleString("ar-EG")} عضو نشط</strong>
                  {audiencePreview.sample.length > 0 && (
                    <p className="platform-muted mt-1 m-0">
                      نماذج: {audiencePreview.sample.map((p) => `${p.fullName}${p.university ? ` (${p.university})` : ""}`).join(" · ")}
                    </p>
                  )}
                </div>
              )}

              <div className="team-form-grid">
                <fieldset className="team-field">
                  <legend className="text-[#350E15] font-medium text-[13px] mb-1">القطاع</legend>
                  <div className="flex flex-wrap gap-4 pt-2">
                    {(["youth", "women"] as const).map((s) => (
                      <label key={s} className="platform-check">
                        <input
                          type="checkbox"
                          checked={draft.audience.sectors.includes(s)}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              audience: {
                                ...draft.audience,
                                sectors: e.target.checked
                                  ? [...draft.audience.sectors, s]
                                  : draft.audience.sectors.filter((x) => x !== s),
                              },
                            })
                          }
                        />
                        {SECTOR[s]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="team-field">
                  <span>نطاق العمل</span>
                  <select
                    value={draft.audience.scope || "all"}
                    onChange={(e) => setDraft((d) => ({ ...d, audience: { ...d.audience, scope: e.target.value } }))}
                  >
                    <option value="all">جميع الفرق (جامعية ومركزية)</option>
                    <option value="university">الفرق الجامعية فقط</option>
                    <option value="central">الفرق المركزية فقط</option>
                  </select>
                </label>
              </div>

              <SearchableMultiSelect
                label="الجامعات المستهدفة (اختياري)"
                hint="عدم الاختيار يعني جميع الجامعات."
                options={universityOptions}
                selected={draft.audience.universities || []}
                onChange={(universitiesList) => setDraft((d) => ({ ...d, audience: { ...d.audience, universities: universitiesList } }))}
                placeholder="ابحث عن جامعة…"
              />

              <SearchableMultiSelect
                label="الأدوار المستهدفة (اختياري)"
                hint="الأدوار مجمّعة حسب الوحدات والأقسام. عدم الاختيار يعني جميع الأدوار."
                options={roleOptions}
                quickGroups={quickRoleGroups}
                selected={draft.audience.roles || []}
                onChange={(roles) => setDraft((d) => ({ ...d, audience: { ...d.audience, roles } }))}
                placeholder="ابحث باسم الدور أو الوحدة…"
              />

              <SearchableMultiSelect
                label="أشخاص محددون (بالإضافة إلى الأدوار المختارة)"
                options={personOptions}
                selected={draft.audience.people || []}
                onChange={(peopleList) => setDraft((d) => ({ ...d, audience: { ...d.audience, people: peopleList } }))}
                placeholder="ابحث بالاسم أو الجامعة…"
              />
            </div>
          )}

          {!financial && (
            <div className="platform-card space-y-4">
              <h3 className="font-heading m-0">توجيه الردود والمخولون بالاطلاع</h3>
              <label className="team-field">
                <span>طريقة توجيه الردود</span>
                <select
                  value={String(draft.routing.by)}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      routing:
                        e.target.value === "recipients"
                          ? { by: "recipients", targets: [{ roleId: "" }] }
                          : e.target.value === "conditional"
                            ? { by: "conditional", field: "", cases: {} }
                            : e.target.value === "scope"
                              ? { by: "scope", university: "internal-activities-lead", central: "central-activities-lead" }
                              : { by: "fixed", role: "expansion-lead" },
                    }))
                  }
                >
                  <option value="fixed">دور واحد</option>
                  <option value="recipients">مستقبلون محددون</option>
                  <option value="conditional">بحسب إجابة</option>
                  <option value="scope">جامعي أو مركزي</option>
                </select>
              </label>

              {draft.routing.by === "fixed" && (
                <label className="team-field">
                  <span>الدور المستقبل</span>
                  <select
                    value={String(draft.routing.role || "")}
                    onChange={(e) => setDraft((d) => ({ ...d, routing: { ...d.routing, role: e.target.value } }))}
                  >
                    {routeRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {draft.routing.by === "scope" && (
                <div className="team-form-grid">
                  {(["university", "central"] as const).map((k) => (
                    <label key={k} className="team-field">
                      <span>{k === "university" ? "الدور المستقبل جامعيًا" : "الدور المستقبل مركزيًا"}</span>
                      <select
                        value={String(draft.routing[k] || "")}
                        onChange={(e) => setDraft((d) => ({ ...d, routing: { ...d.routing, [k]: e.target.value } }))}
                      >
                        {routeRoles
                          .filter((r) => r.scope === k)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.title}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                </div>
              )}

              {draft.routing.by === "recipients" && (
                <TargetEditor
                  targets={(draft.routing.targets as Target[]) || []}
                  roles={routeRoles}
                  people={people}
                  universities={universities}
                  change={(targets) => setDraft((d) => ({ ...d, routing: { ...d.routing, targets } }))}
                />
              )}

              {draft.routing.by === "conditional" && (
                <>
                  <label className="team-field">
                    <span>حقل التوجيه الإجباري</span>
                    <select
                      value={String(draft.routing.field || "")}
                      onChange={(e) => setDraft((d) => ({ ...d, routing: { ...d.routing, field: e.target.value, cases: {} } }))}
                    >
                      <option value="">اختر…</option>
                      {draft.fields
                        .filter((f) => ["select", "dropdown"].includes(f.type) && f.required)
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                    </select>
                  </label>
                  {draft.fields
                    .find((f) => f.id === draft.routing.field)
                    ?.options?.map((o) => (
                      <div key={o} className="p-3 rounded-xl border border-[var(--line)]">
                        <strong className="block mb-2 text-sm text-brand-primary">{o}</strong>
                        <TargetEditor
                          targets={(draft.routing.cases as Record<string, Target[]>)?.[o] || []}
                          roles={routeRoles}
                          people={people}
                          universities={universities}
                          change={(targets) =>
                            setDraft((d) => ({
                              ...d,
                              routing: { ...d.routing, cases: { ...(d.routing.cases as Record<string, Target[]>), [o]: targets } },
                            }))
                          }
                        />
                      </div>
                    ))}
                </>
              )}

              <SearchableMultiSelect
                label="المخولون بالاطلاع على الردود وإدارتها"
                hint="بالإضافة إلى أدمن المنصة، يمكن لهؤلاء الأشخاص أو الأدوار فتح صفحة الردود."
                options={viewerOptions}
                selected={draft.responseViewers || []}
                onChange={(responseViewers) => setDraft((d) => ({ ...d, responseViewers }))}
                placeholder="ابحث عن دور أو شخص…"
              />
            </div>
          )}
        </div>
      )}

      {step === "preview" && (
        <div className="platform-card max-w-2xl mx-auto">
          <div className="text-center mb-6">
            <img src={draft.logoUrl || "/logo.png"} alt="شعار النموذج" width={56} height={66} className="mx-auto mb-3 object-contain" />
            <h2 className="font-heading text-2xl text-brand-primary m-0">{draft.title || "عنوان النموذج"}</h2>
            {draft.description && <p className="platform-muted mt-2">{draft.description}</p>}
          </div>
          {draft.privacyNotice && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#7520260a] border border-[#75202618] text-xs mb-4">
              <Lock size={14} className="shrink-0 mt-0.5 text-[#752026]" />
              <span>{draft.privacyNotice}</span>
            </div>
          )}
          <div className="platform-form">
            <DynamicFormFields fields={draft.fields} disabled />
          </div>
        </div>
      )}
    </section>
  );
}

function ResponsesPage({
  formId,
  onBack,
}: {
  formId: string;
  onBack: () => void;
}) {
  const [data, setData] = useState<{
    form: FormDef;
    submissions: SubmissionRow[];
    statuses: Record<string, string>;
    applicationStatuses: Record<string, string>;
  } | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<SubmissionRow | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyStatus, setReplyStatus] = useState("new");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await teamRequest<NonNullable<typeof data>>({}, `/api/forms?view=responses&formId=${encodeURIComponent(formId)}`);
      setData(res);
      setError("");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر تحميل الردود.");
    }
  }, [formId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = normalizeSearch(query);
    return data.submissions.filter((s) => {
      const effectiveStatus = s.applicationStatus || s.status;
      if (statusFilter && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      const hay = normalizeSearch([
        s.submitterName || "",
        s.submitterUniversity || "",
        ...Object.values(s.answers || {}).map((v) => (Array.isArray(v) ? v.join(" ") : typeof v === "string" ? v : "")),
      ].join(" "));
      return hay.includes(q);
    });
  }, [data, query, statusFilter]);

  function exportCsv() {
    if (!data) return;
    const fields = data.form.fields.filter((f) => !["section", "info_text", "file"].includes(f.type));
    const headers = ["تاريخ الإرسال", "المتقدم", "الجامعة", "الحالة", ...fields.map((f) => f.label), "ملاحظات الإدارة"];
    const escapeCell = (val: string) => `"${String(val || "").replace(/"/g, '""')}"`;
    const rows = filtered.map((s) => [
      new Date(s.createdAt).toLocaleString("ar-EG"),
      s.submitterName || String(s.answers?.full_name || "زائر عام"),
      s.submitterUniversity || String(s.answers?.university || ""),
      s.applicationStatusLabel || s.statusLabel || s.status,
      ...fields.map((f) => {
        const v = s.answers?.[f.id];
        return Array.isArray(v) ? v.join("، ") : typeof v === "string" ? v : "";
      }),
      s.response || "",
    ]);
    const csv = "\uFEFF" + [headers, ...rows].map((r) => r.map(escapeCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.form.slug || "responses"}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function saveStatus() {
    if (!selected) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await teamRequest(
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "respond-application",
            id: selected.id,
            revision: selected.revision,
            applicationStatus: replyStatus,
            response: replyText,
          }),
        },
        "/api/forms",
      );
      setNotice("تم تحديث حالة الطلب بنجاح.");
      setSelected(null);
      await load();
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر تحديث الحالة.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return error ? (
      <p className="team-error" role="alert">{error}</p>
    ) : (
      <p className="team-loading"><Loader2 className="animate-spin" aria-hidden="true" /> جارٍ تحميل الردود…</p>
    );
  }

  return (
    <section dir="rtl" className="space-y-5">
      <div className="platform-row">
        <button type="button" className="team-text-button" onClick={onBack}>
          <ArrowRight size={16} aria-hidden="true" />
          العودة إلى قائمة النماذج
        </button>
        <button type="button" className="team-button team-button-secondary" onClick={exportCsv} disabled={!filtered.length}>
          <Download size={16} aria-hidden="true" />
          تصدير CSV / Excel ({filtered.length.toLocaleString("ar-EG")})
        </button>
      </div>

      <div className="platform-card">
        <h2 className="font-heading m-0">ردود نموذج: {data.form.title}</h2>
        <p className="platform-muted mt-1 m-0">إجمالي الردود: {data.submissions.length.toLocaleString("ar-EG")}</p>
      </div>

      {notice && <p className="team-success" role="status">{notice}</p>}
      {error && <p className="team-error" role="alert">{error}</p>}

      <div className="team-filter-panel team-simple-filters">
        <label className="team-search">
          <span className="sr-only">بحث في الردود</span>
          <Search size={17} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالاسم أو الجامعة أو الإجابات…" />
        </label>
        <label className="team-field">
          <span>الحالة</span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">كل الحالات</option>
            {Object.entries(data.applicationStatuses).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_400px] items-start">
        <div className="platform-table-wrap">
          {filtered.length ? (
            <table className="platform-table">
              <thead>
                <tr>
                  <th scope="col">التاريخ</th>
                  <th scope="col">المتقدم</th>
                  <th scope="col">الجامعة</th>
                  <th scope="col">الحالة</th>
                  <th scope="col">التفاصيل</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className={selected?.id === s.id ? "bg-[#7520260a]" : ""}>
                    <td className="whitespace-nowrap">{new Date(s.createdAt).toLocaleDateString("ar-EG")}</td>
                    <td>{s.submitterName || String(s.answers?.full_name || "زائر عام")}</td>
                    <td>{s.submitterUniversity || String(s.answers?.university || "—")}</td>
                    <td>
                      <span className="platform-chip">{s.applicationStatusLabel || s.statusLabel || s.status}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="team-text-button"
                        onClick={() => {
                          setSelected(s);
                          setReplyStatus(s.applicationStatus || "new");
                          setReplyText(s.response || "");
                        }}
                      >
                        <Eye size={14} aria-hidden="true" /> عرض
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="platform-empty m-0">لا توجد ردود مطابقة.</p>
          )}
        </div>

        <div className="platform-card">
          {!selected ? (
            <p className="platform-empty m-0">اختر ردًا من الجدول لعرض تفاصيله وتحديث حالته.</p>
          ) : (
            <div className="space-y-4">
              <div className="platform-row pb-3 border-b border-[var(--line)]">
                <div>
                  <h3 className="font-heading m-0">{selected.submitterName || String(selected.answers?.full_name || "تفاصيل الرد")}</h3>
                  <small className="platform-muted">{new Date(selected.createdAt).toLocaleString("ar-EG")}</small>
                </div>
              </div>
              <dl className="space-y-3">
                {(selected.form?.fields || data.form.fields)
                  .filter((f) => !["section", "info_text"].includes(f.type))
                  .map((f) => {
                    const val = selected.answers?.[f.id];
                    return (
                      <div key={f.id} className="border-b border-[var(--line)] pb-2 last:border-b-0">
                        <dt className="text-xs text-[var(--text-muted)] mb-1">{f.label}</dt>
                        <dd className="m-0 text-sm text-[#350E15] break-words">
                          {f.type === "file" ? (
                            <AttachmentLink value={val} />
                          ) : Array.isArray(val) ? (
                            val.join("، ") || "—"
                          ) : (
                            String(val || "—")
                          )}
                        </dd>
                      </div>
                    );
                  })}
              </dl>
              <div className="pt-3 border-t border-[var(--line)] space-y-3">
                <label className="team-field">
                  <span>حالة الطلب</span>
                  <select value={replyStatus} onChange={(e) => setReplyStatus(e.target.value)}>
                    {Object.entries(data.applicationStatuses).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </label>
                <label className="team-field">
                  <span>ملاحظات المتابعة</span>
                  <textarea value={replyText} onChange={(e) => setReplyText(e.target.value)} rows={3} maxLength={1000} />
                </label>
                <button type="button" className="team-button w-full" disabled={busy} onClick={() => void saveStatus()}>
                  {busy && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                  حفظ الحالة والملاحظات
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function FormsManager() {
  const [data, setData] = useState<{
    canManage: boolean;
    forms: FormDef[];
    routeRoles: Role[];
    people: Person[];
    universities: string[];
  } | null>(null);
  const [editing, setEditing] = useState<FormDef | null>(null);
  const [responsesFormId, setResponsesFormId] = useState<string | null>(null);
  const [pickingTemplate, setPickingTemplate] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await teamRequest({}, "/api/forms?view=manage"));
      setError("");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر التحميل.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function deleteForm(form: FormDef) {
    setDeletingId(form.id);
    setError("");
    setNotice("");
    try {
      await teamRequest(
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: "form", id: form.id, revision: form.revision }),
        },
        "/api/forms",
      );
      setConfirmingId(null);
      setNotice(`تمت أرشفة نموذج «${form.title}».`);
      await load();
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر حذف النموذج.");
    } finally {
      setDeletingId(null);
    }
  }

  async function duplicateForm(form: FormDef, asTemplate = false) {
    setError("");
    setNotice("");
    try {
      await teamRequest(
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "duplicate-form", id: form.id, asTemplate }),
        },
        "/api/forms",
      );
      setNotice(asTemplate ? `تم حفظ «${form.title}» كقالب.` : `تم نسخ نموذج «${form.title}» كمسودة جديدة دون نسخ الردود.`);
      await load();
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر نسخ النموذج.");
    }
  }

  async function toggleStatus(form: FormDef, status: "published" | "closed") {
    setError("");
    setNotice("");
    try {
      await teamRequest(
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "set-status", id: form.id, revision: form.revision, status }),
        },
        "/api/forms",
      );
      setNotice(status === "closed" ? `تم إغلاق نموذج «${form.title}».` : `تم نشر نموذج «${form.title}».`);
      await load();
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر تغيير حالة النموذج.");
    }
  }

  function startFromTemplate(tpl: Partial<FormDef>) {
    setPickingTemplate(false);
    setNotice("");
    setEditing({
      id: "",
      slug: "",
      title: tpl.title || "",
      description: tpl.description || "",
      formType: tpl.formType || "internal",
      status: "draft",
      logoUrl: "",
      successMessage: "تم استلام ردك بنجاح، شكرًا لمشاركتك.",
      privacyNotice: tpl.privacyNotice || "",
      opensAt: null,
      closesAt: null,
      isTemplate: false,
      templateCategory: "",
      responseViewers: [],
      fields: (tpl.fields as FieldDef[]) || [{ id: "title", label: "العنوان", type: "short_text", required: true }],
      audience: { sectors: ["youth", "women"], scope: "all", roles: [], people: [], universities: [], teams: [] },
      active: false,
      confidential: false,
      sortOrder: 100,
      revision: 1,
      routing: tpl.formType === "public" ? { by: "fixed", role: "expansion-lead" } : { by: "recipients", targets: [{ roleId: "" }] },
    });
  }

  if (editing && data) {
    return (
      <>
        <PageHeading
          title={editing.id ? `تعديل: ${editing.title}` : "إنشاء نموذج جديد"}
          description="صمّم الحقول وحدد الجمهور المستهدف أو الرابط العام بسهولة."
        />
        <FormBuilderPage
          form={editing}
          routeRoles={data.routeRoles}
          people={data.people}
          universities={data.universities}
          onBack={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            setNotice(msg);
            void load();
          }}
        />
      </>
    );
  }

  if (responsesFormId) {
    return (
      <>
        <PageHeading title="إدارة الردود" description="استعراض الردود وتحديث حالات الطلبات وتصدير البيانات." />
        <ResponsesPage formId={responsesFormId} onBack={() => setResponsesFormId(null)} />
      </>
    );
  }

  const savedTemplates = (data?.forms || []).filter((f) => f.isTemplate);
  const regularForms = (data?.forms || []).filter((f) => !f.isTemplate);

  return (
    <>
      <PageHeading
        title="إدارة النماذج"
        description="إنشاء وتعديل النماذج العامة والداخلية، القوالب، وإدارة الردود."
      />

      <div className="team-directory-toolbar">
        <p className="platform-muted m-0">
          الردود السابقة تحتفظ بنسخة من حقول النموذج وقت إرسالها ولا تتأثر عند تعديل النموذج.
        </p>
        {data?.canManage && (
          <button
            type="button"
            className="team-button"
            disabled={!data}
            onClick={() => setPickingTemplate((v) => !v)}
          >
            <Plus size={17} aria-hidden="true" />
            إنشاء نموذج جديد
          </button>
        )}
      </div>

      {pickingTemplate && data?.canManage && (
        <section className="platform-card mb-6" dir="rtl">
          <div className="platform-row mb-3">
            <h2 className="font-heading m-0">اختر قالبًا للبدء</h2>
            <button type="button" className="team-text-button" onClick={() => setPickingTemplate(false)}>
              إغلاق
            </button>
          </div>
          <div className="platform-grid platform-grid-3">
            {BUILTIN_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="platform-item text-right hover:border-[#752026] transition-colors"
                onClick={() => startFromTemplate(t.form)}
              >
                <strong className="block text-brand-primary text-sm mb-1">{t.title}</strong>
                <span className="platform-muted text-xs">{t.desc}</span>
              </button>
            ))}
            {savedTemplates.map((t) => (
              <button
                key={t.id}
                type="button"
                className="platform-item text-right hover:border-[#752026] transition-colors"
                onClick={() => startFromTemplate({ ...t, title: t.title.replace(/\s*\(قالب\)$/, "") })}
              >
                <strong className="block text-brand-primary text-sm mb-1">{t.title}</strong>
                <span className="platform-muted text-xs">قالب محفوظ ({t.fields.length} حقول)</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {notice && (
        <p className="team-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="team-error mb-4" role="alert">
          {error}
        </p>
      )}

      {!data ? (
        !error && (
          <p className="team-loading">
            <Loader2 className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
          </p>
        )
      ) : (
        <div className="platform-list">
          {regularForms.map((f) => {
            const protectedForm = f.confidential || [FINANCE_FORM_SLUG, "relations-bank"].includes(f.slug);
            const confirming = confirmingId === f.id;
            const deleting = deletingId === f.id;
            const st = STATUS_LABELS[f.status || (f.active ? "published" : "draft")] || STATUS_LABELS.draft;
            const publicUrl = f.formType === "public" ? `/forms/${f.slug}` : "";

            return (
              <article key={f.id} className="platform-item">
                <div className="platform-row">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-base text-brand-primary m-0">{f.title}</h2>
                    <span className={`platform-chip ${f.formType === "public" ? "platform-chip-gold" : "platform-chip-muted"}`}>
                      {f.formType === "public" ? "نموذج عام" : "نموذج داخلي"}
                    </span>
                    <span className={`platform-chip ${st.cls}`}>{st.label}</span>
                    {f.confidential && <span className="platform-chip platform-chip-gold">سري</span>}
                  </div>
                  <div className="platform-chips">
                    <span className="platform-chip">
                      {(f.responseCount || 0).toLocaleString("ar-EG")} رد
                    </span>
                  </div>
                </div>

                {f.description && <p className="mt-1">{f.description}</p>}
                <p className="mt-2 text-xs platform-muted">
                  الحقول ({f.fields.length}): {f.fields.slice(0, 6).map((x) => x.label).join("، ")}
                  {f.fields.length > 6 ? "…" : ""}
                  {f.createdAt ? ` · أُنشئ في ${displayDate(f.createdAt.slice(0, 10))}` : ""}
                </p>

                {confirming && (
                  <div className="team-delete-confirm" role="alert">
                    <p>هل تريد أرشفة نموذج «{f.title}»؟</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" className="team-button team-button-secondary" autoFocus onClick={() => setConfirmingId(null)} disabled={deleting}>
                        تراجع
                      </button>
                      <button type="button" className="team-button team-button-danger" onClick={() => void deleteForm(f)} disabled={deleting}>
                        {deleting && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                        تأكيد الأرشفة
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" className="team-text-button" onClick={() => setResponsesFormId(f.id)}>
                    <Inbox size={14} aria-hidden="true" />
                    إدارة الردود ({(f.responseCount || 0).toLocaleString("ar-EG")})
                  </button>
                  {data.canManage && (
                    <>
                      <button type="button" className="team-text-button" onClick={() => setEditing(f)} disabled={deleting}>
                        <Pencil size={14} aria-hidden="true" />
                        تعديل
                      </button>
                      {!protectedForm && (
                        <>
                          <button type="button" className="team-text-button" onClick={() => void duplicateForm(f, false)}>
                            <Copy size={14} aria-hidden="true" />
                            نسخ
                          </button>
                          <button type="button" className="team-text-button" onClick={() => void duplicateForm(f, true)}>
                            <BookmarkPlus size={14} aria-hidden="true" />
                            حفظ كقالب
                          </button>
                          <button
                            type="button"
                            className="team-text-button"
                            onClick={() => void toggleStatus(f, f.status === "published" ? "closed" : "published")}
                          >
                            {f.status === "published" ? "إغلاق" : "نشر"}
                          </button>
                        </>
                      )}
                      {publicUrl && (
                        <button
                          type="button"
                          className="team-text-button"
                          onClick={() => {
                            const full = `${window.location.origin}${publicUrl}`;
                            void navigator.clipboard?.writeText(full);
                            setCopiedId(f.id);
                            setTimeout(() => setCopiedId(null), 2000);
                          }}
                        >
                          {copiedId === f.id ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
                          {copiedId === f.id ? "تم نسخ الرابط" : "نسخ الرابط العام"}
                        </button>
                      )}
                      {!protectedForm && (
                        <button
                          type="button"
                          className="team-text-button team-delete-action"
                          onClick={() => setConfirmingId(f.id)}
                          disabled={deleting || confirming}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          أرشفة
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
