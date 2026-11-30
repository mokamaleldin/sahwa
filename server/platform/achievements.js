import {randomUUID} from "node:crypto";
import {getSql} from "../db.js";
import {TeamError,UUID} from "../team-data.js";
import {can,canAny,assignmentTarget} from "./access.js";
import {CENTRAL,sectorForGender,TEAM_TITLES} from "../../shared/platform-roles.js";
import {todayInIstanbul} from "../../shared/team-options.js";
import {WORK_CATEGORIES,HONORS} from "../../shared/achievements.js";
const fail=(s,status=400)=>{throw new TeamError(s,status);};
export function achievementManager(actor){return (actor.kind==="owner"||actor.status==="نشط")&&canAny(actor,"achievements.manage");}
export function unitTitle(u){return [u.university===CENTRAL?"مركزي":u.university||"صحوة",u.sector==="youth"?"الشباب":u.sector==="women"?"الطالبات":"",TEAM_TITLES[u.team]||""].filter(Boolean).join(" — ");}
export function allowedAchievementUnits(actor,person,assignments){
 if(!achievementManager(actor)||actor.volunteerId===person.id)return [];
 const sector=sectorForGender(person.gender);
 const targets=[...assignments.map(a=>assignmentTarget(a)),{university:person.university||CENTRAL,sector,team:null}];
 const units=new Map();
 for(const t of targets){const u={university:t.university||CENTRAL,sector:t.sector||null,team:t.team||null};if(can(actor,"achievements.manage",u)){const key=JSON.stringify(u);units.set(key,{key,...u,title:unitTitle(u)});}}
 return [...units.values()];
}
// Choose an actual permitted destination; never accept a client-supplied scope.
export function contributionUnit(units,category){
 const teams={media:["media"],relations:["central-relations","university-relations"],technology:["technology"],finance:["finance"],programs:["central-activities","internal-activities"],competitions:["central-activities","internal-activities"],teams:["university-team","women-sector","leadership"],leadership:["university-team","women-sector","leadership"]};
 const preferred=teams[category]||[];
 return [...units].sort((a,b)=>{
   const score=u=>(preferred.includes(u.team)?100:0)+(u.team?10:0)+(u.sector?1:0);
   return score(b)-score(a)||a.key.localeCompare(b.key);
 })[0]||null;
}
export function validateContribution(input){
 if(typeof input.volunteerId!=="string"||!UUID.test(input.volunteerId))fail("اختر المتطوع.");
 const recordType=input.recordType;
 if(!["work","honor"].includes(recordType))fail("اختر نوع التسجيل.");
 const categories=recordType==="work"?WORK_CATEGORIES:HONORS;
 if(!Object.hasOwn(categories,input.category))fail("اختر نوع المساهمة أو الوسام.");
 // Only category and recipient are supplied by the manager. Date is Istanbul-local.
 return {recordType,category:input.category,title:categories[input.category],date:todayInIstanbul(),note:"",volunteerId:input.volunteerId};
}
const F=`c.id,c.volunteer_id AS "volunteerId",c.record_type AS "recordType",c.category,c.title,c.occurred_on::text AS date,c.unit,c.note,c.approved_by AS "approvedBy",c.approved_at AS "approvedAt",c.revoked_at AS "revokedAt"`;
export function createAchievementStore(getClient=getSql){
 const q=(...args)=>getClient().query(...args);
 return {
  async personRecords(isTest,id){
   const [manual,events]=await Promise.all([
    q(`SELECT ${F} FROM sahwa_contributions c WHERE is_test=$1 AND volunteer_id=$2 AND revoked_at IS NULL`,[isTest,id]),
    q(`SELECT e.id,e.title,e.event_date::text AS date,e.university,e.sector,e.team,
      CASE WHEN e.responsible_id=$2::uuid THEN 'lead' ELSE 'member' END AS role
      FROM sahwa_events e
      WHERE e.is_test=$1 AND e.event_date<=$3::date
        AND (e.progress IS NULL OR e.progress='completed')
        AND (e.responsible_id=$2::uuid OR (e.progress='completed' AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(e.contribution_team) AS p
          WHERE p->>'id'=$2::text AND p->>'role'='member'
        )))`,[isTest,id,todayInIstanbul()])
   ]);
   return [...manual.map(r=>({...r,source:"manual",unitTitle:unitTitle(r.unit)})),...events.map(e=>({id:e.id,title:e.title,date:e.date,role:e.role,recordType:"work",category:"event",source:"event",unit:{university:e.university||CENTRAL,sector:e.sector,team:e.team},unitTitle:unitTitle({...e,university:e.university||CENTRAL})}))];
  },
  async one(isTest,id){return (await q(`SELECT ${F} FROM sahwa_contributions c WHERE is_test=$1 AND id=$2`,[isTest,id]))[0]||null;},
  async create(actor,record,unit){
   const id=randomUUID();
   const rows=await q(`WITH changed AS (
    INSERT INTO sahwa_contributions(id,volunteer_id,record_type,category,title,occurred_on,unit,note,is_test,approved_by)
    SELECT $1,v.id,$3,$4,$5,$6,$7::jsonb,$8,$9,$10 FROM sahwa_volunteers v
    WHERE v.id=$2 AND v.is_test=$9 AND sahwa_scope_allows($11::jsonb,'achievements.manage',$7::jsonb->>'university',$7::jsonb->>'sector',$7::jsonb->>'team')
    ON CONFLICT DO NOTHING RETURNING id
   ), logged AS (INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,target_volunteer,details,is_test)
     SELECT $12,$10,$13,'achievement.record',$2,$14::jsonb,$9 FROM changed RETURNING id)
    SELECT id FROM changed`,[id,record.volunteerId,record.recordType,record.category,record.title,record.date,JSON.stringify(unit),record.note,actor.isTest,actor.fullName,JSON.stringify(actor.permissions),randomUUID(),actor.volunteerId,JSON.stringify({recordId:id,title:record.title,category:record.category,unit})]);
   if(!rows.length)fail("هذه المساهمة أو الوسام مسجل بالفعل، أو أن النطاق غير متاح.",409);
   return id;
  },
  async revoke(actor,id,reason){
   const rows=await q(`WITH changed AS (UPDATE sahwa_contributions c SET revoked_at=now(),revoked_reason=$3 WHERE id=$1 AND is_test=$2 AND revoked_at IS NULL AND sahwa_scope_allows($4::jsonb,'achievements.manage',unit->>'university',unit->>'sector',unit->>'team') RETURNING id,volunteer_id,title),
    logged AS (INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,target_volunteer,details,is_test) SELECT $5,$6,$7,'achievement.revoke',volunteer_id,jsonb_build_object('recordId',id,'title',title,'reason',$3::text),$2 FROM changed RETURNING id)
    SELECT id FROM changed`,[id,actor.isTest,reason,JSON.stringify(actor.permissions),randomUUID(),actor.fullName,actor.volunteerId]);
   if(!rows.length)fail("السجل غير متاح أو تم تصحيحه بالفعل.",409);
  }
 };
}
export const achievementStore=createAchievementStore();
