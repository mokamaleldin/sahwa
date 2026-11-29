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
 const central=[...new Set(PLATFORM_ROLES.filter(r=>r.scope==="central").map(r=>r.team))].filter(t=>!["central-activities","review","archive","central-volunteers","finance","women-sector"].includes(t));
 return [...universities.map(u=>({id:"u:"+u,title:"جامعة "+u})),...central.map(t=>({id:"c:"+t,title:TEAM_TITLES[t]})),{id:"c:central-activities:youth",title:"أنشطة الشباب المركزية"},{id:"c:central-activities:women",title:"أنشطة الطالبات المركزية"},...projects];
}
export function requestUnits(actor,state,units){
 if(actor.kind!=="account"||actor.status!=="نشط"||!canAny(actor,"forms.submit"))return [];
 const allowed=new Set();
 for(const g of state.grants){
  if(g.personId===actor.volunteerId){if(g.unitId)allowed.add(g.unitId);else for(const a of actor.assignments)allowed.add(assignmentUnit(a));}
  if(g.roleId)for(const a of actor.assignments){if(a.roleId!==g.roleId)continue;const id=assignmentUnit(a);if(id&&(!g.unitId||g.unitId===id))allowed.add(id);}
 }
 return units.filter(u=>allowed.has(u.id));
}
