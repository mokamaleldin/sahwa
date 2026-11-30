import {requireActor,forbidden} from "./platform/session.js";
import {json,readInput,errorResponse} from "./http.js";
import {TeamError,UUID,text} from "./team-data.js";
import {can,isGlobalAdmin} from "./platform/access.js";
import {achievementManager,allowedAchievementUnits,validateContribution} from "./platform/achievements.js";
import {journey} from "../shared/achievements.js";
export function createAchievementsHandler(teamStore,platformStore,achievementStore){
 return async request=>{try{
  const actor=await requireActor(request,{teamStore,platformStore}),manager=achievementManager(actor);
  const params=new URL(request.url).searchParams;
  if(request.method==="GET"&&params.get("view")!=="manage"){
   const records=actor.volunteerId?await achievementStore.personRecords(actor.isTest,actor.volunteerId):[];
   return json({name:actor.fullName,canManage:manager,hasVolunteer:Boolean(actor.volunteerId),...journey(records)});
  }
  if(!manager)throw forbidden();
  const people=await platformStore.people(actor.isTest,{includeArchived:isGlobalAdmin(actor)});
  const assignments=await platformStore.assignments(actor.isTest);
  const allowed=people.map(p=>({id:p.id,name:p.fullName,university:p.university,status:p.status,units:allowedAchievementUnits(actor,p,assignments.filter(a=>a.volunteerId===p.id))})).filter(p=>p.units.length);
  if(request.method==="GET"){
   const id=params.get("person");
   if(id){const person=allowed.find(p=>p.id===id);if(!person)throw forbidden();
    // Other leaders cannot see private work from unrelated units; the general administrator can.
    const rows=await achievementStore.personRecords(actor.isTest,id);
    const visible=isGlobalAdmin(actor)?rows:rows.filter(r=>r.source==="manual"&&can(actor,"achievements.manage",r.unit));
    return json({person,records:visible.map(r=>({...r,canRevoke:r.source==="manual"&&can(actor,"achievements.manage",r.unit)})),complete:isGlobalAdmin(actor),summary:journey(visible)});
   }
   return json({people:allowed});
  }
  if(request.method!=="POST")throw forbidden();
  const input=await readInput(request);
  if(input.action==="revoke"){
   if(typeof input.id!=="string"||!UUID.test(input.id))throw new TeamError("معرف السجل غير صحيح.");
   const old=await achievementStore.one(actor.isTest,input.id);
   if(!old||old.volunteerId===actor.volunteerId||!can(actor,"achievements.manage",old.unit))throw forbidden();
   await achievementStore.revoke(actor,old.id,text(input,"reason","سبب التصحيح",600,true));return json({saved:true});
  }
  if(input.action!=="record")throw new TeamError("الإجراء غير معروف.");
  const record=validateContribution(input),person=allowed.find(p=>p.id===record.volunteerId);
  const unit=person?.units.find(u=>u.key===input.unitKey);
  if(!unit)throw forbidden("اختر متطوعًا وجهة ضمن نطاق مسؤوليتك.");
  const id=await achievementStore.create(actor,record,{university:unit.university,sector:unit.sector,team:unit.team});
  return json({id},201);
 }catch(e){return errorResponse(e);}};
}
