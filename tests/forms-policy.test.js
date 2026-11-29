import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {buildPermissions} from "../server/platform/access.js";
import {formVisibleTo,mayReview,routeTargets,validateTargets} from "../server/platform/form-policy.js";
const actor=(role,university="استنيا",sector="youth")=>{const a={kind:"account",status:"نشط",volunteerId:randomUUID(),university,sector,assignments:role?[{roleId:role,university:role.startsWith("university-")||role==="internal-activities-lead"?university:null,sector}]:[],grants:[]};a.permissions=buildPermissions(a);return a;};
test("form audience combines sector and real role; recipients independent from administrator",()=>{
 const media=actor("media-member"),lead=actor("sahwa-lead"),campus=actor("university-youth-lead");
 const form={active:true,slug:"custom-media-form",audience:{scope:"central",sectors:["youth","women"],roles:["media-member","media-lead"]}};
 assert.equal(formVisibleTo(form,media),true);assert.equal(formVisibleTo(form,campus),false);
 const submission={routeTargets:[{personId:media.volunteerId}]};assert.equal(mayReview(media,submission),true);assert.equal(mayReview(lead,submission),false);
 assert.equal(mayReview(media,{...submission,formSlug:"complaints"}),false);
 assert.equal(formVisibleTo({...form,slug:"complaints"},media),false);
});
test("university ideas route to both matching leads and central ideas remain sector scoped",async()=>{
 const person=actor("university-women-lead","بيلجي","women");
 const form={slug:"activities-bank",routing:{by:"scope",university:"internal-activities-lead",central:"central-activities-lead"}};
 const targets=await routeTargets(form,person,{scope:"جامعي"},{},{roleId:"internal-activities-lead",university:"بيلجي",sector:"women"});
 assert.deepEqual(targets.map(t=>t.roleId),["internal-activities-lead","university-women-lead"]);
 assert.equal(mayReview(actor("internal-activities-lead","بيلجي","women"),{routeTargets:targets}),true);assert.equal(mayReview(actor("internal-activities-lead","بيلجي","youth"),{routeTargets:targets}),false);
 assert.equal(mayReview(actor("internal-activities-lead","استنيا","women"),{routeTargets:targets}),false);
 const central=await routeTargets(form,person,{scope:"مركزي"},{},{roleId:"central-activities-lead",university:null,sector:"women"});assert.equal(mayReview(actor("central-activities-lead","استنيا","youth"),{routeTargets:central}),false);
});
test("relations fallback and conditional routing are explicit",async()=>{
 const person=actor("university-youth-lead"),form={slug:"relations-bank",routing:{by:"scope"}},legacy={roleId:"university-relations-lead",university:person.university,sector:null};
 assert.equal((await routeTargets(form,person,{scope:"جامعي"},{assignments:async()=>[],people:async()=>[]},legacy))[0].roleId,"university-youth-lead");
 const target=actor("media-lead");const resolved=await routeTargets({routing:{by:"conditional",field:"target",cases:{a:[{personId:target.volunteerId}]}}},person,{target:"a"},{},{});assert.equal(mayReview(target,{routeTargets:resolved}),true);assert.throws(()=>validateTargets([]));
});
