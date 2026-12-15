import { TeamError, UUID } from "./team-data.js";
import { json, readInput, errorResponse } from "./http.js";
import { requireActor, forbidden } from "./platform/session.js";
import { can, canAny, isGlobalAdmin } from "./platform/access.js";
import { FINANCE_FORM_SLUG,FINANCE_CORE_FIELDS,FINANCE_CORE_IDS } from "../shared/finance-form.js";
import { financeUnits,requestUnits } from "./platform/finance-policy.js";
import { validateAttachment } from "./platform/attachments.js";
import { retired,formVisibleTo,mayReview,recipientMatches,validateAudience,validateTargets,routeTargets } from "./platform/form-policy.js";
import { PLATFORM_ROLES,roleById, roleTitle } from "../shared/platform-roles.js";

const FIELD_TYPES = ["short_text", "long_text", "select", "multi_select", "number", "date", "url", "file"];
const STATUSES = { new: "جديد", reviewing: "قيد المراجعة", accepted: "مقبول", postponed: "مؤجل", rejected: "مرفوض", closed: "مغلق" };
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

export function validateAnswers(form, input) {
  const answers = {};
  for (const field of form.fields) {
    const raw = input?.[field.id];
    if(field.type==="file"){const value=validateAttachment(raw,field.label);if(field.required&&!value)throw new TeamError("أكمل حقل "+field.label);answers[field.id]=value;continue;}
    if(field.type==="multi_select"){const values=Array.isArray(raw)?[...new Set(raw)]:[];if(values.some(v=>!(field.options||[]).includes(v))||field.required&&!values.length)throw new TeamError("اختر قيمة صحيحة في "+field.label);answers[field.id]=values;continue;}
    const value = typeof raw === "string" ? raw.trim() : "";
    const max = field.type === "long_text" ? 3000 : 300;
    if (value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new TeamError(`راجع حقل ${field.label}.`);
    if (field.required && !value) throw new TeamError(`أكمل حقل ${field.label}.`);
    if (value && field.type === "select" && !(field.options || []).includes(value)) throw new TeamError(`اختر قيمة صحيحة في ${field.label}.`);
    if(value && field.type==="number" && (!/^-?\d+(\.\d+)?$/.test(value)||!Number.isFinite(Number(value))))throw new TeamError("أدخل رقمًا صحيحًا في "+field.label);
    if(value && field.type==="date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))throw new TeamError("أدخل تاريخًا صحيحًا في "+field.label);
    if (value && field.type === "url") {
      let ok = false;
      try { ok = ["https:", "http:"].includes(new URL(value).protocol); } catch { ok = false; }
      if (!ok) throw new TeamError(`أدخل رابطًا صحيحًا في ${field.label}.`);
    }
    answers[field.id] = value;
  }
  return answers;
}

function validateDefinition(input) {
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 120) : "";
  if (!title) throw new TeamError("أدخل عنوان النموذج.");
  const description = typeof input.description === "string" ? input.description.trim().slice(0, 600) : "";
  if (!Array.isArray(input.fields) || !input.fields.length || input.fields.length > 20) throw new TeamError("أضف حقلًا واحدًا على الأقل (20 حقلًا كحد أقصى).");
  const ids = new Set();
  const fields = input.fields.map((field, index) => {
    const label = typeof field?.label === "string" ? field.label.trim().slice(0, 120) : "";
    if (!label) throw new TeamError(`أدخل اسم الحقل رقم ${index + 1}.`);
    if (!FIELD_TYPES.includes(field.type)) throw new TeamError(`نوع الحقل «${label}» غير مدعوم.`);
    let id = typeof field.id === "string" && /^[a-z][a-z0-9_]{0,30}$/.test(field.id) ? field.id : `f${index + 1}`;
    while (ids.has(id)) id = `${id}_`;
    ids.add(id);
    const options = ["select","multi_select"].includes(field.type) ? (Array.isArray(field.options) ? field.options : []).map((o) => String(o).trim().slice(0, 80)).filter(Boolean).slice(0, 20) : undefined;
    if (["select","multi_select"].includes(field.type) && !options.length) throw new TeamError(`أضف خيارات للحقل «${label}».`);
    return { id, label, description:typeof field.description==="string"?field.description.trim().slice(0,300):"", type: field.type, required: field.required === true, ...(options ? { options } : {}) };
  });
  return { title, description, fields, audience:validateAudience(input.audience), active:input.active===true, sortOrder:Number.isSafeInteger(input.sortOrder)?input.sortOrder:100 };
}

function validateRouting(input, fields) {
  if(input?.by==="recipients")return {by:"recipients",targets:validateTargets(input.targets),version:2};
  if(input?.by==="conditional"){
    const field=fields.find(f=>f.id===input.field&&f.type==="select"&&f.required);
    if(!field||!input.cases)throw new TeamError("اختر حقل اختيار إجباري للتوجيه.");
    return {by:"conditional",field:field.id,cases:Object.fromEntries(field.options.map(o=>[o,validateTargets(input.cases[o])])),version:2};
  }
  if (input?.by === "fixed" && roleById(input.role)) return { by: "fixed", role: input.role,version:2 };
  if (input?.by === "scope" && roleById(input.university)?.scope==="university" && roleById(input.central)?.scope==="central") {
    const scopeField = fields.find((f) => f.id === "scope" && f.type === "select");
    if (!scopeField || !scopeField.required || !["جامعي", "مركزي"].every((o) => scopeField.options.includes(o))) throw new TeamError("التوجيه بحسب النطاق يحتاج حقل اختيار باسم scope وخياري «جامعي» و«مركزي».");
    return { by: "scope", university: input.university, central: input.central,version:2 };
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
          if (!canAny(actor, "forms.manage")) throw forbidden();
          return json({ forms:forms.filter(f=>!retired(f)), routeRoles: PLATFORM_ROLES.map(r=>({id:r.id,title:r.title,scope:r.scope,team:r.team,category:r.category,level:r.level})),people:(await platformStore.people(actor.isTest)).map(p=>({id:p.id,fullName:p.fullName,university:p.university})) });
        }
        if (view === "inbox") {
          if (!actor.formInbox) throw forbidden();
          const researchLead = recipientMatches(actor, {roleId: "programs-lead"});
          const submissions=(await platformStore.routedSubmissions(actor)).filter(s=>mayReview(actor,s));
          return json({
            submissions: submissions.map(({researchNotes, ...s}) => ({
              ...s, routeTitle: roleTitle(s.routeRole, s.routeSector), statusLabel: STATUSES[s.status],
              ...(researchLead && researchNotes != null ? {researchNotes} : {}),
            })),
            statuses: STATUSES,
            scopeLabel: inboxScopeLabel(actor),
          });
        }
        if (!canAny(actor, "forms.submit")) throw forbidden();
        const financeDef=forms.find(f=>f.slug===FINANCE_FORM_SLUG);
        let finance=null;
        if(financeStore&&["account","owner"].includes(actor.kind)){
          const {state}=await financeStore.load(actor.isTest);
          const units=financeUnits(await platformStore.people(actor.isTest),state.projects);
          const own=state.requests.filter(r=>r.requester.accountId===(actor.accountId||actor.id));
          const available=Boolean(financeDef?.active&&requestUnits(actor,state,units).length);
          if(available||own.length)finance={available,description:financeDef?.description||"",count:own.length};
        }
        const visibleForms = forms.filter(f=>f.slug!==FINANCE_FORM_SLUG&&formVisibleTo(f,actor)).map(({ routing: _r, ...f }) => f);
        const pendingForms = [];
        if (actor.kind !== "account") return json({ forms: visibleForms, pending: pendingForms, finance, submissions: [], statuses: STATUSES });
        const mine = (await platformStore.submissionsBy(actor.volunteerId)).filter(s=>!s.form?.confidential&&!forms.find(f=>f.id===s.formId)?.confidential);
        return json({
          forms: visibleForms,
          pending: pendingForms,
          finance,
          submissions: mine.map((s) => ({ id: s.id, title: s.form?.title, status: s.status, statusLabel: STATUSES[s.status], response: s.response, respondedBy: s.respondedBy, routeTitle: roleTitle(s.routeRole, s.routeSector), createdAt: s.createdAt })),
          statuses: STATUSES,
        });
      }
      const input = await readInput(request, 1800 * 1024);
      if (request.method === "DELETE") {
        if (input.target === "inbox") {
          if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر طلبًا صحيحًا.");
          const submission = await platformStore.submission(input.id);
          if (!submission || submission.isTest !== actor.isTest || !mayReview(actor, submission) || retired(await platformStore.form(submission.formId)) || submission.archivedFromInboxAt || submission.directRelation) throw forbidden();
          await platformStore.archiveSubmissionFromInbox(submission.id, Number(input.revision));
          await platformStore.audit({ actor: actor.fullName, actorVolunteer: actor.volunteerId, action: "submission.delete", details: { title: submission.form?.title || "" }, isTest: actor.isTest });
          return json({ deleted: true });
        }
        if (input.target === "form") {
          if (!can(actor, "forms.manage")) throw forbidden();
          if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر نموذجًا صحيحًا.");
          const existing = await platformStore.form(input.id);
          if (!existing || retired(existing)) throw new TeamError("النموذج غير موجود.", 404);
          if (existing.confidential || [FINANCE_FORM_SLUG,"relations-bank"].includes(existing.slug))
            throw new TeamError("لا يمكن حذف هذا النموذج الأساسي للنظام؛ يمكنك تعطيله بدلًا من حذفه.", 409, "SYSTEM_FORM_PROTECTED");
          await platformStore.archiveForm(existing.id, Number(input.revision), actor.fullName);
          await platformStore.audit({ actor: actor.fullName, actorVolunteer: actor.volunteerId, action: "form.delete", details: { title: existing.title }, isTest: actor.isTest });
          return json({ deleted: true });
        }
        if (actor.kind !== "account" || !can(actor,"forms.submit",{})) throw forbidden();
        if (typeof input.id !== "string" || !UUID.test(input.id)) throw new TeamError("اختر طلبًا صحيحًا.");
        await platformStore.hideOwnSubmission(input.id, actor.volunteerId, actor.isTest);
        return json({ hidden: true });
      }
      if (request.method === "POST") {
        if (actor.kind !== "account") throw forbidden("قدّم الطلبات من حسابك الشخصي.");
        if (!can(actor, "forms.submit", {})) throw forbidden();
        if (typeof input.formId !== "string" || !UUID.test(input.formId)) throw new TeamError("اختر نموذجًا.");
        const form = await platformStore.form(input.formId);
        // Disabled forms and the confidential complaints path are refused on the server.
        if (!form || !form.active || retired(form) || form.slug===FINANCE_FORM_SLUG) throw new TeamError("هذا النموذج غير مفعل حاليًا.", 409, "FORM_INACTIVE");
        if (form.confidential) throw new TeamError("مسار الشكاوى السري غير مفعل بعد. استخدم المسار المعتمد الحالي.", 409, "FORM_INACTIVE");
        if (!formVisibleTo(form, actor)) throw forbidden();
        const answers = validateAnswers(form, input.answers);
        const dynamic=["recipients","conditional"].includes(form.routing?.by);
        const legacy=dynamic?null:routeFor(form,actor,answers);
        const targets=await routeTargets(form,actor,answers,platformStore,legacy);
        const route=legacy||{roleId:targets[0].roleId||"person",university:targets[0].university,sector:targets[0].sector};
        if(form.slug==="relations-bank"){
          if(!["جامعي","مركزي"].includes(answers.scope)||answers.scope==="جامعي"&&!actor.university)throw new TeamError("حدد نطاق العلاقة.");
          route.university=answers.scope==="جامعي"?actor.university:null;
        }
        const id = await platformStore.createSubmission({
          formId: form.id,
          form: { id: form.id, title: form.title, fields: form.fields, revision: form.revision, confidential: form.confidential, submitter:{name:actor.fullName,university:actor.university,sector:actor.sector,roles:actor.assignments.map(a=>a.roleId)} },
          submitterId: actor.volunteerId,
          answers,
          routeTargets:targets,
          routeRole: route.roleId,
          routeUniversity: route.university,
          routeSector: route.sector,
          isTest: actor.isTest,
        });
        return json({ id, routeTitle: targets.map(t=>t.personId?"الجهة المحددة":roleTitle(t.roleId,t.sector)).join("، ") }, 201);
      }
      if (request.method === "PUT" && input.action === "respond") {
        if(typeof input.id!=="string"||!UUID.test(input.id)) throw new TeamError("اختر طلبًا صحيحًا.");
        const submission = await platformStore.submission(String(input.id || ""));
        if (!submission || submission.isTest !== actor.isTest || !mayReview(actor, submission) || retired(await platformStore.form(submission.formId)) || submission.archivedFromInboxAt || submission.directRelation) throw forbidden();
        if (!Object.hasOwn(STATUSES, input.status)) throw new TeamError("اختر حالة صحيحة.");
        const response = typeof input.response === "string" ? input.response.trim().slice(0, 1000) : "";
        let researchNotes = null;
        if (Object.hasOwn(input, "researchNotes")) {
          if (submission.formSlug !== "student-needs" || !recipientMatches(actor, {roleId:"programs-lead"})) throw forbidden();
          if (typeof input.researchNotes !== "string" || input.researchNotes.length > 3000 || input.researchNotes.includes("\0"))
            throw new TeamError("راجع ملاحظات البحث، الحد الأقصى ٣٠٠٠ حرف.");
          researchNotes = input.researchNotes.trim();
        }
        let audit = null;
        if (submission.status !== input.status && [submission.status,input.status].includes("accepted") && !submission.relationArchivedAt) {
          const definition = await platformStore.form(submission.formId);
          if (definition?.slug === "relations-bank" && !definition.confidential) {
            const snapshot = {details:submission.relationRecord || submission.answers,ownerId:submission.relationOwner || null,access:submission.relationAccess || {}};
            const accepted = input.status === "accepted";
            audit = {actorVolunteer:actor.volunteerId,isTest:actor.isTest,action:accepted?"relation.create":"relation.delete",
              details:{recordId:submission.id,name:snapshot.details?.name || "",scope:{university:submission.routeUniversity || "*central*",sector:null,team:submission.routeUniversity?"university-relations":"central-relations"},before:accepted?null:snapshot,after:accepted?snapshot:null}};
          }
        }
        if (submission.revision !== Number(input.revision)) throw new TeamError("تم تعديل الطلب. حدّث القائمة.",409,"CONFLICT");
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
          if(existing.slug==="media-ideas")throw new TeamError("يُدار بنك القضايا من مساحة عمل الإعلام.",409,"SYSTEM_FORM_PROTECTED");
          if (retired(existing)) throw new TeamError("هذا النموذج مؤرشف ولا يمكن تفعيله.", 409, "CONFIDENTIAL_LOCKED");
          if(existing.slug==="relations-bank"){
            if(!definition.fields.some(f=>f.id==="scope"&&f.type==="select"&&f.required&&["جامعي","مركزي"].every(o=>f.options.includes(o)))||!definition.fields.some(f=>f.id==="name"&&f.required&&f.type==="short_text"))throw new TeamError("حقلا اسم الجهة والنطاق أساسيان لربط سجل العلاقات.");
          }
          if(existing.slug===FINANCE_FORM_SLUG){
            const extras=definition.fields.filter(f=>!FINANCE_CORE_IDS.has(f.id));
            definition.fields=[...FINANCE_CORE_FIELDS,...extras];definition.audience=existing.audience;definition.title=existing.title;
          }
          const routing = existing.slug===FINANCE_FORM_SLUG||existing.confidential ? existing.routing : validateRouting(input.form?.routing || existing.routing, definition.fields);
          await platformStore.updateForm(existing.id, Number(input.revision), { ...definition, routing }, label);
        } else {
          const slug = `form-${Date.now().toString(36)}`;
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
