import { roleById } from "../../shared/platform-roles.js";
import { denied } from "./access.js";
import { TeamError, UUID } from "../team-data.js";
export const retired = form => form?.confidential || ["general-suggestions","complaints","suggestion-to-lead","media-ideas"].includes(form?.slug);
const active = a=>a.kind==="account" && a.status==="نشط";
export function formOpenNow(form, now = new Date()) {
  if (!form || retired(form)) return false;
  if (form.status && form.status !== "published") return false;
  if (!form.status && !form.active) return false;
  if (form.opensAt && new Date(form.opensAt) > now) return false;
  if (form.closesAt && new Date(form.closesAt) < now) return false;
  return true;
}
export function formVisibleTo(form,actor) {
  if(!formOpenNow(form)||actor.kind!=="account")return false;
  if(form.formType==="public")return false;
  const a=form.audience||{};
  if(Array.isArray(a.sectors)&&!a.sectors.includes(actor.sector))return false;
  if(Array.isArray(a.universities)&&a.universities.length&&!a.universities.includes(actor.university))return false;
  const roles=(actor.assignments||[]).map(x=>roleById(x.roleId)).filter(Boolean);
  if(a.scope&&a.scope!=="all"&&!roles.some(r=>r.scope===a.scope))return false;
  if(Array.isArray(a.teams)&&a.teams.length&&!roles.some(r=>a.teams.includes(r.team)))return false;
  const ids=a.roles||[], people=a.people||[];
  return (!ids.length&&!people.length)||people.includes(actor.volunteerId)||roles.some(r=>ids.includes(r.id)&&(!a.scope||a.scope==="all"||r.scope===a.scope));
}
export function mayViewFormResponses(actor, form) {
  if (!actor || !form || retired(form)) return false;
  if (actor.kind === "owner" || actor.isSuperAdmin === true) return true;
  if (actor.kind !== "account" || actor.status !== "نشط") return false;
  const viewers = Array.isArray(form.responseViewers) ? form.responseViewers : [];
  if (viewers.includes(actor.volunteerId)) return true;
  return (actor.assignments || []).some((a) => viewers.includes(a.roleId));
}
export function recipientMatches(actor,target){
  if(!active(actor))return false;
  if(target.personId && target.personId!==actor.volunteerId)return false;
  const matches=target.personId ? (!target.university||actor.university===target.university)&&(!target.sector||actor.sector===target.sector) :
    (actor.assignments||[]).some(a=>a.roleId===target.roleId&&(!target.university||(a.university||actor.university)===target.university)&&(!target.sector||(a.sector||actor.sector)===target.sector));
  return matches&&!denied(actor,"forms.review",{university:target.university||"*central*",sector:target.sector||null,team:roleById(target.roleId)?.team||null});
}
export function mayReview(actor,s){
  if(!s||s.form?.confidential||retired({slug:s.formSlug,confidential:s.formConfidential}))return false;
  return (s.routeTargets||[{roleId:s.routeRole,university:s.routeUniversity,sector:s.routeSector}]).some(t=>recipientMatches(actor,t));
}
export function validateAudience(input){
  const a=input||{},sectors=Array.isArray(a.sectors)?[...new Set(a.sectors)]:["youth","women"];
  if(!sectors.length||sectors.some(s=>!["youth","women"].includes(s)))throw new TeamError("حدد القطاع المستهدف.");
  const scope=a.scope||"all";if(!["all","university","central"].includes(scope))throw new TeamError("نطاق غير صحيح.");
  const roles=Array.isArray(a.roles)?[...new Set(a.roles)]:[],people=Array.isArray(a.people)?[...new Set(a.people)]:[];
  const universities=Array.isArray(a.universities)?[...new Set(a.universities.map(u=>String(u).trim()).filter(Boolean))]:[];
  const teams=Array.isArray(a.teams)?[...new Set(a.teams.map(t=>String(t).trim()).filter(Boolean))]:[];
  if(roles.some(id=>!roleById(id))||people.some(id=>typeof id!=="string"||!UUID.test(id)))throw new TeamError("الجمهور غير صحيح.");
  return {sectors,scope,roles,people,universities,teams};
}
export function validateTargets(targets){
  if(!Array.isArray(targets)||!targets.length||targets.length>100)throw new TeamError("حدد مستقبلًا واحدًا على الأقل.");
  return targets.map(t=>{
    if(!t||typeof t!=="object"||Boolean(t.personId)===Boolean(t.roleId)||t.roleId&&!roleById(t.roleId)||t.personId&&!UUID.test(t.personId))throw new TeamError("مستقبل غير صحيح.");
    const university=t.university||null,sector=t.sector||null;
    if(university!==null&&(typeof university!=="string"||university.length>120)||sector!==null&&!["youth","women","submitter"].includes(sector))throw new TeamError("نطاق الاستقبال غير صحيح.");
    return {...(t.personId?{personId:t.personId}:{roleId:t.roleId}),university,sector};
  });
}
const campusLead=sector=>sector==="women"?"university-women-lead":"university-youth-lead";
function possibleTargets(form){
  const r=form.routing||{};
  if(r.by==="recipients")return r.targets||[];
  if(r.by==="conditional")return Object.values(r.cases||{}).flat();
  if(form.slug==="activities-bank"&&r.by==="scope")return [r.university,r.central,"university-youth-lead","university-women-lead"].map(roleId=>({roleId}));
  if(form.slug==="relations-bank"&&r.by==="scope")return [r.university,r.central,"university-youth-lead","university-women-lead"].map(roleId=>({roleId}));
  return (r.by==="scope"?[r.university,r.central]:[r.role]).filter(Boolean).map(roleId=>({roleId}));
}
export async function mayReceiveForms(actor,store){
  if(!active(actor))return false;
  if((await store.forms()).some(f=>f.active&&!retired(f)&&f.formType!=="public"&&f.slug!=="financial-request"&&possibleTargets(f).some(t=>recipientMatches(actor,{...t,university:t.university==="submitter"?null:t.university,sector:t.sector==="submitter"?null:t.sector}))))return true;
  return (await store.routedSubmissions(actor,true)).some(s=>mayReview(actor,s));
}
function concretize(t,actor){
  const role=roleById(t.roleId);
  const university=t.university==="submitter"?actor.university:t.university|| (role?.scope==="university"?actor.university:null);
  const sector=t.sector==="submitter"?actor.sector:t.sector|| (role?.sector==="required"?actor.sector:["youth","women"].includes(role?.sector)?role.sector:null);
  if(role?.scope==="university"&&!university)throw new TeamError("لا توجد جامعة لتوجيه الطلب.");
  if(t.university==="submitter"&&!university||t.sector==="submitter"&&!sector)throw new TeamError("بيانات النطاق غير مكتملة.");
  return {...t,university:university||null,sector:sector||null};
}
export async function routeTargets(form,actor,answers,store,legacy){
  const r=form.routing||{};
  if(r.by==="recipients"||r.by==="conditional"){
    const targets=r.by==="recipients"?r.targets:r.cases?.[answers[r.field]];
    return validateTargets(targets).map(t=>concretize(t,actor));
  }
  const primary={roleId:legacy.roleId,university:legacy.university,sector:legacy.sector};
  if(r.by==="scope"&&answers.scope==="جامعي"){
    if(form.slug==="activities-bank")return [primary,{roleId:campusLead(actor.sector),university:actor.university,sector:actor.sector}];
    if(form.slug==="relations-bank"){
      const [assignments,people]=await Promise.all([store.assignments(actor.isTest),store.people(actor.isTest)]);
      const enabled=new Set(people.filter(p=>p.status==="نشط"&&p.accountStatus==="active"&&!p.mustChangePassword).map(p=>p.id));
      if(!assignments.some(a=>a.roleId==="university-relations-lead"&&a.university===actor.university&&enabled.has(a.volunteerId)))return [{roleId:campusLead(actor.sector),university:actor.university,sector:actor.sector}];
    }
  }
  return [primary];
}
