"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Loader2,
  Save,
  Search,
  Shield,
} from "lucide-react";
import PageHeading from "../../components/shared/PageIdentity";
import { teamRequest } from "../../lib/team";
import { roleTitle } from "../../../shared/platform-roles.js";
import { normalizeSearch } from "../../../shared/team-options.js";

type Json = Record<string, unknown>;
const get = <T,>(view: string) => teamRequest<T>({}, `/api/admin?view=${view}`);

const ACTIONS: Record<string, string> = {
  "account.login": "تسجيل دخول",
  "account.preview-start": "بدء معاينة حساب",
  "account.preview-end": "إنهاء معاينة حساب",
  "account.create": "إنشاء حساب",
  "account.reset": "إعادة ضبط كلمة مرور",
  "account.suspend": "إيقاف حساب",
  "account.reactivate": "إعادة تفعيل حساب",
  "account.password-change": "تغيير كلمة المرور",
  "account.super-admin": "تحديث صلاحية أدمن المنصة",
  "volunteer.create": "إضافة متطوع",
  "volunteer.edit": "تعديل بيانات متطوع",
  "volunteer.self-edit": "تعديل بيانات شخصية",
  "volunteer.archive": "أرشفة متطوع",
  "volunteer.restore": "استرجاع متطوع",
  "volunteer.level": "تغيير المستوى التنظيمي",
  "role.assign": "إسناد دور",
  "role.replace": "تغيير دور",
  "role.end": "إنهاء دور",
  "role.history-update": "تحديث سجل تنظيمي",
  "permission.grant": "منح صلاحية",
  "permission.deny": "منع صلاحية",
  "permission.revoke": "إلغاء صلاحية",
  "permission.restore-defaults": "استعادة الصلاحيات الافتراضية",
  "settings.update": "تعديل الإعدادات",
  "form.save": "تعديل نموذج",
  "form.delete": "حذف نموذج",
  "form.duplicate": "نسخ نموذج",
  "submission.delete": "حذف طلب وارد",
  "relation.create": "إضافة علاقة",
  "relation.edit": "تعديل علاقة",
  "relation.delete": "حذف علاقة",
  "committee.create": "إضافة متابعة للجنة",
  "committee.update": "تعديل متابعة اللجنة",
  "event.delete": "حذف فعالية",
  "post.publish": "نشر مستجد",
  "post.edit": "تعديل مستجد",
  "post.delete": "حذف مستجد",
  "student.register": "تسجيل حساب طلابي",
  "student.status-changed": "تغيير حالة حساب طلابي",
  "student.linked-to-volunteer": "ربط حساب طلابي بمتطوع",
  "program.create": "إنشاء برنامج تفاعلي",
  "program.update": "تحديث إعدادات برنامج",
  "program.points-adjust": "تعديل نقاط برنامج",
  "program.points-reverse": "عكس عملية نقاط",
  "program.match-approve": "اعتماد نتيجة مباراة",
  "program.community-project-review": "مراجعة مشروع مجتمعي",
};

const DETAIL_LABELS: Record<string, string> = {
  recordId: "معرّف السجل",
  revision: "النسخة",
  team: "الفريق",
  university: "الجامعة",
  sector: "القطاع",
  roleId: "الدور",
  username: "اسم المستخدم",
  email: "البريد",
  title: "العنوان",
  name: "الجهة",
  kind: "النوع",
  from: "من",
  to: "إلى",
  key: "الإعداد",
  value: "القيمة",
  reason: "السبب",
  permission: "الصلاحية",
  active: "مفعل",
  enabled: "مفعل",
  count: "العدد",
  formSlug: "معرّف النموذج",
};

const SECTOR_LABELS: Record<string, string> = { youth: "الشباب", women: "الطالبات" };

function formatDetails(details: Json) {
  return Object.entries(details || {})
    .filter(([k, v]) => v !== null && v !== undefined && v !== "" && !["id", "assignmentId", "previous", "previousCount"].includes(k))
    .map(([k, v]) => {
      const label = DETAIL_LABELS[k] || k;
      if (k === "team" && (v === "programs" || v === "expansion"))
        return v === "programs" ? "البرامج والبحوث" : "التوسع والتدريب";
      if (k === "kind" && typeof v === "string" && ["programs", "expansion"].includes(String(details.team))) {
        const kinds: Record<string, string> = { programs: "بنك البرامج", campuses: "الجامعات المستهدفة" };
        return kinds[v] || v;
      }
      if (k === "roleId" && typeof v === "string") return `${label}: ${roleTitle(v, typeof details.sector === "string" ? details.sector : undefined)}`;
      if (k === "sector" && typeof v === "string") return `${label}: ${SECTOR_LABELS[v] || v}`;
      if ((k === "active" || k === "enabled") && typeof v === "boolean") return `${label}: ${v ? "نعم" : "لا"}`;
      return `${label}: ${String(v)}`;
    })
    .join(" · ");
}

function Audit() {
  const [log, setLog] = useState<
    { id: string; actor: string; action: string; details: Json; createdAt: string; targetName: string | null }[] | null
  >(null);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    get<{ log: typeof log }>("audit")
      .then((d) => setLog(d.log))
      .catch((r) => setError(r instanceof Error ? r.message : "تعذر التحميل."));
  }, []);

  const filtered = useMemo(() => {
    if (!log) return [];
    const q = normalizeSearch(query);
    const scoped = log.filter((e) => !section || e.action.startsWith(section + "."));
    if (!q) return scoped;
    return scoped.filter((e) =>
      normalizeSearch([e.actor, ACTIONS[e.action] || e.action, e.targetName || "", formatDetails(e.details)].join(" ")).includes(q),
    );
  }, [log, query, section]);

  if (!log) {
    return error ? (
      <p className="team-error" role="alert">
        {error}
      </p>
    ) : (
      <p className="team-loading">
        <Loader2 className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
      </p>
    );
  }

  return (
    <>
      {log.length > 0 && (
        <search className="mb-4 flex flex-wrap gap-3">
          <label className="team-field">
            <span>القسم</span>
            <select value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="">كل الأقسام</option>
              {Object.entries({
                event: "الفعاليات",
                relation: "العلاقات",
                finance: "المالية",
                form: "النماذج",
                submission: "الطلبات",
                volunteer: "المتطوعون",
                account: "الحسابات",
                role: "الأدوار",
                permission: "الصلاحيات",
                settings: "الإعدادات",
              }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="team-search" style={{ maxWidth: 420 }}>
            <span className="sr-only">البحث في سجل التغييرات</span>
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بالاسم أو نوع الإجراء (دخول، كلمة مرور، صلاحية…)"
              maxLength={100}
            />
          </label>
        </search>
      )}
      {filtered.length ? (
        <div className="platform-table-wrap">
          <table className="platform-table">
            <thead>
              <tr>
                <th scope="col">الوقت</th>
                <th scope="col">المنفذ</th>
                <th scope="col">الإجراء</th>
                <th scope="col">الشخص المعني</th>
                <th scope="col">التفاصيل</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{new Date(e.createdAt).toLocaleString("ar-EG")}</td>
                  <td>{e.actor}</td>
                  <td>{ACTIONS[e.action] || e.action}</td>
                  <td>{e.targetName || "—"}</td>
                  <td className="platform-muted">{formatDetails(e.details) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="platform-empty">
          {log.length ? "لا توجد نتائج مطابقة للبحث." : "لا توجد تغييرات مسجلة بعد."}
        </p>
      )}
    </>
  );
}

function Settings() {
  return (
    <section className="platform-card" style={{ maxWidth: 640 }}>
      <h2 className="font-heading">دليل فريق صحوة</h2>
      <p className="platform-muted">
        يظهر جميع المتطوعين غير المؤرشفين للشباب والطالبات، مع احترام خصوصية الملف الشخصي. لا يغير ذلك صلاحيات إدارة المتطوعين والحسابات.
      </p>
    </section>
  );
}

const TABS = [
  { id: "audit", label: "سجل التغييرات", needs: "audit", icon: Shield },
  { id: "settings", label: "الإعدادات", needs: "settings", icon: Save },
] as const;

export default function AdminPanel({
  abilities,
  initial,
}: {
  abilities: Record<string, boolean>;
  initial?: string;
}) {
  const tabs = TABS.filter((t) => abilities[t.needs]);
  const [tab, setTab] = useState<string>(tabs.find((t) => t.id === initial)?.id || tabs[0]?.id || "");
  return (
    <>
      <PageHeading
        title={tabs.find((t) => t.id === tab)?.label || "إدارة المنصة"}
        description="متابعة سجل التغييرات وإعدادات المنصة."
      />
      {tabs.length > 1 && (
        <div className="platform-tabs" role="tablist" aria-label="أقسام إدارة المنصة">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {tab === "audit" && <Audit />}
      {tab === "settings" && <Settings />}
    </>
  );
}
