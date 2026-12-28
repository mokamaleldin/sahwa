import { createHash } from "node:crypto";
import { TeamError, UUID } from "./team-data.js";
import { json, readInput, errorResponse } from "./http.js";
import { requireActor, forbidden } from "./platform/session.js";
import { can, canAny, isGlobalAdmin } from "./platform/access.js";
import { FINANCE_FORM_SLUG, FINANCE_CORE_FIELDS, FINANCE_CORE_IDS } from "../shared/finance-form.js";
import { financeUnits, requestUnits } from "./platform/finance-policy.js";
import { validateAttachment } from "./platform/attachments.js";
import {
  retired,
  formOpenNow,
  formVisibleTo,
  mayReview,
  mayViewFormResponses,
  recipientMatches,
  validateAudience,
  validateTargets,
  routeTargets,
} from "./platform/form-policy.js";
import { PLATFORM_ROLES, roleById, roleTitle } from "../shared/platform-roles.js";
import { UNIVERSITIES } from "../shared/team-options.js";

const FIELD_TYPES = [
  "short_text",
  "long_text",
  "select",
  "dropdown",
  "multi_select",
  "number",
  "phone",
  "email",
  "date",
  "url",
  "file",
  "section",
  "info_text",
];
const CHOICE_TYPES = ["select", "dropdown", "multi_select"];
const DISPLAY_ONLY_TYPES = new Set(["section", "info_text"]);
const STATUSES = { new: "جديد", reviewing: "قيد المراجعة", accepted: "مقبول", postponed: "مؤجل", rejected: "مرفوض", closed: "مغلق" };
export const APPLICATION_STATUSES = {
  new: "جديد",
  reviewing: "قيد المراجعة",
  contacted: "تم التواصل معه",
  accepted: "مقبول",
  declined: "معتذر عنه",
};
const FORM_STATUSES = new Set(["draft", "published", "closed", "archived"]);
const ROUTE_ROLES = [
  "internal-activities-lead",
  "central-activities-lead",
  "university-relations-lead",
  "central-relations-lead",
  "media-lead",
  "programs-lead",
  "university-youth-lead",
  "university-women-lead",
  "women-sector-lead",
  "sahwa-lead",
];

function inboxScopeLabel(actor) {
  if (isGlobalAdmin(actor)) return "الطلبات الموجهة إلى نطاق صلاحياتك";
  const parts = actor.assignments
    .filter((a) => ROUTE_ROLES.includes(a.roleId) || a.roleId === "review-lead")
    .map((a) => {
      const title = roleTitle(a.roleId, a.sector);
      return a.university ? `${title} — ${a.university}` : title;
    });
  if (parts.length) return `صندوق: ${[...new Set(parts)].join(" · ")}`;
  return "الطلبات الموجهة إلى نطاق صلاحياتك";
}

export async function resolveDynamicOptions(platformStore) {
  const people = await platformStore.people(false);
  const fromDb = people.map((p) => p.university).filter(Boolean);
  const merged = [...new Set([...UNIVERSITIES, ...fromDb])].sort((a, b) => a.localeCompare(b, "ar"));
  return {
    universities: [...merged, "أخرى / غير مدرجة"],
    branches: [...merged, "مركزي / عام"],
  };
}

export function hydrateFields(fields, dynamicOptions) {
  if (!Array.isArray(fields)) return [];
  return fields.map((f) => {
    if (f.dynamicSource === "universities" && dynamicOptions?.universities) {
      return { ...f, options: [...new Set([...dynamicOptions.universities, ...(f.options || [])])] };
    }
    if (f.dynamicSource === "branches" && dynamicOptions?.branches) {
      return { ...f, options: [...new Set([...dynamicOptions.branches, ...(f.options || [])])] };
    }
    return f;
  });
}

// Where a submission goes is computed on the server from the submitter's
// own record and assignments; the browser never chooses the receiving person.
export function routeFor(form, actor, answers) {
  const routing = form.routing || {};
  let roleId;
  if (routing.by === "fixed") roleId = routing.role;
  else if (routing.by === "scope") roleId = answers[routing.field || "scope"] === "مركزي" ? routing.central : routing.university;
  const role = roleById(roleId);
  if (!role) throw new TeamError("هذا النموذج غير مهيأ للتوجيه بعد.", 409);
  const sector = role.sector === "required" ? actor.sector : role.sector === "youth" || role.sector === "women" ? role.sector : null;
  const university = role.scope === "university" ? actor.university || null : null;
  if (role.scope === "university" && !university) throw new TeamError("لا توجد جامعة مسجلة لك لتوجيه الطلب. اختر النطاق المركزي أو تواصل مع مسؤولك.");
  return { roleId: role.id, university, sector };
}

export function validateAnswers(form, input, dynamicOptions = null) {
  const answers = {};
  const fields = hydrateFields(form.fields, dynamicOptions);
  for (const field of fields) {
    if (DISPLAY_ONLY_TYPES.has(field.type)) continue;
    const raw = input?.[field.id];
    if (field.type === "file") {
      const value = validateAttachment(raw, field.label);
      if (field.required && !value) throw new TeamError("أكمل حقل " + field.label);
      answers[field.id] = value;
      continue;
    }
    if (field.type === "multi_select") {
      const values = Array.isArray(raw) ? [...new Set(raw)] : [];
      if (values.some((v) => !(field.options || []).includes(v)) || (field.required && !values.length))
        throw new TeamError("اختر قيمة صحيحة في " + field.label);
      answers[field.id] = values;
      continue;
    }
    const value = typeof raw === "string" ? raw.trim() : "";
    const max = field.type === "long_text" ? 3000 : 300;
    if (value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))
      throw new TeamError(`راجع حقل ${field.label}.`);
    if (field.required && !value) throw new TeamError(`أكمل حقل ${field.label}.`);
    if (value && (field.type === "select" || field.type === "dropdown") && !(field.options || []).includes(value))
      throw new TeamError(`اختر قيمة صحيحة في ${field.label}.`);
    if (value && field.type === "number") {
      if (!/^-?\d+(\.\d+)?$/.test(value) || !Number.isFinite(Number(value)))
        throw new TeamError("أدخل رقمًا صحيحًا في " + field.label);
      const num = Number(value);
      if (field.validation?.min !== undefined && field.validation?.min !== "" && num < Number(field.validation.min))
        throw new TeamError(`القيمة في ${field.label} يجب ألا تقل عن ${field.validation.min}.`);
      if (field.validation?.max !== undefined && field.validation?.max !== "" && num > Number(field.validation.max))
        throw new TeamError(`القيمة في ${field.label} يجب ألا تزيد عن ${field.validation.max}.`);
    }
    if (value && field.type === "phone" && !/^[+\d][\d\s()-]{6,22}$/.test(value))
      throw new TeamError(`أدخل رقم هاتف صحيحًا في ${field.label}.`);
    if (value && field.type === "email" && (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(value) || value.length > 254))
      throw new TeamError(`أدخل بريدًا إلكترونيًا صحيحًا في ${field.label}.`);
    if (
      value &&
      field.type === "date" &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)
    )
      throw new TeamError("أدخل تاريخًا صحيحًا في " + field.label);
    if (value && field.type === "url") {
      let ok = false;
      try {
        ok = ["https:", "http:"].includes(new URL(value).protocol);
      } catch {
        ok = false;
      }
      if (!ok) throw new TeamError(`أدخل رابطًا صحيحًا في ${field.label}.`);
    }
    if (value && (field.type === "short_text" || field.type === "long_text")) {
      if (field.validation?.minLength && value.length < Number(field.validation.minLength))
        throw new TeamError(`النص في ${field.label} قصير جدًا.`);
      if (field.validation?.maxLength && value.length > Number(field.validation.maxLength))
        throw new TeamError(`النص في ${field.label} أطول من الحد المسموح.`);
    }
    answers[field.id] = value;
  }
  return answers;
}

function validateDefinition(input) {
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 120) : "";
  if (!title) throw new TeamError("أدخل عنوان النموذج.");
  const description = typeof input.description === "string" ? input.description.trim().slice(0, 600) : "";
  if (!Array.isArray(input.fields) || !input.fields.length || input.fields.length > 50)
    throw new TeamError("أضف حقلًا واحدًا على الأقل (50 حقلًا كحد أقصى).");
  const ids = new Set();
  const fields = input.fields.map((field, index) => {
    const label = typeof field?.label === "string" ? field.label.trim().slice(0, 120) : "";
    if (!label) throw new TeamError(`أدخل اسم الحقل رقم ${index + 1}.`);
    if (!FIELD_TYPES.includes(field.type)) throw new TeamError(`نوع الحقل «${label}» غير مدعوم.`);
    let id = typeof field.id === "string" && /^[a-z][a-z0-9_]{0,30}$/.test(field.id) ? field.id : `f${index + 1}`;
    while (ids.has(id)) id = `${id}_`;
    ids.add(id);
    const options = CHOICE_TYPES.includes(field.type)
      ? (Array.isArray(field.options) ? field.options : []).map((o) => String(o).trim().slice(0, 80)).filter(Boolean).slice(0, 40)
      : undefined;
    if (CHOICE_TYPES.includes(field.type) && !field.dynamicSource && !options.length)
      throw new TeamError(`أضف خيارات للحقل «${label}».`);
    const dynamicSource = ["universities", "branches"].includes(field.dynamicSource) ? field.dynamicSource : undefined;
    const validation = field.validation && typeof field.validation === "object"
      ? {
          ...(field.validation.minLength ? { minLength: Number(field.validation.minLength) } : {}),
          ...(field.validation.maxLength ? { maxLength: Number(field.validation.maxLength) } : {}),
          ...(field.validation.min !== undefined && field.validation.min !== "" ? { min: Number(field.validation.min) } : {}),
          ...(field.validation.max !== undefined && field.validation.max !== "" ? { max: Number(field.validation.max) } : {}),
        }
      : undefined;
    return {
      id,
      label,
      description: typeof field.description === "string" ? field.description.trim().slice(0, 300) : "",
      type: field.type,
      required: DISPLAY_ONLY_TYPES.has(field.type) ? false : field.required === true,
      ...(options ? { options } : {}),
      ...(dynamicSource ? { dynamicSource } : {}),
      ...(validation && Object.keys(validation).length ? { validation } : {}),
    };
  });
  const formType = input.formType === "public" ? "public" : "internal";
  const status = FORM_STATUSES.has(input.status) ? input.status : input.active === true ? "published" : "draft";
  const opensAt = input.opensAt ? new Date(String(input.opensAt)).toISOString() : null;
  const closesAt = input.closesAt ? new Date(String(input.closesAt)).toISOString() : null;
  if (opensAt && closesAt && new Date(opensAt) > new Date(closesAt))
    throw new TeamError("تاريخ إغلاق النموذج يجب أن يكون بعد تاريخ فتحه.");
  const responseViewers = Array.isArray(input.responseViewers)
    ? [...new Set(input.responseViewers.map((v) => String(v).trim()).filter(Boolean))].slice(0, 50)
    : [];
  return {
    title,
    description,
    fields,
    audience: validateAudience(input.audience),
    active: status === "published",
    status,
    formType,
    logoUrl: typeof input.logoUrl === "string" ? input.logoUrl.trim().slice(0, 500) : "",
    successMessage:
      typeof input.successMessage === "string" && input.successMessage.trim()
        ? input.successMessage.trim().slice(0, 600)
        : "تم استلام ردك بنجاح، شكرًا لمشاركتك.",
    privacyNotice: typeof input.privacyNotice === "string" ? input.privacyNotice.trim().slice(0, 600) : "",
    opensAt,
    closesAt,
    isTemplate: Boolean(input.isTemplate),
    templateCategory: typeof input.templateCategory === "string" ? input.templateCategory.trim().slice(0, 64) : "",
    responseViewers,
    sortOrder: Number.isSafeInteger(input.sortOrder) ? input.sortOrder : 100,
  };
}

function validateRouting(input, fields) {
  if (input?.by === "recipients") return { by: "recipients", targets: validateTargets(input.targets), version: 2 };
  if (input?.by === "conditional") {
    const field = fields.find((f) => f.id === input.field && (f.type === "select" || f.type === "dropdown") && f.required);
    if (!field || !input.cases) throw new TeamError("اختر حقل اختيار إجباري للتوجيه.");
    return { by: "conditional", field: field.id, cases: Object.fromEntries(field.options.map((o) => [o, validateTargets(input.cases[o])])), version: 2 };
  }
  if (input?.by === "fixed" && roleById(input.role)) return { by: "fixed", role: input.role, version: 2 };
  if (input?.by === "scope" && roleById(input.university)?.scope === "university" && roleById(input.central)?.scope === "central") {
    const scopeField = fields.find((f) => f.id === "scope" && f.type === "select");
    if (!scopeField || !scopeField.required || !["جامعي", "مركزي"].every((o) => scopeField.options.includes(o)))
      throw new TeamError("التوجيه بحسب النطاق يحتاج حقل اختيار باسم scope وخياري «جامعي» و«مركزي».");
    return { by: "scope", university: input.university, central: input.central, version: 2 };
  }
  throw new TeamError("اختر جهة استقبال من القائمة المعتمدة.");
}

export function createFormsHandler(teamStore, platformStore, financeStore = null) {
  const stores = { teamStore, platformStore };
  return async (request) => {
    try {
      const actor = await requireActor(request, stores);
      const url = new URL(request.url);
      const view = url.searchParams.get("view") || "mine";
      if (request.method === "GET") {
        const forms = await platformStore.forms();
        if (view === "manage") {
          const canManage = canAny(actor, "forms.manage");
          const viewable = forms.filter((f) => !retired(f) && (canManage || mayViewFormResponses(actor, f)));
          if (!canManage && !viewable.length) throw forbidden();
          const [counts, people] = await Promise.all([
            platformStore.formResponseCounts(actor.isTest),
            platformStore.people(actor.isTest),
          ]);
          const universities = [...new Set([...UNIVERSITIES, ...people.map((p) => p.university).filter(Boolean)])].sort((a, b) =>
            a.localeCompare(b, "ar"),
          );
          return json({
            canManage,
            forms: viewable.map((f) => ({ ...f, responseCount: counts[f.id] || 0 })),
            routeRoles: PLATFORM_ROLES.map((r) => ({ id: r.id, title: r.title, scope: r.scope, team: r.team, category: r.category, level: r.level })),
            people: people.map((p) => ({ id: p.id, fullName: p.fullName, university: p.university, sector: p.sector, roles: [] })),
            universities,
          });
        }
        if (view === "responses") {
          const formId = url.searchParams.get("formId") || "";
          if (!UUID.test(formId)) throw new TeamError("اختر نموذجًا صحيحًا.");
          const form = await platformStore.form(formId);
          if (!form || retired(form)) throw new TeamError("النموذج غير موجود.", 404);
          if (!canAny(actor, "forms.manage") && !mayViewFormResponses(actor, form)) throw forbidden();
          const submissions = await platformStore.submissionsForForm(form.id, actor.isTest);
          return json({
            form,
            submissions: submissions.map((s) => ({
              ...s,
              statusLabel: STATUSES[s.status] || s.status,
              applicationStatusLabel: s.applicationStatus ? APPLICATION_STATUSES[s.applicationStatus] || s.applicationStatus : null,
            })),
            statuses: STATUSES,
            applicationStatuses: APPLICATION_STATUSES,
          });
        }
        if (view === "inbox") {
          if (!actor.formInbox) throw forbidden();
          const researchLead = recipientMatches(actor, { roleId: "programs-lead" });
          const submissions = (await platformStore.routedSubmissions(actor)).filter((s) => mayReview(actor, s));
          return json({
            submissions: submissions.map(({ researchNotes, ...s }) => ({
              ...s,
              routeTitle: roleTitle(s.routeRole, s.routeSector),
              statusLabel: STATUSES[s.status],
              ...(researchLead && researchNotes != null ? { researchNotes } : {}),
            })),
            statuses: STATUSES,
            scopeLabel: inboxScopeLabel(actor),
          });
        }
        if (!canAny(actor, "forms.submit")) throw forbidden();
        const financeDef = forms.find((f) => f.slug === FINANCE_FORM_SLUG);
        let finance = null;
        if (financeStore && ["account", "owner"].includes(actor.kind)) {
          const { state } = await financeStore.load(actor.isTest);
          const units = financeUnits(await platformStore.people(actor.isTest), state.projects);
          const own = state.requests.filter((r) => r.requester.accountId === (actor.accountId || actor.id));
          const available = Boolean(financeDef?.active && requestUnits(actor, state, units).length);
          if (available || own.length) finance = { available, description: financeDef?.description || "", count: own.length };
        }
        const visibleForms = forms
          .filter((f) => f.slug !== FINANCE_FORM_SLUG && !f.isTemplate && formVisibleTo(f, actor))
          .map(({ routing: _r, ...f }) => f);
        const pendingForms = [];
        if (actor.kind !== "account") return json({ forms: visibleForms, pending: pendingForms, finance, submissions: [], statuses: STATUSES });
        const mine = (await platformStore.submissionsBy(actor.volunteerId)).filter(
          (s) => !s.form?.confidential && !forms.find((f) => f.id === s.formId)?.confidential,
        );
        return json({
          forms: visibleForms,
          pending: pendingForms,
          finance,
          submissions: mine.map((s) => ({
            id: s.id,
            title: s.form?.title,
            status: s.status,
            statusLabel: STATUSES[s.status],
            response: s.response,
            respondedBy: s.respondedBy,
            routeTitle: roleTitle(s.routeRole, s.routeSector),
            createdAt: s.createdAt,
          })),
          statuses: STATUSES,
        });
      }

      const input = await readInput(request, 1800 * 1024);
      if (request.method === "DELETE") {
        if (input.target === "inbox") {
          if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر طلبًا صحيحًا.");
          const submission = await platformStore.submission(input.id);
          if (!submission || submission.isTest !== actor.isTest || !mayReview(actor, submission) || retired(await platformStore.form(submission.formId)) || submission.archivedFromInboxAt || submission.directRelation)
            throw forbidden();
          await platformStore.archiveSubmissionFromInbox(submission.id, Number(input.revision));
          await platformStore.audit({ actor: actor.fullName, actorVolunteer: actor.volunteerId, action: "submission.delete", details: { title: submission.form?.title || "" }, isTest: actor.isTest });
          return json({ deleted: true });
        }
        if (input.target === "form") {
          if (!can(actor, "forms.manage")) throw forbidden();
          if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر نموذجًا صحيحًا.");
          const existing = await platformStore.form(input.id);
          if (!existing || retired(existing)) throw new TeamError("النموذج غير موجود.", 404);
          if (existing.confidential || [FINANCE_FORM_SLUG, "relations-bank"].includes(existing.slug))
            throw new TeamError("لا يمكن حذف هذا النموذج الأساسي للنظام؛ يمكنك تعطيله بدلًا من حذفه.", 409, "SYSTEM_FORM_PROTECTED");
          await platformStore.archiveForm(existing.id, Number(input.revision), actor.fullName);
          await platformStore.audit({ actor: actor.fullName, actorVolunteer: actor.volunteerId, action: "form.delete", details: { title: existing.title }, isTest: actor.isTest });
          return json({ deleted: true });
        }
        if (actor.kind !== "account" || !can(actor, "forms.submit", {})) throw forbidden();
        if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر طلبًا صحيحًا.");
        await platformStore.hideOwnSubmission(input.id, actor.volunteerId, actor.isTest);
        return json({ hidden: true });
      }

      if (request.method === "POST") {
        if (input.action === "audience-preview") {
          if (!canAny(actor, "forms.manage")) throw forbidden();
          const audience = validateAudience(input.audience);
          const realmPeople = await platformStore.people(actor.isTest);
          const assignments = await platformStore.assignments(actor.isTest);
          const byPerson = new Map();
          for (const a of assignments) {
            if (!byPerson.has(a.volunteerId)) byPerson.set(a.volunteerId, []);
            byPerson.get(a.volunteerId).push(a);
          }
          const matched = realmPeople.filter((p) => {
            if (p.status !== "نشط" || !p.accountId) return false;
            const fakeActor = {
              kind: "account",
              volunteerId: p.id,
              university: p.university,
              sector: p.gender === "شاب" ? "youth" : p.gender === "بنت" ? "women" : null,
              assignments: byPerson.get(p.id) || [],
            };
            return formVisibleTo({ formType: "internal", status: "published", active: true, audience }, fakeActor);
          });
          return json({
            count: matched.length,
            sample: matched.slice(0, 12).map((p) => ({ id: p.id, fullName: p.fullName, university: p.university })),
          });
        }
        if (input.action === "duplicate-form") {
          if (!can(actor, "forms.manage")) throw forbidden();
          if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر نموذجًا صحيحًا.");
          const existing = await platformStore.form(input.id);
          if (!existing || retired(existing)) throw new TeamError("النموذج غير موجود.", 404);
          const slug = `form-${Date.now().toString(36)}`;
          const id = await platformStore.createForm(
            {
              ...existing,
              slug,
              title: input.asTemplate ? `${existing.title} (قالب)` : `نسخة من ${existing.title}`,
              status: "draft",
              active: false,
              isTemplate: Boolean(input.asTemplate),
            },
            actor.fullName,
          );
          await platformStore.audit({ actor: actor.fullName, actorVolunteer: actor.volunteerId, action: "form.duplicate", details: { title: existing.title }, isTest: actor.isTest });
          return json({ id }, 201);
        }

        if (actor.kind !== "account") throw forbidden("قدّم الطلبات من حسابك الشخصي.");
        if (!can(actor, "forms.submit", {})) throw forbidden();
        if (typeof input.formId !== "string" || !UUID.test(input.formId)) throw new TeamError("اختر نموذجًا.");
        const form = await platformStore.form(input.formId);
        if (!form || !formOpenNow(form) || form.slug === FINANCE_FORM_SLUG)
          throw new TeamError("هذا النموذج غير مفعل حاليًا.", 409, "FORM_INACTIVE");
        if (form.confidential) throw new TeamError("مسار الشكاوى السري غير مفعل بعد. استخدم المسار المعتمد الحالي.", 409, "FORM_INACTIVE");
        if (!formVisibleTo(form, actor)) throw forbidden();
        const dynamicOptions = await resolveDynamicOptions(platformStore);
        const answers = validateAnswers(form, input.answers, dynamicOptions);
        const dynamic = ["recipients", "conditional"].includes(form.routing?.by);
        const legacy = dynamic ? null : routeFor(form, actor, answers);
        const targets = await routeTargets(form, actor, answers, platformStore, legacy);
        const route = legacy || { roleId: targets[0].roleId || "person", university: targets[0].university, sector: targets[0].sector };
        if (form.slug === "relations-bank") {
          if (!["جامعي", "مركزي"].includes(answers.scope) || (answers.scope === "جامعي" && !actor.university))
            throw new TeamError("حدد نطاق العلاقة.");
          route.university = answers.scope === "جامعي" ? actor.university : null;
        }
        const id = await platformStore.createSubmission({
          formId: form.id,
          form: {
            id: form.id,
            title: form.title,
            fields: form.fields,
            revision: form.revision,
            confidential: form.confidential,
            submitter: { name: actor.fullName, university: actor.university, sector: actor.sector, roles: actor.assignments.map((a) => a.roleId) },
          },
          submitterId: actor.volunteerId,
          answers,
          routeTargets: targets,
          routeRole: route.roleId,
          routeUniversity: route.university,
          routeSector: route.sector,
          isTest: actor.isTest,
        });
        return json({ id, routeTitle: targets.map((t) => (t.personId ? "الجهة المحددة" : roleTitle(t.roleId, t.sector))).join("، ") }, 201);
      }

      if (request.method === "PUT" && input.action === "set-status") {
        if (!can(actor, "forms.manage")) throw forbidden();
        if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر نموذجًا صحيحًا.");
        if (!FORM_STATUSES.has(input.status)) throw new TeamError("حالة غير صالحة.");
        const existing = await platformStore.form(input.id);
        if (!existing || retired(existing)) throw new TeamError("النموذج غير موجود.", 404);
        await platformStore.setFormStatus(existing.id, Number(input.revision), input.status, actor.fullName);
        await platformStore.audit({ actor: actor.fullName, actorVolunteer: actor.volunteerId, action: "form.save", details: { title: existing.title, status: input.status }, isTest: actor.isTest });
        return json({ saved: true });
      }

      if (request.method === "PUT" && input.action === "respond-application") {
        if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر طلبًا صحيحًا.");
        const submission = await platformStore.submission(input.id);
        if (!submission || submission.isTest !== actor.isTest || submission.archivedFromInboxAt || submission.directRelation) throw forbidden();
        const form = await platformStore.form(submission.formId);
        if (!form || retired(form)) throw forbidden();
        if (!can(actor, "forms.manage") && !mayViewFormResponses(actor, form) && !mayReview(actor, submission)) throw forbidden();
        const appStatus = Object.hasOwn(APPLICATION_STATUSES, input.applicationStatus) ? input.applicationStatus : null;
        if (!appStatus) throw new TeamError("اختر حالة متابعة صحيحة.");
        const response = typeof input.response === "string" ? input.response.trim().slice(0, 1000) : "";
        const mappedStatus = appStatus === "accepted" ? "accepted" : appStatus === "declined" ? "rejected" : appStatus === "new" ? "new" : "reviewing";
        await platformStore.updateSubmissionApplicationStatus(submission.id, Number(input.revision), appStatus, mappedStatus, response, actor.fullName);
        return json({ saved: true });
      }

      if (request.method === "PUT" && input.action === "respond") {
        if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر طلبًا صحيحًا.");
        const submission = await platformStore.submission(String(input.id || ""));
        if (!submission || submission.isTest !== actor.isTest || !mayReview(actor, submission) || retired(await platformStore.form(submission.formId)) || submission.archivedFromInboxAt || submission.directRelation)
          throw forbidden();
        if (!Object.hasOwn(STATUSES, input.status)) throw new TeamError("اختر حالة صحيحة.");
        const response = typeof input.response === "string" ? input.response.trim().slice(0, 1000) : "";
        let researchNotes = null;
        if (Object.hasOwn(input, "researchNotes")) {
          if (submission.formSlug !== "student-needs" || !recipientMatches(actor, { roleId: "programs-lead" })) throw forbidden();
          if (typeof input.researchNotes !== "string" || input.researchNotes.length > 3000 || input.researchNotes.includes("\0"))
            throw new TeamError("راجع ملاحظات البحث، الحد الأقصى ٣٠٠٠ حرف.");
          researchNotes = input.researchNotes.trim();
        }
        let audit = null;
        if (submission.status !== input.status && [submission.status, input.status].includes("accepted") && !submission.relationArchivedAt) {
          const definition = await platformStore.form(submission.formId);
          if (definition?.slug === "relations-bank" && !definition.confidential) {
            const snapshot = { details: submission.relationRecord || submission.answers, ownerId: submission.relationOwner || null, access: submission.relationAccess || {} };
            const accepted = input.status === "accepted";
            audit = {
              actorVolunteer: actor.volunteerId,
              isTest: actor.isTest,
              action: accepted ? "relation.create" : "relation.delete",
              details: {
                recordId: submission.id,
                name: snapshot.details?.name || "",
                scope: { university: submission.routeUniversity || "*central*", sector: null, team: submission.routeUniversity ? "university-relations" : "central-relations" },
                before: accepted ? null : snapshot,
                after: accepted ? snapshot : null,
              },
            };
          }
        }
        if (submission.revision !== Number(input.revision)) throw new TeamError("تم تعديل الطلب. حدّث القائمة.", 409, "CONFLICT");
        await platformStore.respond(submission.id, Number(input.revision), input.status, response, actor.fullName, audit, researchNotes);
        return json({ saved: true });
      }

      if (request.method === "PUT" && input.action === "save-form") {
        if (!can(actor, "forms.manage")) throw forbidden();
        const definition = validateDefinition(input.form || {});
        const label = actor.fullName;
        if (input.id) {
          const existing = await platformStore.form(String(input.id));
          if (!existing) throw new TeamError("النموذج غير موجود.", 404);
          if (existing.slug === "media-ideas") throw new TeamError("يُدار بنك القضايا من مساحة عمل الإعلام.", 409, "SYSTEM_FORM_PROTECTED");
          if (retired(existing)) throw new TeamError("هذا النموذج مؤرشف ولا يمكن تفعيله.", 409, "CONFIDENTIAL_LOCKED");
          if (existing.slug === "relations-bank") {
            if (
              !definition.fields.some((f) => f.id === "scope" && f.type === "select" && f.required && ["جامعي", "مركزي"].every((o) => f.options.includes(o))) ||
              !definition.fields.some((f) => f.id === "name" && f.required && f.type === "short_text")
            )
              throw new TeamError("حقلا اسم الجهة والنطاق أساسيان لربط سجل العلاقات.");
          }
          if (existing.slug === FINANCE_FORM_SLUG) {
            const extras = definition.fields.filter((f) => !FINANCE_CORE_IDS.has(f.id));
            definition.fields = [...FINANCE_CORE_FIELDS, ...extras];
            definition.audience = existing.audience;
            definition.title = existing.title;
          }
          const routing = existing.slug === FINANCE_FORM_SLUG || existing.confidential
            ? existing.routing
            : validateRouting(input.form?.routing || existing.routing, definition.fields);
          await platformStore.updateForm(existing.id, Number(input.revision), { ...definition, routing }, label);
        } else {
          const rawSlug = typeof input.form?.slug === "string" ? input.form.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "") : "";
          const slug = rawSlug && /^[a-z0-9][a-z0-9-]{1,40}$/.test(rawSlug) ? rawSlug : `form-${Date.now().toString(36)}`;
          await platformStore.createForm({ ...definition, slug, routing: validateRouting(input.form?.routing, definition.fields) }, label);
        }
        await platformStore.audit({ actor: label, actorVolunteer: actor.volunteerId, action: "form.save", details: { title: definition.title, active: definition.active }, isTest: actor.isTest });
        return json({ saved: true });
      }
      return json({ error: "طريقة طلب غير متاحة." }, 405);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

function ipHashFromRequest(request) {
  const forwarded = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
  const ip = forwarded.split(",")[0].trim();
  return createHash("sha256").update(`sahwa-public:${ip}`).digest("hex").slice(0, 32);
}

export function createPublicFormHandler(platformStore) {
  return async (request, slug) => {
    try {
      const cleanSlug = typeof slug === "string" ? slug.trim().toLowerCase() : "";
      if (!cleanSlug) return json({ error: "النموذج غير موجود." }, 404);
      const form = await platformStore.formBySlug(cleanSlug);
      if (!form || retired(form) || form.formType !== "public" || form.isTemplate) {
        return json({ error: "النموذج غير موجود." }, 404);
      }
      if (request.method === "GET") {
        const dynamicOptions = await resolveDynamicOptions(platformStore);
        const open = formOpenNow(form);
        return json({
          form: {
            id: form.id,
            slug: form.slug,
            title: form.title,
            description: form.description,
            logoUrl: form.logoUrl,
            privacyNotice: form.privacyNotice,
            successMessage: form.successMessage,
            status: form.status,
            opensAt: form.opensAt,
            closesAt: form.closesAt,
            open,
            fields: hydrateFields(form.fields, dynamicOptions),
          },
        });
      }
      if (request.method === "POST") {
        if (!formOpenNow(form)) {
          throw new TeamError("عذرًا، هذا النموذج مغلق حاليًا ولا يستقبل ردودًا.", 409, "FORM_CLOSED");
        }
        const input = await readInput(request, 1800 * 1024);
        if (input._hp) {
          // Honeypot triggered: silently reject or return error
          throw new TeamError("تعذر إرسال النموذج.", 400);
        }
        const ipHash = ipHashFromRequest(request);
        const recent = await platformStore.countRecentPublicSubmissions(form.id, ipHash, 10);
        if (recent >= 5) {
          throw new TeamError("تم إرسال عدد كبير من الطلبات خلال وقت قصير. يُرجى المحاولة بعد قليل.", 429, "RATE_LIMITED");
        }
        const dynamicOptions = await resolveDynamicOptions(platformStore);
        const answers = validateAnswers(form, input.answers, dynamicOptions);
        const routing = form.routing || {};
        const routeRole = routing.by === "fixed" && routing.role ? routing.role : "expansion-lead";
        const routeTargetsList = routing.by === "recipients" && Array.isArray(routing.targets) ? routing.targets : [{ roleId: routeRole, university: null, sector: null }];
        const id = await platformStore.createPublicSubmission({
          formId: form.id,
          form: {
            id: form.id,
            title: form.title,
            fields: form.fields,
            revision: form.revision,
            confidential: false,
            isPublic: true,
          },
          answers,
          routeRole,
          routeTargets: routeTargetsList,
          ipHash,
        });
        return json({ id, successMessage: form.successMessage || "تم استلام ردك بنجاح، شكرًا لمشاركتك." }, 201);
      }
      return json({ error: "طريقة طلب غير متاحة." }, 405);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
