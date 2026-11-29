import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {initialFinance,applyFinance,financeSummary,requestAmounts} from "../server/platform/finance-model.js";
import {buildPermissions} from "../server/platform/access.js";
import {financeUnits,requestUnits} from "../server/platform/finance-policy.js";
import {createFinanceStore} from "../server/platform/finance-store.js";
import {testDatabase} from "./helpers/database.js";
const make=(role,kind="account")=>{const a={id:randomUUID(),accountId:randomUUID(),volunteerId:kind==="owner"?null:randomUUID(),kind,status:"نشط",fullName:role||"المسؤول العام",university:"استنيا",sector:"youth",isTest:true,assignments:role?[{roleId:role,university:role.startsWith("university-")?"استنيا":null,sector:role==="university-youth-lead"?"youth":null}]:[],grants:[]};a.permissions=buildPermissions(a);return a;};
const date="2026-11-29",unitId="u:استنيا",doc={name:"invoice.pdf",type:"application/pdf",data:Buffer.from("%PDF-1.4\n").toString("base64")};
function setup(){
 const owner=make(null,"owner"),finance=make("finance-lead"),member=make("university-youth-lead"),other=make("media-member"),media=make("media-lead");
 const people=[finance,member,other,media].map(a=>({id:a.volunteerId,status:a.status,university:a.university}));
 const units=financeUnits(people);let state=initialFinance();const ctx={units,people};
 const act=(actor,action,fields={})=>{state=applyFinance(state,actor,{commandId:randomUUID(),action,...fields},ctx).state;return state;};
 const current=()=>state;
 act(finance,"opening-propose",{sources:[{name:"Lira",currency:"TRY",amount:"7515"}],date,note:"fixture delivery"});
 assert.equal(financeSummary(state).TRY.owned,0);assert.throws(()=>act(finance,"opening-confirm"),e=>e.status===403);
 act(owner,"opening-confirm");assert.equal(financeSummary(state).TRY.owned,751500);assert.equal(financeSummary(state).USD.owned,0);assert.throws(()=>act(owner,"opening-confirm"));
 const walletId=state.wallets.find(w=>w.currency==="TRY").id;
 return {owner,finance,member,other,media,ctx,act,current,walletId};
}
test("default leaders request for real assignments, exceptions only affect new requests",()=>{
 const {owner,finance,member,other,media,ctx,act,current,walletId}=setup();
 assert.deepEqual(requestUnits(member,current(),ctx.units).map(u=>u.id),[unitId]);assert.deepEqual(requestUnits(other,current(),ctx.units),[]);
 assert.deepEqual(requestUnits(media,current(),ctx.units).map(u=>u.id),["c:media"]);assert.deepEqual(requestUnits(owner,current(),ctx.units).map(u=>u.id),["c:leadership"]);
 const input={unitId,currency:"TRY",amount:"500",title:"Event",details:"Supplies",needDate:date};
 assert.throws(()=>act(other,"request",input),e=>e.status===403);assert.throws(()=>act(media,"request",input),e=>e.status===403);
 act(member,"request",input);const id=current().requests[0].id;
 act(finance,"request-access",{personId:member.volunteerId,enabled:false});assert.deepEqual(requestUnits(member,current(),ctx.units),[]);
 assert.throws(()=>act(member,"request",input),e=>e.status===403);
 assert.throws(()=>act(owner,"review",{id,decision:"approve",amount:"500"}),e=>e.status===403);
 act(finance,"reserve",{currency:"TRY",amount:"7300"});assert.throws(()=>act(finance,"review",{id,decision:"approve",amount:"500"}),e=>e.status===409);
 act(finance,"reserve",{currency:"TRY",amount:"1000"});act(finance,"review",{id,decision:"approve",amount:"500"});
 assert.equal(financeSummary(current()).TRY.committed,50000);assert.equal(financeSummary(current()).TRY.expenses,0);assert.equal(financeSummary(current()).TRY.available,601500);
 assert.throws(()=>act(finance,"deliver",{id,amount:"500",walletId,personId:member.volunteerId,date,method:"cash"}));
 act(finance,"pay",{id,walletId,amount:"420",date,document:doc,close:true});
 const s=financeSummary(current()).TRY;assert.equal(s.owned,709500);assert.equal(s.expenses,42000);assert.equal(s.committed,0);assert.equal(current().requests[0].status,"complete");
 assert.throws(()=>act(finance,"pay",{id,walletId,amount:"420",date,document:doc}));
 act(finance,"request-access",{personId:member.volunteerId,enabled:true});assert.equal(requestUnits(member,current(),ctx.units).length,1);
 act(finance,"request-access",{personId:other.volunteerId,enabled:true});assert.deepEqual(requestUnits(other,current(),ctx.units).map(u=>u.id),["c:media"]);assert.throws(()=>act(other,"request",input),e=>e.status===403);act(other,"request",{...input,unitId:"c:media"});act(finance,"request-access",{personId:other.volunteerId,enabled:false});assert.equal(requestUnits(other,current(),ctx.units).length,0);
});
test("new finance is TRY only and actual legacy exchange preserves accounting",()=>{
 const {finance,member,ctx,act,current}=setup();
 assert.throws(()=>act(member,"request",{unitId,currency:"EUR",amount:"100",title:"Invalid",details:"Test",needDate:date}));
 assert.throws(()=>act(finance,"income",{currency:"EUR",amount:"100",title:"Invalid",date}));
 assert.throws(()=>act(finance,"wallet",{currency:"USD",name:"Invalid"}));
 assert.throws(()=>act(finance,"reserve",{currency:"EUR",amount:"10"}));
 const old=structuredClone(current());const usd=randomUUID();old.wallets.push({id:usd,name:"Legacy USD",currency:"USD"});old.ledger.push({id:randomUUID(),type:"opening",currency:"USD",amount:40000,walletId:usd,date});
 const command={commandId:randomUUID(),action:"exchange-legacy",walletId:usd,amount:"400",toAmount:"16000",fee:"0",date,note:"Actual conversion"};
 let result=applyFinance(old,finance,command,ctx);
 assert.equal(financeSummary(result.state).USD.owned,0);assert.equal(financeSummary(result.state).TRY.owned,2351500);assert.equal(financeSummary(result.state).TRY.income,0);
 assert.equal(applyFinance(result.state,finance,{...command,revision:99},ctx).duplicate,true);
 assert.throws(()=>applyFinance(result.state,finance,{...command,amount:"101"},ctx));
 result=applyFinance(result.state,finance,{commandId:randomUUID(),action:"correction",id:result.state.ledger.at(-1).id,date,note:"Reverse test"},ctx);
 assert.equal(financeSummary(result.state).USD.owned,40000);assert.equal(financeSummary(result.state).TRY.owned,751500);
});
test("owner may submit but never self-approve; finance operator's own request requires independent approval",()=>{
 const {owner,finance,act,current,walletId}=setup();
 act(owner,"request",{unitId:"c:leadership",currency:"TRY",amount:"100",title:"Owner",details:"Test",needDate:date});let id=current().requests[0].id;
 act(finance,"review",{id,decision:"approve",amount:"100"});act(finance,"pay",{id,walletId,amount:"100",date,document:doc,close:true});
 act(finance,"request",{unitId:"c:finance",currency:"TRY",amount:"100",title:"Own",details:"Test",needDate:date});id=current().requests[1].id;
 assert.throws(()=>act(finance,"review",{id,decision:"approve",amount:"100"}),e=>e.status===403);
 act(finance,"review",{id,decision:"escalate",note:"Independent approval"});act(owner,"review",{id,decision:"approve",amount:"100"});act(finance,"pay",{id,walletId,amount:"100",date,document:doc,close:true});
 assert.equal(financeSummary(current()).TRY.expenses,20000);
});
test("legacy settlements remain reconcilable without requiring new budgets",()=>{
 const {member,finance,ctx,act,current,walletId}=setup();
 act(member,"request",{unitId,currency:"TRY",amount:"500",title:"Legacy",details:"Test",needDate:date});const id=current().requests[0].id;
 delete current().requests[0].simple;
 act(finance,"review",{id,decision:"approve",amount:"500"});act(finance,"deliver",{id,amount:"500",walletId,personId:member.volunteerId,date,method:"cash"});assert.equal(financeSummary(current()).TRY.owned,751500);
 act(member,"proof",{id,spent:"420",returned:"80",document:doc});act(finance,"settle",{id,walletId,date});assert.equal(requestAmounts(current(),current().requests[0]).outstanding,0);assert.equal(financeSummary(current()).TRY.expenses,42000);
});
test("financial storage detects concurrent updates and keeps realm data separate",async()=>{
 const {db,sql}=await testDatabase();try{const store=createFinanceStore(()=>sql),actor=make(null,"owner");const a=await store.load(true);const s={...a.state,reserve:{TRY:0,USD:0}};await store.commit(actor,a.revision,s,"test",{});await assert.rejects(store.commit(actor,a.revision,s,"test",{}),e=>e.status===409);assert.equal((await store.load(false)).revision,0);assert.equal((await store.load(true)).state.reserve.EUR,0);assert.equal((await db.query("SELECT count(*)::int AS n FROM sahwa_audit_log WHERE action='finance.test'")).rows[0].n,1);}finally{await db.close();}
});
