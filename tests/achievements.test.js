import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {journey} from "../shared/achievements.js";
import {testDatabase,person} from "./helpers/database.js";
import {createAchievementStore,allowedAchievementUnits,validateContribution,contributionUnit} from "../server/platform/achievements.js";
import {todayInIstanbul} from "../shared/team-options.js";
import {buildPermissions} from "../server/platform/access.js";
const actor=(role,university=null,sector=null)=>{const a={kind:role?"account":"owner",status:"نشط",isTest:false,volunteerId:role?randomUUID():null,fullName:"المسؤول",assignments:role?[{roleId:role,university,sector}]:[],grants:[]};a.permissions=buildPermissions(a);return a;};
test("milestones count work only and an event lead counts once",()=>{
 const records=Array.from({length:5},(_,i)=>({id:String(i),recordType:"work",category:i===0?"event":"media",role:i===0?"lead":null,date:"2025-01-0"+(i+1)}));
 const j=journey([...records,{id:"honor",recordType:"honor",category:"media",date:"2025-01-06"}]);assert.equal(j.total,5);assert.equal(j.events,1);assert.equal(j.led,1);assert.equal(j.honors.length,1);assert.equal(j.earned[0].count,5);assert.equal(j.next.count,10);
});
test("scope limits manual recording to real appointments and prevents self-recording",()=>{
 const lead=actor("media-lead"),p={id:randomUUID(),university:"استنيا",gender:"شاب"},assignments=[{roleId:"media-member",university:null,sector:null}];
 assert.equal(allowedAchievementUnits(lead,p,assignments).length,1);assert.deepEqual(allowedAchievementUnits(lead,p,[]),[]);assert.deepEqual(allowedAchievementUnits(lead,{...p,id:lead.volunteerId},assignments),[]);
 assert.deepEqual(allowedAchievementUnits(actor("media-member"),p,assignments),[]);
});
test("manual work and honors are deduplicated, audited, revocable and realm-isolated",async()=>{
 const {db,sql,store}=await testDatabase();try{
 const owner=actor(),p=await store.createVolunteer(person({fullName:"متطوع"})),s=createAchievementStore(()=>sql);
 const record=validateContribution({volunteerId:p.id,recordType:"work",category:"media",title:"تصميم منشور",date:"2025-01-01"}),unit={university:"*central*",sector:null,team:"media"};
 const id=await s.create(owner,record,unit);await assert.rejects(s.create(owner,record,unit),e=>e.status===409);
 assert.equal(journey(await s.personRecords(false,p.id)).total,1);assert.equal((await s.personRecords(true,p.id)).length,0);
 await s.create(owner,{...record,recordType:"honor",category:"media",title:"تقدير"},unit);
 assert.equal(journey(await s.personRecords(false,p.id)).total,1);
 await s.revoke(owner,id,"تصحيح");assert.equal(journey(await s.personRecords(false,p.id)).total,0);assert.ok((await s.one(false,id)).revokedAt);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM sahwa_audit_log WHERE action LIKE 'achievement.%'")).rows[0].n,3);
 }finally{await db.close();}
});

test("simple record uses server date, fixed title and empty note, and auto-selects a permitted unit",()=>{
 const id=randomUUID(),record=validateContribution({volunteerId:id,recordType:"work",category:"media",title:"forged",date:"2020-01-01",note:"forged"});
 assert.equal(record.title,"الإعلام المركزي");assert.equal(record.date,todayInIstanbul());assert.equal(record.note,"");
 const campus={key:"a",university:"استنيا",sector:"women",team:"internal-activities"},media={key:"b",university:"*central*",sector:null,team:"media"};
 assert.equal(contributionUnit([campus,media],"media"),media);
 assert.equal(contributionUnit([campus],"media"),campus);
 assert.equal(contributionUnit([],"media"),null);
 assert.throws(()=>validateContribution({volunteerId:id,recordType:"honor",category:"fake"}));
});
