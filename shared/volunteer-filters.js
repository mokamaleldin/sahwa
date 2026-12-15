import { roleById } from "./platform-roles.js";

// The university is the person's home university; central membership is
// derived from appointments, not from the person's university or gender.
export const VOLUNTEER_GROUPS = [
  {id:"all",title:"جميع المتطوعين"},
  {id:"universities",title:"الجامعات"},
  {id:"central-activities",title:"الأنشطة المركزية"},
  {id:"central-relations",title:"العلاقات العامة المركزية"},
  {id:"media",title:"الإعلام المركزي"},
  {id:"administration",title:"الإدارة المركزية"},
  {id:"central-volunteers",title:"التطوع العام المركزي"},
  {id:"programs",title:"البرامج والبحوث"},
  {id:"expansion",title:"التوسع والتدريب"},
  {id:"technology",title:"التقنية والمنصة"},
  {id:"finance",title:"المالية"},
  {id:"archive",title:"التوثيق والأرشفة"},
  {id:"review",title:"المتابعة والمراجعة"},
];
export function matchesVolunteerGroup(person,group) {
  if(!group || group==="all") return true;
  const roles=(person.assignments||[]).map(a=>roleById(a.roleId)).filter(Boolean);
  if(group==="universities") return Boolean(person.university)||roles.some(r=>r.scope==="university");
  if(group==="administration") return roles.some(r=>r.scope==="central"&&["leadership","women-sector"].includes(r.team));
  return roles.some(r=>r.scope==="central"&&r.team===group);
}
