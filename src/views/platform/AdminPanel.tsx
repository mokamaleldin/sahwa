"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  Loader2,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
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
const KIND_BADGES: Record<string, { label: string; cls: string }> = {
  access: { label: "وصول", cls: "platform-chip-muted" },
  view: { label: "عرض", cls: "platform-chip-muted" },
  create: { label: "إضافة", cls: "platform-chip" },
  edit: { label: "تعديل", cls: "platform-chip" },
  delete: { label: "حذف", cls: "platform-chip-gold" },
  manage: { label: "إدارة كاملة", cls: "platform-chip-gold" },
};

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

const OVERVIEW_SECTIONS = [
  { title: "إدارة البرامج التفاعلية (رمضان)", desc: "إدارة برنامج رمضان، الحسابات الطلابية، المهام، البازل، المسابقات، وسجل النقاط.", href: "/team/programs" },
  { title: "إدارة المتطوعين والأعضاء", desc: "سجلات المتطوعين، الأدوار، الحسابات، والمسيرة التنظيمية.", href: "/team/volunteers" },
  { title: "دليل فريق صحوة والجامعات", desc: "استعراض الأعضاء والجامعات والفروع المسجلة.", href: "/team/people" },
  { title: "إدارة الأنشطة والفعاليات", desc: "متابعة الفعاليات الجامعية والمركزية ونشرها.", href: "/team/events" },
  { title: "إدارة العلاقات العامة", desc: "سجل الجهات والشركاء وتوزيع صلاحيات المتابعة.", href: "/team/relations" },
  { title: "إدارة البرامج والبحوث", desc: "بنك البرامج والأبحاث والمشاريع المركزية.", href: "/team/workspace/programs" },
  { title: "إدارة التوسع والتدريب", desc: "متابعة الجامعات المستهدفة وخطط التوسع.", href: "/team/workspace/expansion" },
  { title: "إدارة الإعلام", desc: "بنك القضايا والأفكار الإعلامية والاستوديو.", href: "/team/workspace/media-issues" },
  { title: "إدارة النماذج", desc: "منشئ النماذج العامة والداخلية، القوالب، والردود.", href: "/team/forms/manage" },
  { title: "إدارة الإنجازات", desc: "توثيق المساهمات والأوسمة والشهادات.", href: "/team/workspace/achievements" },
  { title: "الإدارة المالية", desc: "الطلبات المالية، السجل، والتفويضات.", href: "/team/finance" },
  { title: "المتابعة والمراجعة", desc: "الشكاوى والتظلمات وإنذارات المتطوعين.", href: "/team/workspace/complaints" },
  { title: "استوديو صحوة", desc: "تصميم البطاقات والملصقات الرسمية.", href: "/studio" },
];

function OverviewHub({ onNavigateTab }: { onNavigateTab: (tab: string) => void }) {
  return (
    <section>
      <div className="platform-card mb-6" style={{ background: "linear-gradient(135deg, #fffaf5 0%, #f6ede4 100%)", borderColor: "#d6ad6355" }}>
        <div className="platform-row">
          <div>
            <h2 className="font-heading text-lg text-brand-primary m-0 flex items-center gap-2">
              <ShieldCheck size={20} aria-hidden="true" />
              لوحة تحكم أدمن منصة صحوة
            </h2>
            <p className="platform-muted mt-1 m-0">
              وصول شامل إلى جميع أقسام المنصة، إدارة صلاحيات الأفراد، وتخصيص واجهة المنصة والموقع الرئيسي.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="team-button" onClick={() => onNavigateTab("permissions")}>
              <KeyRound size={16} aria-hidden="true" />
              إدارة الصلاحيات
            </button>
            <button type="button" className="team-button team-button-secondary" onClick={() => onNavigateTab("customize")}>
              <SlidersHorizontal size={16} aria-hidden="true" />
              تخصيص المنصة
            </button>
          </div>
        </div>
      </div>

      <div className="platform-grid platform-grid-3">
        {OVERVIEW_SECTIONS.map((s) => (
          <Link key={s.href} href={s.href} className="platform-card platform-tool-card">
            <h3 className="font-heading">{s.title}</h3>
            <p>{s.desc}</p>
            <span className="team-card-action">
              فتح القسم
              <ExternalLink size={15} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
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
    roles: { id: string; title: string; category: string; team: string }[];
    teams: { id: string; title: string }[];
  } | null>(null);
  const [query, setQuery] = useState("");
  const [university, setUniversity] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [detail, setDetail] = useState<PersonPermDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Inline grant editor state
  const [grantTarget, setGrantTarget] = useState<{ key: string; effect: "allow" | "deny" } | null>(null);
  const [grantReason, setGrantReason] = useState("");
  const [grantUniversity, setGrantUniversity] = useState("");
  const [grantSector, setGrantSector] = useState("");
  const [grantTeam, setGrantTeam] = useState("");

  const loadList = useCallback(async () => {
    try {
      const res = await get<NonNullable<typeof data>>("permissions");
      setData(res);
      setError("");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر تحميل قائمة الصلاحيات.");
    }
  }, []);

  const loadPerson = useCallback(async (id: string) => {
    if (!id) return;
    setDetailLoading(true);
    setError("");
    try {
      const res = await get<PersonPermDetail>(`person-permissions&id=${encodeURIComponent(id)}`);
      setDetail(res);
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر تحميل صلاحيات الشخص.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) void loadPerson(selectedId);
  }, [selectedId, loadPerson]);

  const universities = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.people.map((p) => p.university).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
  }, [data]);

  const filteredPeople = useMemo(() => {
    if (!data) return [];
    const q = normalizeSearch(query);
    return data.people.filter((p) => {
      if (university && p.university !== university) return false;
      if (statusFilter && p.status !== statusFilter) return false;
      if (roleFilter && !p.roles.some((r) => r.roleId === roleFilter)) return false;
      if (teamFilter && !p.roles.some((r) => r.team === teamFilter)) return false;
      if (q) {
        const hay = normalizeSearch([p.fullName, p.university, p.username, ...p.roles.map((r) => r.title)].join(" "));
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, query, university, statusFilter, roleFilter, teamFilter]);

  async function submitGrant() {
    if (!detail || !grantTarget) return;
    if (!grantReason.trim()) {
      setError("اكتب سبب منح الصلاحية أو منعها.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await post({
        action: "grant",
        volunteerId: detail.person.id,
        permission: grantTarget.key,
        effect: grantTarget.effect,
        university: grantUniversity || null,
        sector: grantSector || null,
        team: grantTeam || null,
        reason: grantReason.trim(),
      });
      setGrantTarget(null);
      setGrantReason("");
      setNotice(grantTarget.effect === "deny" ? "تم تطبيق المنع المخصص للصلاحية." : "تم منح الصلاحية المخصصة بنجاح.");
      await Promise.all([loadPerson(detail.person.id), loadList()]);
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر حفظ الصلاحية.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeGrant(grantId: string) {
    if (!detail) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await post({ action: "revoke-grant", grantId });
      setNotice("تم إلغاء الصلاحية المخصصة.");
      await Promise.all([loadPerson(detail.person.id), loadList()]);
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر إلغاء الصلاحية.");
    } finally {
      setBusy(false);
    }
  }

  async function restoreDefaults() {
    if (!detail) return;
    if (!confirm(`استعادة الصلاحيات الافتراضية لـ «${detail.person.fullName}» وإلغاء جميع الصلاحيات المخصصة؟`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await post({ action: "restore-defaults", volunteerId: detail.person.id });
      setNotice("تمت استعادة الصلاحيات الافتراضية بنجاح.");
      await Promise.all([loadPerson(detail.person.id), loadList()]);
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر استعادة الصلاحيات.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSuperAdmin(enabled: boolean) {
    if (!detail) return;
    const msg = enabled
      ? `منح صلاحية أدمن المنصة (Super Admin) لـ «${detail.person.fullName}»؟ سيتمكن من الوصول الكامل وإدارة الإعدادات والصلاحيات.`
      : `سحب صلاحية أدمن المنصة (Super Admin) من «${detail.person.fullName}»؟`;
    if (!confirm(msg)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await post({ action: "set-super-admin", volunteerId: detail.person.id, enabled });
      setNotice(enabled ? "تم منح صلاحية أدمن المنصة." : "تم سحب صلاحية أدمن المنصة.");
      await Promise.all([loadPerson(detail.person.id), loadList()]);
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر تحديث صلاحية أدمن المنصة.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return error ? (
      <p className="team-error" role="alert">{error}</p>
    ) : (
      <p className="team-loading"><Loader2 className="animate-spin" aria-hidden="true" /> جارٍ التحميل…</p>
    );
  }

  return (
    <section>
      {notice && <p className="team-success" role="status">{notice}</p>}
      {error && <p className="team-error mb-4" role="alert">{error}</p>}

      <div className="team-filter-panel mb-5">
        <div className="team-simple-filters team-volunteer-filters">
          <label className="team-search">
            <span className="sr-only">بحث بالاسم</span>
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بالاسم أو اسم المستخدم…"
              maxLength={80}
            />
          </label>
          <label className="team-field">
            <span>الجامعة</span>
            <select value={university} onChange={(e) => setUniversity(e.target.value)}>
              <option value="">كل الجامعات</option>
              {universities.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
          <label className="team-field">
            <span>الدور</span>
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">كل الأدوار</option>
              {data.roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select>
          </label>
          <label className="team-field">
            <span>الوحدة أو القسم</span>
            <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
              <option value="">كل الوحدات</option>
              {data.teams.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </label>
          <label className="team-field">
            <span>حالة العضوية</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">الكل</option>
              <option value="نشط">نشط</option>
              <option value="غير نشط">غير نشط</option>
              <option value="متوقف مؤقتًا">متوقف مؤقتًا</option>
            </select>
          </label>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[360px_1fr] items-start">
        <div className="platform-card" style={{ maxHeight: "72vh", overflowY: "auto" }}>
          <div className="platform-row mb-3">
            <h3 className="font-heading m-0 flex items-center gap-2">
              <Users size={17} aria-hidden="true" />
              الأعضاء ({filteredPeople.length.toLocaleString("ar-EG")})
            </h3>
          </div>
          {filteredPeople.length === 0 ? (
            <p className="platform-muted">لا يوجد أشخاص مطابقون للتصفية.</p>
          ) : (
            <div className="platform-list">
              {filteredPeople.map((p) => {
                const active = selectedId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(p.id);
                      setGrantTarget(null);
                      setNotice("");
                      setError("");
                    }}
                    className={`platform-item text-right w-full transition-colors ${active ? "border-[#752026] bg-[#7520260d]" : "hover:border-[#D6AD63]"}`}
                  >
                    <div className="platform-row">
                      <strong className="text-[#350E15] text-sm">{p.fullName}</strong>
                      <div className="flex gap-1">
                        {p.isSuperAdmin && <span className="platform-chip platform-chip-gold">أدمن المنصة</span>}
                        {p.customGrantsCount > 0 && (
                          <span className="platform-chip">{p.customGrantsCount.toLocaleString("ar-EG")} مخصصة</span>
                        )}
                      </div>
                    </div>
                    <p className="platform-muted text-xs mt-1">
                      {[p.university || "مركزي", p.roles.map((r) => r.title).join("، ") || "دون دور", p.status].join(" · ")}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="platform-card">
          {!selectedId ? (
            <p className="platform-empty">اختر شخصًا من القائمة لعرض صلاحياته وتعديلها.</p>
          ) : detailLoading || !detail ? (
            <p className="team-loading"><Loader2 className="animate-spin" aria-hidden="true" /> جارٍ تحميل الصلاحيات…</p>
          ) : (
            <div>
              <div className="platform-row pb-4 mb-4 border-b border-[var(--line)]">
                <div>
                  <h3 className="font-heading text-lg m-0 flex items-center gap-2">
                    {detail.person.fullName}
                    {detail.person.isSuperAdmin && (
                      <span className="platform-chip platform-chip-gold">
                        <ShieldCheck size={13} aria-hidden="true" /> أدمن المنصة
                      </span>
                    )}
                  </h3>
                  <p className="platform-muted mt-1 m-0">
                    {detail.person.university || "مركزي"} · {detail.person.status}
                    {detail.person.username ? ` · @${detail.person.username}` : " · بدون حساب دخول"}
                  </p>
                  {detail.person.roles.length > 0 && (
                    <div className="platform-chips mt-2">
                      {detail.person.roles.map((r) => (
                        <span key={r.id} className="platform-chip">{r.title} — {r.scope}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {isSuperAdmin && detail.person.accountId && (
                    <button
                      type="button"
                      className={`team-button ${detail.person.isSuperAdmin ? "team-button-danger" : "team-button-secondary"}`}
                      disabled={busy}
                      onClick={() => void toggleSuperAdmin(!detail.person.isSuperAdmin)}
                    >
                      <Shield size={15} aria-hidden="true" />
                      {detail.person.isSuperAdmin ? "سحب صلاحية أدمن المنصة" : "ترقية إلى أدمن المنصة"}
                    </button>
                  )}
                  {detail.grants.length > 0 && (
                    <button
                      type="button"
                      className="team-button team-button-secondary"
                      disabled={busy}
                      onClick={() => void restoreDefaults()}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      استعادة الصلاحيات الافتراضية
                    </button>
                  )}
                </div>
              </div>

              <div className="platform-chips mb-4">
                <span className="platform-chip platform-chip-muted">١. صلاحيات أساسية للجميع</span>
                <span className="platform-chip">٢. صلاحيات افتراضية من الدور</span>
                <span className="platform-chip platform-chip-gold">٣. صلاحيات مخصصة (منح / منع)</span>
              </div>

              {detail.grants.length > 0 && (
                <div className="mb-5 p-4 rounded-xl border border-[var(--line)] bg-[#fffaf5]">
                  <h4 className="font-heading text-sm text-brand-primary mb-2">الصلاحيات المخصصة النشطة ({detail.grants.length})</h4>
                  <div className="platform-list">
                    {detail.grants.map((g) => (
                      <div key={g.id} className="platform-row text-sm py-1 border-b border-[var(--line)] last:border-b-0">
                        <div>
                          <span className={`platform-chip ${g.effect === "deny" ? "platform-chip-gold" : ""}`}>
                            {g.effect === "deny" ? "منع" : "منح"}: {g.permission}
                          </span>
                          <span className="platform-muted mr-2">
                            {g.university || "كل الجامعات"} · {g.sector ? SECTOR_LABELS[g.sector] : "كلا القطاعين"} · السبب: {g.reason}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="team-text-button team-delete-action"
                          disabled={busy}
                          onClick={() => void revokeGrant(g.id)}
                        >
                          إلغاء
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-5">
                {data.sections.map((section) => (
                  <section key={section.id} className="border border-[var(--line)] rounded-2xl p-4 bg-[#fff6]">
                    <h4 className="font-heading text-base text-brand-primary mb-3">{section.title}</h4>
                    <div className="divide-y divide-[var(--line)]">
                      {section.permissions.map((perm) => {
                        const isSuper = detail.person.isSuperAdmin;
                        const hasAllow = isSuper || detail.allow.some((a) => a.permission === perm.key);
                        const hasDeny = detail.deny.some((d) => d.permission === perm.key);
                        const roleSrc = detail.roleSources[perm.key] || [];
                        const customGrants = detail.grants.filter((g) => g.permission === perm.key);
                        const kindMeta = KIND_BADGES[perm.kind] || KIND_BADGES.view;
                        const editingThis = grantTarget?.key === perm.key;

                        return (
                          <div key={perm.key} className="py-3">
                            <div className="platform-row">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`inline-flex items-center gap-1 text-sm font-medium ${hasAllow && !hasDeny ? "text-[#350E15]" : "text-[var(--text-muted)]"}`}>
                                  {hasAllow && !hasDeny ? (
                                    <Check size={15} className="text-[#41644b]" aria-hidden="true" />
                                  ) : hasDeny ? (
                                    <ShieldAlert size={15} className="text-[#8d2026]" aria-hidden="true" />
                                  ) : null}
                                  {perm.label}
                                </span>
                                <span className={`platform-chip ${kindMeta.cls}`}>{kindMeta.label}</span>
                                {perm.base && <span className="platform-chip platform-chip-muted">أساسي</span>}
                                {roleSrc.length > 0 && (
                                  <span className="platform-chip">من الدور: {roleSrc.join("، ")}</span>
                                )}
                                {customGrants.map((cg) => (
                                  <span key={cg.id} className="platform-chip platform-chip-gold">
                                    مخصص ({cg.effect === "deny" ? "منع" : "منح"})
                                  </span>
                                ))}
                              </div>

                              {!isSuper && (
                                <div className="flex flex-wrap gap-1">
                                  <button
                                    type="button"
                                    className="team-text-button"
                                    disabled={busy}
                                    onClick={() => {
                                      setGrantTarget({ key: perm.key, effect: "allow" });
                                      setGrantUniversity(detail.person.university || "");
                                      setGrantSector("");
                                      setGrantTeam("");
                                      setGrantReason("");
                                    }}
                                  >
                                    منح مخصص
                                  </button>
                                  {isSuperAdmin && (
                                    <button
                                      type="button"
                                      className="team-text-button team-delete-action"
                                      disabled={busy}
                                      onClick={() => {
                                        setGrantTarget({ key: perm.key, effect: "deny" });
                                        setGrantUniversity("");
                                        setGrantSector("");
                                        setGrantTeam("");
                                        setGrantReason("");
                                      }}
                                    >
                                      منع
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {editingThis && grantTarget && (
                              <div className="mt-3 p-3 rounded-xl border border-[var(--line)] bg-[var(--bg-base)]">
                                <p className="text-xs font-medium text-brand-primary mb-2">
                                  {grantTarget.effect === "deny" ? `منع صلاحية: ${perm.label}` : `منح صلاحية: ${perm.label}`}
                                </p>
                                <div className="team-simple-filters mb-3">
                                  <label className="team-field">
                                    <span>النطاق الجامعي</span>
                                    <select value={grantUniversity} onChange={(e) => setGrantUniversity(e.target.value)}>
                                      <option value="">كل الجامعات / مركزي</option>
                                      {universities.map((u) => <option key={u} value={u}>{u}</option>)}
                                    </select>
                                  </label>
                                  <label className="team-field">
                                    <span>القطاع</span>
                                    <select value={grantSector} onChange={(e) => setGrantSector(e.target.value)}>
                                      <option value="">كلا القطاعين</option>
                                      <option value="youth">الشباب</option>
                                      <option value="women">الطالبات</option>
                                    </select>
                                  </label>
                                  <label className="team-field">
                                    <span>الفريق (اختياري)</span>
                                    <select value={grantTeam} onChange={(e) => setGrantTeam(e.target.value)}>
                                      <option value="">كل الفرق</option>
                                      {data.teams.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                                    </select>
                                  </label>
                                </div>
                                <label className="team-field mb-3">
                                  <span>سبب التعديل *</span>
                                  <input
                                    value={grantReason}
                                    onChange={(e) => setGrantReason(e.target.value)}
                                    placeholder="مثال: تكليف مؤقت لمتابعة ملف العلاقات"
                                    maxLength={300}
                                  />
                                </label>
                                <div className="flex gap-2">
                                  <button type="button" className="team-button" disabled={busy} onClick={() => void submitGrant()}>
                                    {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                                    تأكيد
                                  </button>
                                  <button type="button" className="team-button team-button-secondary" disabled={busy} onClick={() => setGrantTarget(null)}>
                                    إلغاء
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

interface DashboardSectionConfig {
  id: string;
  title: string;
  visible: boolean;
  order: number;
  audience: string;
}
interface HomeVolunteerFormConfig {
  enabled: boolean;
  formSlug: string;
  eyebrow: string;
  title: string;
  description: string;
  buttonText: string;
  placement: string;
}

function PlatformCustomization() {
  const [sections, setSections] = useState<DashboardSectionConfig[]>([]);
  const [homeForm, setHomeForm] = useState<HomeVolunteerFormConfig | null>(null);
  const [publicForms, setPublicForms] = useState<{ id: string; slug: string; title: string; status: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    Promise.all([
      get<{ settings: { "dashboard.sections": DashboardSectionConfig[]; "public.homeVolunteerForm": HomeVolunteerFormConfig } }>("settings"),
      teamRequest<{ forms?: { id: string; slug: string; title: string; formType?: string; status?: string; active?: boolean }[] }>({}, "/api/forms?view=manage").catch(() => ({ forms: [] })),
    ])
      .then(([s, f]) => {
        const list = (s.settings["dashboard.sections"] || []).slice().sort((a, b) => a.order - b.order);
        setSections(list);
        setHomeForm(s.settings["public.homeVolunteerForm"]);
        setPublicForms(
          (f.forms || [])
            .filter((x) => x.formType === "public" && (x.status === "published" || x.active))
            .map((x) => ({ id: x.id, slug: x.slug, title: x.title, status: x.status || "published" })),
        );
      })
      .catch((r) => setError(r instanceof Error ? r.message : "تعذر تحميل إعدادات التخصيص."))
      .finally(() => setLoading(false));
  }, []);

  function moveSection(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const copy = sections.slice();
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setSections(copy.map((s, i) => ({ ...s, order: i + 1 })));
  }

  async function saveSections() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await post({ action: "settings", key: "dashboard.sections", value: sections });
      setNotice("تم حفظ ترتيب وظهور أقسام الصفحة الرئيسية للفريق.");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر الحفظ.");
    } finally {
      setBusy(false);
    }
  }

  async function saveHomeForm() {
    if (!homeForm) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await post({ action: "settings", key: "public.homeVolunteerForm", value: homeForm });
      setNotice("تم حفظ إعدادات ربط نموذج التطوع بالموقع الرئيسي.");
    } catch (r) {
      setError(r instanceof Error ? r.message : "تعذر الحفظ.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="team-loading"><Loader2 className="animate-spin" aria-hidden="true" /> جارٍ التحميل…</p>;
  }

  return (
    <div className="space-y-6">
      {notice && <p className="team-success" role="status">{notice}</p>}
      {error && <p className="team-error" role="alert">{error}</p>}

      <section className="platform-card">
        <div className="platform-row mb-4">
          <div>
            <h2 className="font-heading m-0">أقسام الصفحة الرئيسية للفريق (لوحتي)</h2>
            <p className="platform-muted m-0">تحكم في إظهار أو إخفاء الأقسام وترتيبها والجمهور المستهدف دون حذف أي بيانات.</p>
          </div>
          <button type="button" className="team-button" disabled={busy} onClick={() => void saveSections()}>
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
            حفظ الأقسام
          </button>
        </div>

        <div className="platform-list">
          {sections.map((s, idx) => (
            <div key={s.id} className="platform-item">
              <div className="platform-row">
                <div className="flex items-center gap-3">
                  <label className="platform-check">
                    <input
                      type="checkbox"
                      checked={s.visible}
                      onChange={(e) =>
                        setSections((prev) => prev.map((x) => (x.id === s.id ? { ...x, visible: e.target.checked } : x)))
                      }
                    />
                    <strong>{s.title}</strong>
                  </label>
                  <span className={`platform-chip ${s.visible ? "" : "platform-chip-muted"}`}>
                    {s.visible ? "ظاهر" : "مخفي"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="team-field" style={{ minWidth: 170 }}>
                    <span className="sr-only">الجمهور</span>
                    <select
                      value={s.audience}
                      onChange={(e) =>
                        setSections((prev) => prev.map((x) => (x.id === s.id ? { ...x, audience: e.target.value } : x)))
                      }
                    >
                      <option value="all">جميع الأعضاء</option>
                      <option value="leads">المسؤولون فقط</option>
                      <option value="volunteers">المتطوعون فقط</option>
                      <option value="university">الفرق الجامعية</option>
                      <option value="central">الفرق المركزية</option>
                    </select>
                  </label>
                  <button type="button" className="team-icon-button" aria-label="تحريك لأعلى" disabled={idx === 0} onClick={() => moveSection(idx, -1)}>
                    <ArrowUp size={16} />
                  </button>
                  <button type="button" className="team-icon-button" aria-label="تحريك لأسفل" disabled={idx === sections.length - 1} onClick={() => moveSection(idx, 1)}>
                    <ArrowDown size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {homeForm && (
        <section className="platform-card">
          <div className="platform-row mb-4">
            <div>
              <h2 className="font-heading m-0">نشر نموذج التطوع على الموقع الرئيسي</h2>
              <p className="platform-muted m-0">تحديد النموذج العام المرتبط بقسم «كن جزءًا من الأثر» في الصفحة الرئيسية للموقع.</p>
            </div>
            <button type="button" className="team-button" disabled={busy} onClick={() => void saveHomeForm()}>
              {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
              حفظ الإعدادات
            </button>
          </div>
          <div className="platform-form">
            <label className="platform-check">
              <input
                type="checkbox"
                checked={homeForm.enabled}
                onChange={(e) => setHomeForm({ ...homeForm, enabled: e.target.checked })}
              />
              إظهار قسم النموذج في الصفحة الرئيسية للموقع
            </label>
            <div className="team-form-grid">
              <label className="team-field">
                <span>النموذج العام المرتبط</span>
                <select
                  value={homeForm.formSlug}
                  onChange={(e) => setHomeForm({ ...homeForm, formSlug: e.target.value })}
                >
                  <option value="volunteer">فرصة للتطوع في صحوة (/forms/volunteer)</option>
                  {publicForms
                    .filter((f) => f.slug !== "volunteer")
                    .map((f) => (
                      <option key={f.id} value={f.slug}>
                        {f.title} (/forms/{f.slug})
                      </option>
                    ))}
                </select>
              </label>
              <label className="team-field">
                <span>موضع النشر في الصفحة الرئيسية</span>
                <select
                  value={homeForm.placement}
                  onChange={(e) => setHomeForm({ ...homeForm, placement: e.target.value })}
                >
                  <option value="bottom">أسفل الصفحة (الموضع الافتراضي)</option>
                  <option value="after-hero">بعد القسم التعريفي مباشرة</option>
                  <option value="after-vision">بعد قسم الرؤية</option>
                </select>
              </label>
              <label className="team-field">
                <span>العنوان العلوي</span>
                <input
                  value={homeForm.eyebrow}
                  onChange={(e) => setHomeForm({ ...homeForm, eyebrow: e.target.value })}
                  maxLength={80}
                />
              </label>
              <label className="team-field">
                <span>العنوان الرئيسي</span>
                <input
                  value={homeForm.title}
                  onChange={(e) => setHomeForm({ ...homeForm, title: e.target.value })}
                  maxLength={120}
                />
              </label>
              <label className="team-field team-field-full">
                <span>وصف مختصر</span>
                <input
                  value={homeForm.description}
                  onChange={(e) => setHomeForm({ ...homeForm, description: e.target.value })}
                  maxLength={300}
                />
              </label>
              <label className="team-field">
                <span>نص الزر</span>
                <input
                  value={homeForm.buttonText}
                  onChange={(e) => setHomeForm({ ...homeForm, buttonText: e.target.value })}
                  maxLength={80}
                />
              </label>
            </div>
          </div>
        </section>
      )}
    </div>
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
  { id: "overview", label: "لوحة التحكم", needs: "overview", icon: LayoutGrid },
  { id: "permissions", label: "إدارة الصلاحيات", needs: "permissions", icon: KeyRound },
  { id: "customize", label: "تخصيص المنصة", needs: "customize", icon: SlidersHorizontal },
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
      {tab === "overview" && <OverviewHub onNavigateTab={setTab} />}
      {tab === "permissions" && <PermissionsManager isSuperAdmin={Boolean(abilities.superAdmin)} />}
      {tab === "customize" && <PlatformCustomization />}
      {tab === "audit" && <Audit />}
      {tab === "settings" && <Settings />}
    </>
  );
}
