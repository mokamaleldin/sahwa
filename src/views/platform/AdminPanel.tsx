"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  KeyRound,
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
const post = <T,>(body: Json) =>
  teamRequest<T>(
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    "/api/admin",
  );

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

interface PermPerson {
  id: string;
  fullName: string;
  university: string;
  status: string;
  membershipLevel: string;
  accountStatus: string;
  username: string;
  isSuperAdmin: boolean;
  roles: { roleId: string; title: string; team: string | null; teamTitle: string; scope: string }[];
  customGrantsCount: number;
}
interface PermDef {
  key: string;
  label: string;
  base?: boolean;
  kind: string;
  delegable: boolean;
}
interface PermSection {
  id: string;
  title: string;
  permissions: PermDef[];
}
interface PermGrant {
  id: string;
  permission: string;
  effect: "allow" | "deny";
  university: string | null;
  sector: string | null;
  team: string | null;
  reason: string;
  grantedBy: string;
  createdAt: string;
}
interface PersonPermDetail {
  person: {
    id: string;
    fullName: string;
    university: string;
    status: string;
    accountId: string | null;
    accountStatus: string;
    username: string;
    isSuperAdmin: boolean;
    roles: { id: string; roleId: string; title: string; scope: string }[];
  };
  grants: PermGrant[];
  allow: { permission: string; source: string; university: string | null; sector: string | null; team: string | null }[];
  deny: { permission: string; source: string; university: string | null; sector: string | null; team: string | null }[];
  roleSources: Record<string, string[]>;
}

function PermissionsManager({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [data, setData] = useState<{
    people: PermPerson[];
    sections: PermSection[];
    roles?: { id: string; title: string; category: string; team: string }[];
    roleStates?: Record<string, Record<string, boolean>>;
  } | null>(null);
  const [mode, setMode] = useState<"people" | "roles">("people");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [detail, setDetail] = useState<PersonPermDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadList = useCallback(async () => {
    try {
      setData(await get<NonNullable<typeof data>>("permissions"));
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر التحميل.");
    }
  }, []);

  const loadPerson = useCallback(async (id: string) => {
    try {
      setDetail(await get<PersonPermDetail>(`person-permissions&id=${encodeURIComponent(id)}`));
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر التحميل.");
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);
  useEffect(() => {
    if (selectedId) void loadPerson(selectedId);
  }, [selectedId, loadPerson]);

  const people = useMemo(() => {
    const q = normalizeSearch(query);
    return (data?.people || []).filter((p) => !q || normalizeSearch(`${p.fullName} ${p.university}`).includes(q)).slice(0, 50);
  }, [data, query]);

  const allowed = new Set((detail?.allow || []).map((a) => a.permission));
  const denied = new Set((detail?.deny || []).map((a) => a.permission));
  const has = (key: string) => allowed.has(key) && !denied.has(key);

  async function toggle(section: PermSection, on: boolean) {
    if (!detail) return;
    setBusy(true);
    setError("");
    setNotice("");
    const keys = section.permissions.map((p) => p.key);
    const base = { volunteerId: detail.person.id, university: null, sector: null, team: null, reason: "من صفحة الصلاحيات" };
    try {
      if (on) {
        for (const g of detail.grants.filter((g) => g.effect === "deny" && keys.includes(g.permission))) {
          await post({ action: "revoke-grant", grantId: g.id });
        }
        for (const k of keys.filter((k) => !allowed.has(k))) await post({ ...base, action: "grant", permission: k, effect: "allow" });
      } else {
        for (const g of detail.grants.filter((g) => g.effect === "allow" && keys.includes(g.permission))) {
          await post({ action: "revoke-grant", grantId: g.id });
        }
        const fresh = await get<PersonPermDetail>(`person-permissions&id=${encodeURIComponent(detail.person.id)}`);
        const still = new Set(fresh.allow.map((a) => a.permission));
        for (const k of keys.filter((k) => still.has(k))) await post({ ...base, action: "grant", permission: k, effect: "deny" });
      }
      setNotice("تم الحفظ.");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر الحفظ.");
    } finally {
      await loadPerson(detail.person.id);
      setBusy(false);
    }
  }

  async function toggleSuper(enabled: boolean) {
    if (!detail || !confirm(enabled ? "منح صلاحية أدمن المنصة؟" : "سحب صلاحية أدمن المنصة؟")) return;
    setBusy(true);
    try {
      await post({ action: "set-super-admin", volunteerId: detail.person.id, enabled });
      await loadPerson(detail.person.id);
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر الحفظ.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleRoleSection(roleId: string, sectionId: string, enabled: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await post<{ roleStates?: Record<string, boolean> }>({ action: "set-role-section", roleId, sectionId, enabled });
      if (res.roleStates) {
        setData((prev) => prev ? { ...prev, roleStates: { ...(prev.roleStates || {}), [roleId]: res.roleStates! } } : prev);
      }
      setNotice("تم حفظ صلاحية الدور.");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر الحفظ.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) return error ? <p className="team-error" role="alert">{error}</p> : <p className="team-loading"><Loader2 className="animate-spin" aria-hidden="true" /> جارٍ التحميل…</p>;

  const roles = data.roles || [];
  const selectedRole = roles.find((r) => r.id === selectedRoleId) || null;
  const roleState = selectedRole ? data.roleStates?.[selectedRole.id] || {} : {};

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={mode === "people" ? "team-button" : "team-button team-button-secondary"}
          onClick={() => { setMode("people"); setNotice(""); setError(""); }}
        >
          صلاحيات الأفراد
        </button>
        <button
          type="button"
          className={mode === "roles" ? "team-button" : "team-button team-button-secondary"}
          onClick={() => { setMode("roles"); setNotice(""); setError(""); }}
        >
          صلاحيات الأدوار
        </button>
      </div>
      {error && <p className="team-error" role="alert">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-800">{notice}</p>}
      {mode === "roles" ? (
        !selectedRole ? (
          <div className="platform-card space-y-3">
            <ul className="m-0 p-0 list-none divide-y divide-[#752026]/10">
              {roles.map((r) => (
                <li key={r.id}>
                  <button type="button" className="w-full text-right py-2.5 text-sm" onClick={() => { setNotice(""); setSelectedRoleId(r.id); }}>
                    {r.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="platform-card space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-base m-0">{selectedRole.title}</h2>
              <button type="button" className="text-sm underline" onClick={() => setSelectedRoleId("")}>رجوع</button>
            </div>
            <ul className="m-0 p-0 list-none divide-y divide-[#752026]/10">
              {data.sections.map((s) => (
                <li key={s.id}>
                  <label className="flex items-center gap-3 py-3 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(roleState[s.id])}
                      disabled={busy}
                      onChange={(e) => void toggleRoleSection(selectedRole.id, s.id, e.target.checked)}
                    />
                    {s.title}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : !detail || !selectedId ? (
        <div className="platform-card space-y-3">
          <input className="team-input w-full" placeholder="ابحث بالاسم أو الجامعة" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="m-0 p-0 list-none divide-y divide-[#752026]/10">
            {people.map((p) => (
              <li key={p.id}>
                <button type="button" className="w-full text-right py-2.5 text-sm" onClick={() => { setDetail(null); setNotice(""); setSelectedId(p.id); }}>
                  {p.fullName} <span className="text-gray-500">— {p.university}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="platform-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base m-0">{detail.person.fullName}</h2>
            <button type="button" className="text-sm underline" onClick={() => { setSelectedId(""); setDetail(null); }}>رجوع</button>
          </div>
          <p className="platform-muted m-0 text-sm">{detail.person.roles.map((r) => r.title).join("، ") || "بدون دور"}</p>
          <ul className="m-0 p-0 list-none divide-y divide-[#752026]/10">
            {data.sections.map((s) => {
              const on = s.permissions.every((p) => has(p.key));
              return (
                <li key={s.id}>
                  <label className="flex items-center gap-3 py-3 text-sm cursor-pointer">
                    <input type="checkbox" checked={on} disabled={busy} onChange={(e) => void toggle(s, e.target.checked)} />
                    {s.title}
                  </label>
                </li>
              );
            })}
          </ul>
          {isSuperAdmin && (
            <label className="flex items-center gap-3 pt-2 text-sm cursor-pointer border-t border-[#752026]/10">
              <input type="checkbox" checked={detail.person.isSuperAdmin} disabled={busy} onChange={(e) => void toggleSuper(e.target.checked)} />
              أدمن المنصة (صلاحية كاملة)
            </label>
          )}
        </div>
      )}
    </section>
  );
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
  { id: "permissions", label: "إدارة الصلاحيات", needs: "permissions", icon: KeyRound },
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
        title={tabs.find((t) => t.id === tab)?.label || "إدارة المنصة والصلاحيات"}
        description="إدارة الصلاحيات الفردية، تخصيص أقسام المنصة والموقع، ومتابعة سجل التغييرات."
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
      {tab === "permissions" && <PermissionsManager isSuperAdmin={Boolean(abilities.superAdmin)} />}
      {tab === "audit" && <Audit />}
      {tab === "settings" && <Settings />}
    </>
  );
}
