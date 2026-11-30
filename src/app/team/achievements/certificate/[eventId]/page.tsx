import {notFound} from "next/navigation";
import {requirePageActor} from "../../../../../../server/page-auth";
import {achievementStore} from "../../../../../../server/platform/achievements.js";
import ContributionCertificate from "../../../../../views/platform/ContributionCertificate";
export const metadata={title:"شهادة مشاركة تطوعية"};
export default async function Page({params}:{params:Promise<{eventId:string}>}){
 const actor=await requirePageActor(),{eventId}=await params;
 if(!actor.volunteerId)notFound();
 const records=await achievementStore.personRecords(actor.isTest,actor.volunteerId);
 const record=records.find((r:{id:string;source:string})=>r.id===eventId&&r.source==="event");
 if(!record)notFound();
 return <ContributionCertificate name={actor.fullName} title={record.title} date={record.date} role={record.role||"member"} unit={record.unitTitle}/>;
}
