import {notFound} from "next/navigation";
import {requirePageActor} from "../../../../../../server/page-auth";
import {achievementStore,achievementManager,allowedAchievementUnits} from "../../../../../../server/platform/achievements.js";
import {platformStore} from "../../../../../../server/platform/store.js";
import {can,isGlobalAdmin} from "../../../../../../server/platform/access.js";
import {journey,HONOR_IDENTITY} from "../../../../../../shared/achievements.js";
import {todayInIstanbul} from "../../../../../../shared/team-options.js";
import ContributionCertificate from "../../../../../views/platform/ContributionCertificate";
export const metadata={title:"شكر وتقدير"};
export default async function Page({params,searchParams}:{params:Promise<{eventId:string}>;searchParams:Promise<{person?:string}>}){
 const actor=await requirePageActor(),{eventId}=await params,{person}=await searchParams;
 let id=actor.volunteerId,name=actor.fullName,female=actor.sector==="women",managed=false;
 if(person&&person!==actor.volunteerId){
  if(!achievementManager(actor)||typeof person!=="string"||!/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(person))notFound();
  const people=await platformStore.people(actor.isTest,{includeArchived:isGlobalAdmin(actor)});
  const p=people.find((p:{id:string})=>p.id===person);if(!p)notFound();
  if(!allowedAchievementUnits(actor,p,await platformStore.assignmentsOf(p.id)).length)notFound();
  id=p.id;name=p.fullName;female=p.gender==="بنت";managed=true;
 }
 if(!id)notFound();
 const rows=await achievementStore.personRecords(actor.isTest,id);
 const records=managed&&!isGlobalAdmin(actor)?rows.filter(r=>can(actor,"achievements.manage",r.unit)):rows;
 const back=managed?"/team/workspace/achievements":"/team/account?tab=achievements";
 if(eventId==="appreciation"){if(!records.some(r=>r.recordType==="work"))notFound();return <ContributionCertificate name={name} title="" date={todayInIstanbul()} role="member" unit="" female={female} kind="appreciation" back={back}/>;}
 if(eventId.startsWith("level-")){
  if(managed&&!isGlobalAdmin(actor))notFound();
  const level=journey(records).earned.find(l=>String(l.count)===eventId.slice(6));if(!level)notFound();
  return <ContributionCertificate name={name} title={level.title} date={level.date} role="member" unit="" female={female} kind="level" back={back}/>;
 }
 const record=records.find(r=>r.id===eventId&&(r.source==="event"||r.recordType==="honor"));if(!record)notFound();
 const title=record.recordType==="honor"?(HONOR_IDENTITY as Record<string,{name:string}>)[record.category]?.name||record.title:record.title;
 return <ContributionCertificate name={name} title={title} date={record.date} role={record.role||"member"} unit={record.unitTitle} female={female} kind={record.recordType==="honor"?"honor":"event"} back={back}/>;
}
