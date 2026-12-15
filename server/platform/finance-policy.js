import { roleById,PLATFORM_ROLES,TEAM_TITLES } from "../../shared/platform-roles.js";
import { UNIVERSITIES } from "../../shared/team-options.js";
import { canAny,isGlobalAdmin } from "./access.js";
export const financeMode=actor=>{
 if(isGlobalAdmin(actor)&&canAny(actor,"finance.view"))return "oversight";
 if(actor.status==="نشط"&&actor.assignments.some(a=>a.roleId==="finance-lead")&&canAny(actor,"finance.view")&&canAny(actor,"finance.operate"))return "operator";
 return "requester";
};
export function assignmentUnit(a){
 const r=roleById(a.roleId);
 if(!r)return null;
 if(r.scope==="university")return a.university?"u:"+a.university:null;
 if(r.team==="central-activities")return a.sector?"c:"+r.team+":"+a.sector:null;
 return "c:"+r.team;
}
export function financeUnits(people=[],projects=[]){
 const universities=[...new Set([...UNIVERSITIES,...people.map(p=>p.university)].filter(Boolean))];
 const central=[...new Set(PLATFORM_ROLES.filter(r=>r.scope==="central").map(r=>r.team))].filter(t=>t!=="central-activities");
 return [...universities.map(u=>({id:"u:"+u,title:"جامعة "+u})),...central.map(t=>({id:"c:"+t,title:TEAM_TITLES[t]})),{id:"c:central-activities:youth",title:"أنشطة الشباب المركزية"},{id:"c:central-activities:women",title:"أنشطة الطالبات المركزية"},...projects];
}
export function defaultRequestUnits(actor,units){
 if(actor.kind==="owner")return units.filter(u=>u.id==="c:leadership");
 if(actor.kind!=="account"||actor.status!=="نشط"||!canAny(actor,"forms.submit"))return [];
 const allowed = new Set((actor.assignments || []).filter(a => {
   const role = roleById(a.roleId);
   return role?.level === "lead" && !role.readOnly;
 }).map(assignmentUnit));
 return units.filter(u=>allowed.has(u.id));
}
export function possibleRequestUnits(actor,units){
 if(actor.kind==="owner")return defaultRequestUnits(actor,units);
 if(actor.kind!=="account"||actor.status!=="نشط"||!canAny(actor,"forms.submit"))return [];
 const ids=new Set((actor.assignments||[]).map(assignmentUnit).filter(Boolean));
 return units.filter(u=>ids.has(u.id));
}
export function requestUnits(actor,state,units){
 if(actor.volunteerId&&(state.requestExclusions||[]).includes(actor.volunteerId))return [];
 if(actor.volunteerId&&(state.requestAllowances||[]).includes(actor.volunteerId))return possibleRequestUnits(actor,units);
 return defaultRequestUnits(actor,units);
}
