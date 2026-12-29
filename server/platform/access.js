// Central permission model: role defaults + scoped per-person overrides.
// Deny by default. A permission instance carries a scope
// {university, sector, team}; a null field means "any". A target matches an
// instance when every non-null scope field equals the target's field. Any
// matching deny override wins over every allow.
import { ASSIGNABLE_BY, CENTRAL, roleById } from "../../shared/platform-roles.js";

const PAGE_ACTIONS = {
  "volunteers.open": ["volunteers.view", "volunteers.create", "accounts.view"],
  "events.open": ["events.view", "events.create"],
  "relations.open": ["relations.view", "relations.create"],
  "inbox.open": ["forms.review"],
};

export const PERMISSIONS = [
  { key: "community.view", label: "عرض صفحة أهل صحوة", base: true },
  { key: "directory.view", label: "عرض دليل التعارف (فريق صحوة)", base: true },
  { key: "guide.view", label: "عرض دليل صحوة", base: true },
  { key: "forms.submit", label: "تقديم النماذج والاقتراحات", base: true },
  { key: "profile.edit", label: "تعديل الملف الشخصي", base: true },
  { key: "volunteers.open", label: "فتح صفحة إدارة الفريق" },
  { key: "events.open", label: "فتح صفحة الفعاليات" },
  { key: "relations.open", label: "فتح صفحة العلاقات" },
  { key: "inbox.open", label: "فتح صفحة الوارد" },
  { key: "volunteers.view", label: "عرض سجل المتطوعين (إدارة)" },
  { key: "volunteers.create", label: "إضافة سجل متطوع" },
  { key: "volunteers.edit", label: "تعديل بيانات متطوع" },
  { key: "volunteers.archive", label: "أرشفة سجل متطوع" },
  { key: "roles.assign", label: "إسناد الأدوار وإنهاؤها" },
  { key: "accounts.view", label: "عرض حالة الحسابات" },
  { key: "accounts.create", label: "إنشاء حساب دخول" },
  { key: "accounts.reset", label: "إعادة ضبط كلمة المرور" },
  { key: "accounts.suspend", label: "إيقاف الحساب وإعادة تفعيله" },
  { key: "permissions.manage", label: "إدارة الصلاحيات الإضافية" },
  { key: "permissions.delegate", label: "تفويض صلاحيات يملكها" },
  { key: "audit.view", label: "عرض سجل التغييرات الإدارية" },
  { key: "settings.manage", label: "إدارة إعدادات المنصة" },
  { key: "events.view", label: "عرض سجل الفعاليات", base: true },
  { key: "events.create", label: "إضافة فعالية" },
  { key: "events.edit", label: "تعديل فعالية" },
  { key: "events.manage", label: "تعديل جميع الفعاليات في النطاق" },
  { key: "relations.view", label: "قراءة سجل العلاقات" },
  { key: "relations.create", label: "إضافة علاقة" },
  { key: "relations.edit", label: "تعديل العلاقات المكلف بها" },
  { key: "relations.manage", label: "إدارة العلاقات وتوزيع صلاحياتها" },
  { key: "relations.delete", label: "حذف العلاقات" },
  { key: "events.delete", label: "حذف فعالية" },
  { key: "events.publish", label: "تحديد جمهور الفعالية داخليًا" },
  { key: "posts.publish", label: "نشر في أهل صحوة" },
  { key: "studio.use", label: "استخدام استوديو صحوة" },
  { key: "files.view", label: "الملفات الأساسية", hidden: true },
  { key: "forms.review", label: "متابعة الطلبات الواردة" },
  { key: "forms.manage", label: "إدارة تعريفات النماذج" },
  { key: "review.complaints", label: "الاطلاع على الشكاوى والتظلمات" },
  { key: "review.warnings", label: "متابعة إنذارات المتطوعين" },
  { key: "committee.view", label: "عرض سجل اللجنة" },
  { key: "committee.manage", label: "إدارة سجل اللجنة" },
  {key:"media.issues.view",label:"عرض بنك القضايا الإعلامية"},
  {key:"media.issues.participate",label:"المشاركة في بنك القضايا الإعلامية"},
  {key:"media.issues.manage",label:"إدارة بنك القضايا الإعلامية"},
  {key:"achievements.manage",label:"توثيق المساهمات وتقدير المتطوعين"},
  {key:"finance.view",label:"متابعة المالية"},
  {key:"finance.operate",label:"إدارة المالية"},
  {key:"finance.authorize",label:"اعتماد التفويض المالي"},
  {key:"programs.manage",label:"إدارة البرامج والمواسم"},
  {key:"programs.content",label:"إدارة محتوى البرامج (المهام والتحديات والمسابقات)"},
  {key:"programs.participants",label:"متابعة الطلاب المشاركين وربط الحسابات"},
  {key:"programs.competitions",label:"إدارة المنافسات والبطولات والمشاريع المجتمعية"},
  {key:"programs.points",label:"مراجعة وتصحيح سجل النقاط"},
  {key:"programs.settings",label:"إدارة إعدادات وظهور البرامج"}
];
export const PERMISSION_KEYS = new Set(PERMISSIONS.map((p) => p.key));
const BASE = PERMISSIONS.filter((p) => p.base).map((p) => p.key);
// Never delegated by anyone but a global administrator.
export const NON_DELEGABLE = new Set(["review.complaints", "review.warnings", "committee.view","committee.manage","permissions.manage", "permissions.delegate", "settings.manage", "forms.manage", "audit.view","finance.view","finance.operate","finance.authorize","media.issues.view","media.issues.participate","media.issues.manage","achievements.manage","programs.manage","programs.content","programs.participants","programs.competitions","programs.points","programs.settings"]);

const U = "@university";
const S = "@sector";
const scope = (university = null, sector = null, team = null) => ({ university, sector, team });

const managedTeam = ["volunteers.view", "volunteers.create", "volunteers.edit", "roles.assign", "accounts.view", "accounts.create"];
const activities = ["events.view", "events.create", "events.edit", "events.publish", "posts.publish"];
const rights = (keys, target) => keys.map((key) => [key, target]);
const studio = ["studio.use", scope()];
const central = scope(CENTRAL, S, "central-activities");
const internal = scope(U, S, "internal-activities");
const campus = scope(U, S);
const women = scope(null, "women");
const media = scope(CENTRAL, null, "media");
const localRelations = scope(U, null, "university-relations");
const centralRelations = scope(CENTRAL, null, "central-relations");
const relationsLead = (target) => [
  ...rights([...managedTeam, "relations.view", "relations.create", "relations.edit", "relations.manage", "relations.delete", "forms.review"], target), studio,
];

const reviewScope = scope(CENTRAL, null, "review");
const reviewRights = ["review.complaints", "review.warnings"];
const SUPER_ADMIN_ONLY_DEFAULTS = new Set(["permissions.manage", "permissions.delegate", "settings.manage"]);
const ROLE_DEFAULTS = {
  "review-member": rights(reviewRights, reviewScope),
  "review-lead": rights([...reviewRights, ...managedTeam], reviewScope),
  "programs-lead": [
    ...rights([...managedTeam, "forms.review", "committee.view", "committee.manage"], scope(CENTRAL, null, "programs")),
    ...rights(["programs.content", "programs.participants", "programs.competitions"], scope()),
  ],
  "programs-member": rights(["committee.view"], scope(CENTRAL, null, "programs")),
  "expansion-lead": rights([...managedTeam, "committee.view", "committee.manage"], scope(CENTRAL, null, "expansion")),
  "expansion-member": rights(["committee.view"], scope(CENTRAL, null, "expansion")),
  "sahwa-lead": PERMISSIONS.filter((p) => !p.base && p.key !== "forms.review" && p.key !== "finance.operate" && !SUPER_ADMIN_ONLY_DEFAULTS.has(p.key)).map((p) => [p.key, scope()]).concat([["forms.review", scope(CENTRAL, null, "leadership")]]),
  "women-sector-lead": [
    ...rights([...managedTeam, ...activities, "events.manage", "events.delete", "forms.review", "accounts.reset", "accounts.suspend"], women),
    studio,
  ],
  "university-youth-lead": [
    ...rights([...managedTeam, ...activities, "volunteers.archive", "events.manage", "events.delete", "forms.review", "accounts.reset", "accounts.suspend"], campus),
    studio,
  ],
  "internal-activities-lead": [
    ...rights([...managedTeam, "forms.review"], internal),
    ...rights(["events.view", "events.create", "events.publish", "posts.publish"], internal),
    ...rights(["events.edit", "events.manage", "events.delete"], campus),
    studio,
  ],
  "internal-activities-member": [],
  "central-activities-lead": [
    ...rights([...managedTeam, "forms.review"], central),
    ["volunteers.view", scope(null, S, "internal-activities")],
    ...rights(["events.view", "events.create", "events.publish", "posts.publish"], central),
    ...rights(["events.edit", "events.manage", "events.delete", "events.publish"], scope(null, S)),
    studio,
  ],
  "central-activities-member": [],
  "university-relations-lead": relationsLead(localRelations),
  "university-relations-member": [["relations.view", localRelations]],
  "central-relations-lead": [
    ...relationsLead(centralRelations),
    ...rights(["volunteers.view", "roles.assign", "accounts.view", "relations.view", "relations.manage", "relations.edit", "relations.delete"], scope(null, null, "university-relations")),
  ],
  "central-relations-member": [["relations.view", centralRelations]],
  "media-member": rights(["media.issues.view","media.issues.participate"],media),
  "media-lead": [...rights([...managedTeam, "forms.review","media.issues.view","media.issues.participate","media.issues.manage"], media), studio],
  "finance-lead": rights(["finance.view","finance.operate"],scope()),
};
ROLE_DEFAULTS["university-women-lead"] = ROLE_DEFAULTS["university-youth-lead"];

export function roleDefaults(roleId) {
  const defaults = ROLE_DEFAULTS[roleId] || [];
  const role = roleById(roleId);
  if (role?.level !== "lead" || role.readOnly || role.team === "review") return defaults;
  const target = scope(role.scope === "university" ? U : CENTRAL, role.sector === "none" ? null : S, role.team);
  const contributionTarget=roleId==="sahwa-lead"?scope():roleId==="women-sector-lead"?women:roleId.startsWith("university-")&&role.team==="university-team"?campus:target;
  const withAchievements=[...defaults,...rights(["achievements.manage"],contributionTarget)];
  if (COMMITTEES.includes(role.team)) return withAchievements;
  return defaults.some(([key])=>key==="events.create")?withAchievements:[...withAchievements,...rights(["events.create","events.edit","events.delete"],target)];
}

function fill(template, assignment) {
  const value = (field, token) => (template[field] === token ? assignment[field] ?? null : template[field]);
  return {
    university: value("university", U),
    sector: value("sector", S),
    team: template.team,
  };
}

const SECTION_BY_ID = new Map();

export function roleSectionStates(roleId, roleOverrides = {}) {
  const ov = roleOverrides?.[roleId] || {};
  const defKeys = new Set(roleDefaults(roleId).map(([k]) => k).concat(BASE));
  const out = {};
  for (const sec of PERMISSION_SECTIONS) {
    if (ov[sec.id] !== undefined) {
      out[sec.id] = Boolean(ov[sec.id]);
    } else {
      out[sec.id] = sec.permissions.some((p) => defKeys.has(p.key));
    }
  }
  return out;
}

// actor: { kind, isSuperAdmin, isTest, volunteerId, assignments: [{roleId, university, sector}], grants: [...] }
export function buildPermissions(actor, roleOverrides = actor?.roleOverrides || {}) {
  const allow = [];
  const deny = [];
  if (actor.kind === "student") {
    return { allow, deny };
  }
  if (actor.kind === "owner" || actor.isSuperAdmin === true) {
    const src = actor.kind === "owner" ? "owner" : "super_admin";
    for (const p of PERMISSIONS) allow.push({ permission: p.key, ...(p.key === "forms.review" ? scope(CENTRAL, null, "leadership") : scope()), source: src });
    return { allow, deny };
  }
  for (const key of BASE) allow.push({ permission: key, ...scope(), source: "base" });
  const active = actor.status === "نشط";
  for (const assignment of active ? actor.assignments || [] : []) {
    const role = roleById(assignment.roleId);
    if (!role || (role.scope === "university" && !assignment.university)
      || (role.sector === "required" && !["youth", "women"].includes(assignment.sector))
      || (["youth","women"].includes(role.sector) && assignment.sector !== role.sector)) continue;
    const ov = roleOverrides?.[assignment.roleId] || {};
    const suppressed = new Set();
    for (const [secId, enabled] of Object.entries(ov)) {
      if (enabled === false) {
        const sec = SECTION_BY_ID.get(secId);
        if (sec) for (const p of sec.permissions) suppressed.add(p.key);
      }
    }
    for (const [permission, template] of roleDefaults(assignment.roleId)) {
      if (!suppressed.has(permission)) {
        allow.push({ permission, ...fill(template, assignment), source: `role:${assignment.roleId}` });
      }
    }
    const roleScope = {
      university: role.scope === "university" ? (assignment.university ?? null) : null,
      sector: ["youth", "women"].includes(role.sector) ? role.sector : role.sector === "required" ? (assignment.sector ?? null) : null,
      team: role.team && role.team !== "university-team" && role.team !== "leadership" ? role.team : null,
    };
    for (const [secId, enabled] of Object.entries(ov)) {
      if (enabled !== true) continue;
      const sec = SECTION_BY_ID.get(secId);
      if (!sec) continue;
      for (const p of sec.permissions) {
        if (SUPER_ADMIN_ONLY_DEFAULTS.has(p.key) && role.id !== "sahwa-lead") continue;
        allow.push({ permission: p.key, ...roleScope, source: `role_override:${assignment.roleId}` });
      }
    }
  }
  for (const grant of actor.grants || []) {
    if (!PERMISSION_KEYS.has(grant.permission) || (!active && !BASE.includes(grant.permission))) continue;
    const entry = { permission: grant.permission, university: grant.university ?? null, sector: grant.sector ?? null, team: grant.team ?? null, source: `grant:${grant.id}` };
    (grant.effect === "deny" ? deny : allow).push(entry);
  }
  for (const [permission, actions] of Object.entries(PAGE_ACTIONS)) {
    for (const entry of allow.filter((a) => actions.includes(a.permission) &&
      !deny.some((d) => d.permission === a.permission && covers(d, a)))) {
      allow.push({ ...entry, permission });
    }
  }
  return { allow, deny };
}

export function scopeMatches(instance, target) {
  const targets = Array.isArray(target) ? target : [target];
  return targets.some((t) =>
    ["university", "sector", "team"].every((field) => instance[field] === null || instance[field] === undefined || instance[field] === (t?.[field] ?? null)),
  );
}

// Deny wins when it covers the target.
export function can(actor, permission, target = {}) {
  const { allow, deny } = actor.permissions;
  if (deny.some((d) => d.permission === permission && scopeMatches(d, target))) return false;
  return allow.some((a) => a.permission === permission && scopeMatches(a, target));
}

// Whether the actor holds the permission anywhere (for showing pages and tools).
export function canAny(actor, permission) {
  const { allow, deny } = actor.permissions;
  const allows = allow.filter((a) => a.permission === permission);
  if (!allows.length) return false;
  // A global deny removes the permission entirely.
  return !deny.some((d) => d.permission === permission && d.university === null && d.sector === null && d.team === null)
    && allows.some((a) => !deny.some((d) => d.permission === permission && covers(d, a)));
}

// Whether instance `outer` covers every target `inner` could match.
export function covers(outer, inner) {
  return ["university", "sector", "team"].every((field) => outer[field] === null || outer[field] === undefined || outer[field] === inner[field]);
}

// The allow instances of a permission that are not cancelled by a deny.
export function scopesFor(actor, permission) {
  return actor.permissions.allow.filter((a) => a.permission === permission && !actor.permissions.deny.some((d) => d.permission === permission && covers(d, a)));
}

// Keep creation tied to one actual appointment or grant, including for
// people who hold several roles. Identical destinations appear only once.
export function operationScopes(actor, permission) {
  const scopes = [];
  for (const a of scopesFor(actor, permission)) {
    const team = a.team || (a.source.startsWith("role:") ? roleById(a.source.slice(5))?.team : null) || null;
    const target = { university: a.university, sector: a.sector, team };
    if (can(actor, permission, target) && !scopes.some((s) => s.university === target.university && s.sector === target.sector && s.team === team)) scopes.push(target);
  }
  return scopes;
}

export function denied(actor, permission, target) {
  return actor.permissions.deny.some((d) => d.permission === permission && scopeMatches(d, target));
}

export function isSuperAdmin(actor) {
  return actor.kind === "owner" || actor.isSuperAdmin === true;
}

export function isAdministrativeHead(actor) {
  return isSuperAdmin(actor) || (actor.status === "نشط" && actor.assignments?.some((a) => a.roleId === "sahwa-lead"));
}

export function isGlobalAdmin(actor) {
  return isSuperAdmin(actor);
}

export function assignmentTarget(a) {
  return { university: a.university || CENTRAL, sector: a.sector || null, team: roleById(a.roleId)?.team || null };
}

// Candidate scopes under which an actor may assign or manage a volunteer's role.
// For central, sector-neutral member roles (e.g. `media-member`), campus and
// sector leads may also assign/manage them for volunteers in their own campus/sector.
export function assignmentManageTargets(assignment, person = null) {
  const base = assignmentTarget(assignment);
  const role = roleById(assignment.roleId);
  const personSector = person ? (person.sector ?? null) : null;
  const targets = [base];
  if (!base.sector && personSector) targets.push({ ...base, sector: personSector });
  if (person && role?.scope === "central" && role.sector === "none" && role.level === "member") {
    targets.push({ university: person.university || null, sector: personSector, team: role.team });
  }
  return targets;
}

export function mayAssignRole(actor, roleId, target) {
  if (isAdministrativeHead(actor)) return !target || can(actor, "roles.assign", target);
  return actor.assignments.some((a) => {
    if (!ASSIGNABLE_BY[a.roleId]?.includes(roleId)) return false;
    if (!target) return canAny(actor, "roles.assign");
    const own = roleById(a.roleId);
    return (own.scope !== "university" || a.university === target.university)
      && (!a.sector || a.sector === target.sector)
      && can(actor, "roles.assign", target);
  });
}

export function isProtectedLead(assignments) {
  return assignments.some((a) => a.roleId === "sahwa-lead");
}

export function mayManagePerson(actor, assignments, permission, person = null) {
  if (isProtectedLead(assignments) && !isSuperAdmin(actor)) return false;
  if (isAdministrativeHead(actor)) return true;
  const personSector = person ? (person.sector ?? null) : null;
  const coversAll = assignments.every((a) =>
    assignmentManageTargets(a, person).some(
      (target) => mayAssignRole(actor, a.roleId, target) && (!permission || can(actor, permission, target)),
    ),
  );
  if (coversAll) return true;
  // Campus and sector leads may edit basic records or create initial accounts
  // for non-higher volunteers belonging to their campus/sector (for example,
  // a campus student who also works with central Media), while never managing
  // higher officials or people assigned to another university.
  if (person && (permission === "volunteers.edit" || permission === "accounts.create" || !permission)) {
    const base = { university: person.university || null, sector: personSector, team: null };
    const effective = permission || "volunteers.edit";
    if (!can(actor, effective, base)) return false;
    const hasHigherLead = assignments.some((a) => {
      const role = roleById(a.roleId);
      if (role?.level !== "lead") return false;
      const target = { ...assignmentTarget(a), sector: a.sector || personSector || null };
      return !mayAssignRole(actor, a.roleId, target);
    });
    if (hasHigherLead) return false;
    const actorUniversities = new Set(
      actor.assignments.filter((a) => roleById(a.roleId)?.scope === "university" && a.university).map((a) => a.university),
    );
    if (actorUniversities.size > 0 && assignments.some((a) => a.university && !actorUniversities.has(a.university))) return false;
    return true;
  }
  return false;
}

// Archival removes the entire volunteer record from active work, so a campus
// lead must manage all active/scheduled assignments, not merely see the person.
export function mayArchiveVolunteer(actor, person, assignments) {
  if (person.id === actor.volunteerId || isProtectedLead(assignments)) return false;
  const targets = volunteerTargets(person, assignments);
  if (!can(actor, "volunteers.archive", targets)) return false;
  if (isAdministrativeHead(actor)) return true;
  const base = targets[0];
  if (!can(actor, "volunteers.archive", base)) {
    // Retain explicit team-scoped archival grants; campus defaults alone
    // must not archive a person whose home campus lies outside their scope.
    const granted = scopesFor(actor, "volunteers.archive").some(a => a.source.startsWith("grant:") && scopeMatches(a, targets));
    if (!granted) return false;
  }
  return mayManagePerson(actor, assignments, "volunteers.archive", person);
}

// Scope targets of a volunteer: always keep the person's campus/sector base
// alongside each active assignment, so university and sector leads always see
// every volunteer in their campus/sector even when the volunteer serves on a
// central team (e.g. Media) or a sector-neutral team (e.g. Relations).
export function volunteerTargets(volunteer, assignments = []) {
  const base = { university: volunteer.university || null, sector: volunteer.sector || null, team: null };
  const roleTargets = assignments.map((a) => ({ ...assignmentTarget(a), sector: a.sector || volunteer.sector || null }));
  return [base, ...roleTargets];
}

export function eventTarget(event) {
  return { university: event.university || CENTRAL, sector: event.sector || null, team: event.team || null };
}

export const ADMIN_PERMISSIONS = ["accounts.view", "permissions.manage", "permissions.delegate", "audit.view", "settings.manage", "forms.manage"];

export const PERMISSION_SECTIONS = [
  {
    id: "general",
    title: "الصفحات العامة ومساحة التعارف",
    permissions: [
      { key: "community.view", kind: "view" },
      { key: "directory.view", kind: "view" },
      { key: "guide.view", kind: "view" },
      { key: "profile.edit", kind: "edit" },
    ],
  },
  {
    id: "volunteers",
    title: "إدارة المتطوعين والأعضاء والحسابات",
    permissions: [
      { key: "volunteers.open", kind: "access" },
      { key: "volunteers.view", kind: "view" },
      { key: "volunteers.create", kind: "create" },
      { key: "volunteers.edit", kind: "edit" },
      { key: "volunteers.archive", kind: "delete" },
      { key: "roles.assign", kind: "manage" },
      { key: "accounts.view", kind: "view" },
      { key: "accounts.create", kind: "create" },
      { key: "accounts.reset", kind: "edit" },
      { key: "accounts.suspend", kind: "manage" },
    ],
  },
  {
    id: "events",
    title: "إدارة الأنشطة والفعاليات",
    permissions: [
      { key: "events.open", kind: "access" },
      { key: "events.view", kind: "view" },
      { key: "events.create", kind: "create" },
      { key: "events.edit", kind: "edit" },
      { key: "events.manage", kind: "manage" },
      { key: "events.delete", kind: "delete" },
      { key: "events.publish", kind: "manage" },
    ],
  },
  {
    id: "relations",
    title: "إدارة العلاقات العامة",
    permissions: [
      { key: "relations.open", kind: "access" },
      { key: "relations.view", kind: "view" },
      { key: "relations.create", kind: "create" },
      { key: "relations.edit", kind: "edit" },
      { key: "relations.manage", kind: "manage" },
      { key: "relations.delete", kind: "delete" },
    ],
  },
  {
    id: "committees",
    title: "البرامج والبحوث والتوسع والتدريب",
    permissions: [
      { key: "committee.view", kind: "view" },
      { key: "committee.manage", kind: "manage" },
    ],
  },
  {
    id: "media",
    title: "الإعلام والنشر والاستوديو",
    permissions: [
      { key: "media.issues.view", kind: "view" },
      { key: "media.issues.participate", kind: "create" },
      { key: "media.issues.manage", kind: "manage" },
      { key: "posts.publish", kind: "create" },
      { key: "studio.use", kind: "access" },
    ],
  },
  {
    id: "forms",
    title: "إدارة النماذج والطلبات",
    permissions: [
      { key: "forms.submit", kind: "create" },
      { key: "inbox.open", kind: "access" },
      { key: "forms.review", kind: "view" },
      { key: "forms.manage", kind: "manage" },
    ],
  },
  {
    id: "achievements",
    title: "إدارة الإنجازات والتقدير",
    permissions: [
      { key: "achievements.manage", kind: "manage" },
    ],
  },
  {
    id: "finance",
    title: "الإدارة المالية",
    permissions: [
      { key: "finance.view", kind: "view" },
      { key: "finance.operate", kind: "manage" },
      { key: "finance.authorize", kind: "manage" },
    ],
  },
  {
    id: "review",
    title: "المتابعة والمراجعة والتظلمات",
    permissions: [
      { key: "review.complaints", kind: "view" },
      { key: "review.warnings", kind: "manage" },
    ],
  },
  {
    id: "platform",
    title: "إعدادات المنصة والصلاحيات",
    permissions: [
      { key: "permissions.manage", kind: "manage" },
      { key: "permissions.delegate", kind: "manage" },
      { key: "audit.view", kind: "view" },
      { key: "settings.manage", kind: "manage" },
    ],
  },
];
for (const sec of PERMISSION_SECTIONS) SECTION_BY_ID.set(sec.id, sec);

// The internal media bank is not a general delegated workspace. Actual appointments are required.
export function mediaIssueAccess(actor){
 const none={view:false,participate:false,manage:false};
 const general=isAdministrativeHead(actor);
 if(!general&&(actor.kind!=="account"||actor.status!=="نشط"||!actor.assignments.some(a=>["media-lead","media-member"].includes(a.roleId))))return none;
 const target={university:CENTRAL,sector:null,team:"media"};
 const view=can(actor,"media.issues.view",target);
 return {view,participate:view&&can(actor,"media.issues.participate",target)&&!actor.preview,manage:view&&(general||actor.assignments.some(a=>a.roleId==="media-lead"))&&can(actor,"media.issues.manage",target)};
}

export const COMMITTEES = ["programs", "expansion"];

export function committeeAccess(actor, team) {
  const admin = isAdministrativeHead(actor);
  const appointed = level => actor.assignments.some(a => a.roleId === team + "-" + level);
  const target = scope(CENTRAL, null, team);
  const hasExplicitGrant = scopesFor(actor, "committee.view").some(a => a.source.startsWith("grant:") && scopeMatches(a, target));
  const view = COMMITTEES.includes(team) && can(actor, "committee.view", target)
    && (admin || (actor.status === "نشط" && (appointed("lead") || appointed("member") || hasExplicitGrant)));
  return { view, manage: view && !actor.preview && (admin || appointed("lead") || scopesFor(actor, "committee.manage").some(a => a.source.startsWith("grant:") && scopeMatches(a, target))) && can(actor, "committee.manage", target) };
}

// A preview or permission grant never substitutes for a council appointment.
// Anyone holding both positions keeps the general lead's restrictions.
export function reviewAccess(actor) {
  const assigned = role => actor.assignments.some(a => a.roleId === role);
  const general = actor.kind === "owner" || assigned("sahwa-lead");
  const eligible = !actor.preview && (actor.kind === "owner" ||
    (actor.kind === "account" && actor.status === "نشط" && (general || assigned("review-lead") || assigned("review-member"))));
  return {
    general,
    complaints: eligible && can(actor, "review.complaints", reviewScope),
    warnings: eligible && can(actor, "review.warnings", reviewScope),
  };
}
