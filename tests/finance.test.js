import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {initialFinance,applyFinance,financeSummary,requestAmounts,budgetSummary} from "../server/platform/finance-model.js";
import {buildPermissions} from "../server/platform/access.js";
import {financeUnits,requestUnits} from "../server/platform/finance-policy.js";
import {createFinanceStore} from "../server/platform/finance-store.js";
import {testDatabase} from "./helpers/database.js";
const make=(role,kind="account")=>{const a={id:randomUUID(),accountId:randomUUID(),volunteerId:kind==="owner"?null:randomUUID(),kind,status:"نشط",fullName:role||"المسؤول العام",university:"استنيا",sector:"youth",isTest:true,assignments:role?[{roleId:role,university:role.startsWith("university-")?"استنيا":null,sector:role==="university-youth-lead"?"youth":null}]:[],grants:[]};a.permissions=buildPermissions(a);return a;};
const date="2026-11-29",unitId="u:استنيا",doc={name:"invoice.pdf",type:"application/pdf",data:Buffer.from("%PDF-1.4\n").toString("base64")};
function setup(){
 const owner=make(null,"owner"),finance=make("finance-lead"),member=make("university-youth-lead"),other=make(null);
 const people=[finance,member,other].map(a=>({id:a.volunteerId,status:a.status,university:a.university}));
 const units=financeUnits(people);
 let state=initialFinance();const ctx={units,people};
 const act=(actor,action,fields={})=>{state=applyFinance(state,actor,{commandId:randomUUID(),action,...fields},ctx).state;return state;};
 const current=()=>state;
 act(finance,"opening-propose",{sources:[{name:"source 1",currency:"TRY",amount:"105"},{name:"source 2",currency:"TRY",amount:"400"},{name:"source 3",currency:"TRY",amount:"7010"},{name:"source 4",currency:"USD",amount:"400"}],date,note:"fixture delivery"});
 assert.equal(financeSummary(state).TRY.owned,0);
 assert.throws(()=>act(finance,"opening-confirm"),e=>e.status===403);
 act(owner,"opening-confirm");assert.equal(financeSummary(state).TRY.owned,751500);assert.equal(financeSummary(state).USD.owned,40000);
 assert.throws(()=>act(owner,"opening-confirm"));
 act(owner,"limits",{currency:"TRY",approval:"1000",allocation:"7515"});act(owner,"limits",{currency:"USD",approval:"100",allocation:"400"});
 act(finance,"budget",{unitId,currency:"TRY",amount:"1000"});
 const budgetId=state.budgets[0].id,walletId=state.wallets.find(w=>w.name==="source 3").id;
 return {owner,finance,member,other,ctx,act,current,budgetId,walletId};
}
test("approval, custody, return, and expense are distinct; revocation preserves settlement",()=>{
 const {owner,finance,member,other,ctx,act,current,budgetId,walletId}=setup();
 const input={unitId,currency:"TRY",amount:"500",title:"Event",details:"Supplies",needDate:date};
 assert.throws(()=>act(member,"request",input),e=>e.status===403);
 act(finance,"grant",{personId:member.volunteerId,unitId});
 assert.throws(()=>act(other,"request",input),e=>e.status===403);
 act(member,"request",input);const id=current().requests[0].id;
 assert.throws(()=>act(owner,"review",{id,decision:"approve",amount:"500",budgetId}),e=>e.status===403);
 act(finance,"review",{id,decision:"approve",amount:"500",budgetId});
 assert.equal(financeSummary(current()).TRY.committed,50000);assert.equal(financeSummary(current()).TRY.expenses,0);
 act(finance,"deliver",{id,amount:"500",walletId,personId:member.volunteerId,date,method:"نقدًا"});
 assert.equal(financeSummary(current()).TRY.owned,751500);assert.equal(financeSummary(current()).TRY.custody,50000);
 act(finance,"revoke",{id:current().grants[0].id});assert.deepEqual(requestUnits(member,current(),ctx.units),[]);
 act(member,"proof",{id,spent:"420",returned:"80",document:doc});
 assert.throws(()=>act(other,"proof",{id,spent:"420",returned:"80",document:doc}),e=>e.status===403);
 act(finance,"settle",{id,walletId,date});
 const result=financeSummary(current()).TRY;
 assert.equal(result.owned,709500);assert.equal(result.expenses,42000);assert.equal(result.custody,0);assert.equal(result.committed,0);
 assert.equal(current().requests[0].status,"complete");assert.equal(budgetSummary(current(),current().budgets[0]).remaining,58000);
 assert.equal(requestAmounts(current(),current().requests[0]).outstanding,0);assert.throws(()=>act(finance,"settle",{id,walletId,date}));
});
test("transfer and reversal are paired; duplicate command cannot alter payload",()=>{
 const {finance,ctx,act,current,walletId}=setup(),usd=current().wallets.find(w=>w.currency==="USD").id;
 const command={commandId:randomUUID(),action:"transfer",walletId:usd,toWalletId:walletId,amount:"100",toAmount:"3500",fee:"1",title:"FX",date,note:"Actual rate"};
 let result=applyFinance(current(),finance,command,ctx);
 assert.equal(financeSummary(result.state).USD.owned,29900);assert.equal(financeSummary(result.state).TRY.owned,1101500);assert.equal(financeSummary(result.state).USD.expenses,100);
 assert.equal(applyFinance(result.state,finance,{...command,revision:99},ctx).duplicate,true);
 assert.throws(()=>applyFinance(result.state,finance,{...command,amount:"101"},ctx));
 result=applyFinance(result.state,finance,{commandId:randomUUID(),action:"correction",id:result.state.ledger.at(-1).id,date,note:"Reverse test"},ctx);
 assert.equal(financeSummary(result.state).USD.owned,40000);assert.equal(financeSummary(result.state).TRY.owned,751500);assert.equal(result.state.ledger.at(-1).type,"correction");
});
test("finance operator cannot approve or settle own request",()=>{
 const {owner,finance,act,current,budgetId,walletId}=setup();
 act(finance,"grant",{personId:finance.volunteerId,unitId});act(finance,"request",{unitId,currency:"TRY",amount:"100",title:"Own",details:"Test",needDate:date});
 const id=current().requests[0].id;
 assert.throws(()=>act(finance,"review",{id,decision:"approve",amount:"100",budgetId}),e=>e.status===403);
 act(finance,"review",{id,decision:"escalate",note:"Independent approval"});act(owner,"review",{id,decision:"approve",amount:"100",budgetId});
 act(finance,"deliver",{id,amount:"100",walletId,personId:finance.volunteerId,date,method:"نقدًا"});act(finance,"proof",{id,spent:"90",returned:"10",document:doc});
 assert.throws(()=>act(finance,"settle",{id,walletId,date}),e=>e.status===403);act(owner,"settle",{id,walletId,date});assert.equal(current().requests[0].status,"complete");
});
test("financial storage detects concurrent updates and keeps realm data separate",async()=>{
 const {db,sql}=await testDatabase();try{const store=createFinanceStore(()=>sql),actor=make(null,"owner");const a=await store.load(true);const s={...a.state,reserve:{TRY:0,USD:0}};await store.commit(actor,a.revision,s,"test",{});await assert.rejects(store.commit(actor,a.revision,s,"test",{}),e=>e.status===409);assert.equal((await store.load(false)).revision,0);assert.equal((await db.query("SELECT count(*)::int AS n FROM sahwa_audit_log WHERE action='finance.test'")).rows[0].n,1);}finally{await db.close();}
});
