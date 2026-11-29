import { randomUUID,createHash } from "node:crypto";
import { TeamError,UUID } from "../team-data.js";
import { validateAttachment } from "./attachments.js";
import { financeMode,requestUnits } from "./finance-policy.js";
import { roleById } from "../../shared/platform-roles.js";
import { canAny } from "./access.js";
export const CURRENCIES=["TRY","USD"];
export const OPEN_STATES=["approved","delivered","settling"];
export const STATES={review:"قيد المراجعة",more:"بحاجة إلى استكمال",approved:"معتمد",rejected:"مرفوض",delivered:"تم تسليم المبلغ",settling:"بانتظار الفاتورة والتسوية",complete:"مكتمل",cancelled:"ملغي"};
export const initialFinance=()=>({wallets:[],ledger:[],budgets:[],requests:[],grants:[],projects:[],opening:null,limits:{TRY:{approval:0,allocation:0},USD:{approval:0,allocation:0}},reserve:{TRY:0,USD:0},commands:[]});
const fail=(message,status=400)=>{throw new TeamError(message,status);};
const forbid=()=>fail("لا تملك صلاحية لهذا الإجراء المالي.",403);
function amount(value,zero=false){
 const str=String(value??"").trim();
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(str))fail("أدخل مبلغًا صحيحًا بمنزلتين عشريتين كحد أقصى.");
 const [whole,frac=""]=str.split(".");
 const cents=Number(whole)*100+Number(frac.padEnd(2,"0"));
 if(!Number.isSafeInteger(cents)||cents<0||(!zero&&!cents))fail("المبلغ غير صحيح.");
 return cents;
}
function txt(v,label,max=300,required=true){const s=typeof v==="string"?v.trim():"";if(s.length>max||required&&!s)fail("راجع "+label+".");return s;}
function currency(v){if(!CURRENCIES.includes(v))fail("اختر العملة.");return v;}
function date(v,optional=false){if(!v&&optional)return "";if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail("تاريخ غير صحيح.");return v;}
const sum=(list,fn)=>list.reduce((n,x)=>n+fn(x),0);
const applies=(entry,c)=>entry.currency===c;
const reqLedger=(state,r)=>state.ledger.filter(l=>l.requestId===r.id);
export function requestAmounts(state,r){
 const rows=reqLedger(state,r);
 const delivered=sum(rows,l=>l.type==="delivery"?l.amount:0);
 const settled=sum(rows,l=>l.type==="settlement"?l.amount:0);
 const returned=sum(rows,l=>l.type==="return"?l.amount:0);
 const direct=sum(rows,l=>l.type==="expense"?l.amount:0);
 const open=OPEN_STATES.includes(r.status);
 return {delivered,settled,returned,direct,spent:settled+direct,outstanding:delivered-settled-returned,cashReserved:open?Math.max(0,r.approved-delivered-direct):0,budgetReserved:open?Math.max(0,r.approved-settled-direct-returned):0};
}
export function walletBalances(state){
 const balances=Object.fromEntries(state.wallets.map(w=>[w.id,0]));
 for(const l of state.ledger){
  const factor=l.type==="correction"?-1:1;
  const e=l.type==="correction"?state.ledger.find(x=>x.id===l.originalId):l;
  if(!e)fail("مرجع التصحيح غير صالح.");
  if(e.type==="transfer"){balances[e.walletId]-=factor*(e.amount+e.fee);balances[e.toWalletId]+=factor*e.toAmount;}
  if(["opening","income","return"].includes(e.type))balances[e.walletId]+=factor*e.amount;
  if(["expense","delivery"].includes(e.type))balances[e.walletId]-=factor*e.amount;
 }
 return balances;
}
export function budgetSummary(state,b){
 const rows=state.ledger.filter(l=>l.budgetId===b.id);
 let spent=0;
 for(const l of rows){const e=l.type==="correction"?state.ledger.find(x=>x.id===l.originalId):l;if(e&&["expense","settlement"].includes(e.type))spent+=(l.type==="correction"?-1:1)*e.amount;}
 const reserved=sum(state.requests.filter(r=>r.budgetId===b.id),r=>requestAmounts(state,r).budgetReserved);
 return {...b,spent,reserved,remaining:b.amount-spent-reserved};
}
export function financeSummary(state){
 const wallets=walletBalances(state);
 return Object.fromEntries(CURRENCIES.map(c=>{
  const cash=sum(state.wallets.filter(w=>w.currency===c),w=>wallets[w.id]);
  const requests=state.requests.filter(r=>r.currency===c);
  const custody=sum(requests,r=>requestAmounts(state,r).outstanding);
  const committed=sum(requests,r=>requestAmounts(state,r).cashReserved);
  let income=0,expenses=0;
  for(const l of state.ledger){
   const e=l.type==="correction"?state.ledger.find(x=>x.id===l.originalId):l;
   if(!e||!applies(e,c))continue;
   const factor=l.type==="correction"?-1:1;
   if(e.type==="income")income+=factor*e.amount;
   if(["expense","settlement"].includes(e.type))expenses+=factor*e.amount;
   if(e.type==="transfer")expenses+=factor*e.fee;
  }
  return [c,{cash,custody,owned:cash+custody,committed,reserve:state.reserve[c],available:cash-committed-state.reserve[c],income,expenses}];
 }));
}
function assertInvariants(state){
 for(const n of Object.values(walletBalances(state)))if(!Number.isSafeInteger(n)||n<0)fail("لا يكفي رصيد مصدر الأموال.",409);
 for(const c of CURRENCIES){const s=financeSummary(state)[c];if(s.available<0||s.custody<0||!Number.isSafeInteger(s.owned))fail("العملية تتجاوز الأموال المتاحة أو المحجوزة.",409);}
 for(const b of state.budgets){const s=budgetSummary(state,b);if(s.remaining<0||s.spent<0)fail("العملية تتجاوز الميزانية.",409);}
 for(const r of state.requests){const a=requestAmounts(state,r);if(a.outstanding<0||a.delivered+a.direct>r.approved||a.spent>r.approved||(["complete","cancelled"].includes(r.status)&&a.outstanding!==0))fail("تسوية الطلب غير متوازنة.",409);}
}
function docs(input,required=false){
 const evidence=validateAttachment(input.document,"الإثبات");
 const alternative=txt(input.alternative,"سبب الإثبات البديل",600,false);
 if(required&&!evidence)fail("أرفق فاتورة أو إثباتًا بديلًا.");
 if(input.evidenceKind==="alternative"&&!alternative)fail("اذكر سبب قبول الإثبات البديل.");
 return {document:evidence,alternative,evidenceKind:input.evidenceKind==="alternative"?"alternative":"invoice"};
}
function unit(id,units){const u=units.find(x=>x.id===id);if(!u)fail("اختر جهة معتمدة.");return u;}
function findWallet(state,id,c){const w=state.wallets.find(w=>w.id===id);if(!w||c&&w.currency!==c)fail("مصدر الأموال أو العملة غير صحيح.");return w;}
function findBudget(state,id,u,c,on){
 const b=state.budgets.find(b=>b.id===id);
 if(!b||b.unitId!==u||b.currency!==c||b.from&&on<b.from||b.to&&on>b.to)fail("اختر ميزانية معتمدة لهذه الجهة والفترة والعملة.");
 return b;
}
function checkAllocated(state,c){
 const allocated=sum(state.budgets.filter(b=>b.currency===c),b=>b.amount);
 if(allocated>state.limits[c].allocation)fail("تتجاوز الميزانيات سقف التخصيص المعتمد.",409);
 const remaining=sum(state.budgets.filter(b=>b.currency===c),b=>b.amount-budgetSummary(state,b).spent);
 const totals=financeSummary(state)[c];
 if(remaining>totals.owned-totals.reserve)fail("التخصيص يتجاوز الأموال المملوكة بعد الاحتياطي.",409);
}
function actorStamp(actor){return {id:actor.volunteerId||null,accountId:actor.accountId||actor.id,name:actor.fullName};}
function isSelf(actor,r){return r.requester.accountId===(actor.accountId||actor.id)||Boolean(actor.volunteerId&&r.requester.id===actor.volunteerId);}
function addNote(r,actor,kind,message=""){r.history.push({id:randomUUID(),actor:actorStamp(actor),kind,message,at:new Date().toISOString()});}
function entry(state,actor,command,fields){
 const row={id:randomUUID(),reference:"F-"+String(state.ledger.length+1).padStart(6,"0"),createdAt:new Date().toISOString(),actor:actorStamp(actor),commandId:command,...fields};
 state.ledger.push(row);return row;
}
export function applyFinance(original,actor,input,{units,people,events=[]}){
 const state=structuredClone(original);const mode=financeMode(actor);
 const action=input.action;const command=input.commandId;
 if(typeof command!=="string"||!UUID.test(command))fail("معرف العملية غير صحيح.");
 const {revision:_revision,...payload}=input;
 const digest=createHash("sha256").update(JSON.stringify(payload)).digest("hex");
 const prior=state.commands.find(c=>c.id===command);
 if(prior){if(prior.accountId!==(actor.accountId||actor.id)||prior.action!==action||prior.digest!==digest)fail("معرف العملية مستخدم لطلب مختلف.",409);return {state:original,duplicate:true,details:{}};}
 const op=()=>{if(mode!=="operator")forbid();};
 const oversight=()=>{if(mode!=="oversight"||!canAny(actor,"finance.authorize"))forbid();};
 const own=r=>{if(!isSelf(actor,r)||actor.kind!=="account")forbid();};
 const dateNow=new Date().toISOString().slice(0,10);
 const knownPerson=id=>people.some(p=>p.id===id&&!p.archivedAt&&p.status==="نشط");
 const getEvent=id=>{if(!id)return null;if(!events.some(e=>e.id===id))fail("الفعالية غير متاحة.");return id;};
 let details={};
 if(action==="limits"){
  oversight();const c=currency(input.currency);state.limits[c]={approval:amount(input.approval,true),allocation:amount(input.allocation,true)};
  if(sum(state.budgets.filter(b=>b.currency===c),b=>b.amount)>state.limits[c].allocation)fail("خفض الميزانيات أولًا قبل خفض سقفها.");
  details={currency:c};
 }else if(action==="opening-propose"){
  op();if(state.opening?.approvedAt||state.ledger.length)fail("تم تسجيل الرصيد الافتتاحي بالفعل.",409);
  if(!Array.isArray(input.sources)||!input.sources.length||input.sources.length>30)fail("أدخل مصادر الرصيد الفعلي.");
  state.opening={sources:input.sources.map(s=>({id:randomUUID(),name:txt(s.name,"اسم المصدر",100),currency:currency(s.currency),amount:amount(s.amount,true)})),proposedBy:actorStamp(actor),date:date(input.date),note:txt(input.note,"تفاصيل التسليم",600),approvedAt:null};
  if(new Set(state.opening.sources.map(s=>s.currency+"|"+s.name)).size!==state.opening.sources.length)fail("مصادر مكررة.");
 }else if(action==="opening-confirm"){
  oversight();if(!state.opening||state.opening.approvedAt||state.ledger.length)fail("لا يوجد رصيد افتتاحي ينتظر الاعتماد.",409);
  if(state.opening.proposedBy.accountId===(actor.accountId||actor.id))forbid();
  for(const w of state.opening.sources){state.wallets.push({id:w.id,name:w.name,currency:w.currency});if(w.amount)entry(state,actor,command,{type:"opening",title:"رصيد افتتاحي — "+w.name,amount:w.amount,currency:w.currency,walletId:w.id,date:state.opening.date,note:state.opening.note});}
  state.opening.approvedAt=new Date().toISOString();state.opening.approvedBy=actorStamp(actor);
 }else if(action==="wallet"){
  op();if(!state.opening?.approvedAt)fail("اعتمد الرصيد الافتتاحي أولًا.");
  const name=txt(input.name,"اسم المصدر",100),c=currency(input.currency);
  if(state.wallets.some(w=>w.name===name&&w.currency===c))fail("المصدر موجود بالفعل.");
  state.wallets.push({id:randomUUID(),name,currency:c});
 }else if(action==="project"){
  op();const name=txt(input.name,"اسم المشروع",120);if(state.projects.some(p=>p.title===name))fail("المشروع موجود بالفعل.");state.projects.push({id:"p:"+randomUUID(),title:name});
 }else if(action==="reserve"){
  op();const c=currency(input.currency);state.reserve[c]=amount(input.amount,true);details={currency:c,reason:txt(input.reason,"سبب تعديل الاحتياطي",600)};checkAllocated(state,c);
 }else if(action==="budget"){
  op();const u=unit(input.unitId,units),c=currency(input.currency);const n=amount(input.amount,true);
  let b=input.id?state.budgets.find(x=>x.id===input.id):null;if(input.id&&!b)fail("الميزانية غير موجودة.");
  const from=date(input.from,true),to=date(input.to,true);if(from&&to&&from>to)fail("الفترة غير صحيحة.");
  if(b&&(b.currency!==c||b.unitId!==u.id))fail("لا يمكن تغيير عملة الميزانية أو جهتها.");
  const next={id:b?.id||randomUUID(),unitId:u.id,title:u.title,currency:c,amount:n,from,to,note:txt(input.note,"الملاحظات",600,false)};
  if(b)Object.assign(b,next);else state.budgets.push(next);
  checkAllocated(state,c);details={budgetId:next.id,unit:u.title,currency:c};
 }else if(action==="grant"){
  op();const role=input.roleId,person=input.personId;if(Boolean(role)===Boolean(person)||role&&!roleById(role)||person&&!knownPerson(person))fail("اختر دورًا أو شخصًا صالحًا.");
  const u=input.unitId?unit(input.unitId,units):null;
  if(person&&!u)fail("حدد الجهة للشخص المفوض.");
  if(state.grants.some(g=>g.roleId===(role||null)&&g.personId===(person||null)&&g.unitId===(u?.id||null)))fail("الصلاحية موجودة بالفعل.");
  const id=randomUUID();state.grants.push({id,roleId:role||null,personId:person||null,unitId:u?.id||null});details={grantId:id};
 }else if(action==="revoke"){
  op();if(!state.grants.some(g=>g.id===input.id))fail("الصلاحية غير موجودة.");state.grants=state.grants.filter(g=>g.id!==input.id);details={grantId:input.id};
 }else if(action==="request"){
  const u=requestUnits(actor,state,units).find(x=>x.id===input.unitId);if(!u)forbid();
  const r={id:randomUUID(),title:txt(input.title,"عنوان الطلب",160),unitId:u.id,unitTitle:u.title,currency:currency(input.currency),requested:amount(input.amount),approved:0,details:txt(input.details,"تفاصيل المصروف",3000),needDate:date(input.needDate),eventId:getEvent(input.eventId),requester:{...actorStamp(actor),roles:actor.assignments.map(a=>a.roleId),university:actor.university,sector:actor.sector},document:validateAttachment(input.document),extraAnswers:input.extraAnswers||{},extraFields:input.extraFields||[],status:"review",escalated:false,budgetId:null,createdAt:new Date().toISOString(),history:[],proof:null,reason:""};
  addNote(r,actor,"request");state.requests.push(r);details={requestId:r.id,title:r.title};
 }else if(["review","request-more","proof","deliver","pay","settle","cancel","note"].includes(action)){
  const r=state.requests.find(r=>r.id===input.id);if(!r)fail("الطلب غير موجود.",404);const a=requestAmounts(state,r);
  details={requestId:r.id,title:r.title};
  if(action==="note"){
   if(mode!=="operator"&&mode!=="oversight")own(r);addNote(r,actor,"note",txt(input.note,"الملاحظة",1000));
  }else if(action==="request-more"){
   own(r);if(r.status!=="more")fail("لا يحتاج الطلب إلى استكمال حاليًا.");
   r.details=txt(input.details,"المعلومات",3000);if(input.document)r.document=validateAttachment(input.document);
   r.status="review";addNote(r,actor,"request-more");
  }else if(action==="review"){
   if(mode!=="operator"&&mode!=="oversight")forbid();
   if(isSelf(actor,r)&&!(mode==="operator"&&input.decision==="escalate"))forbid();
   if(!["review","more"].includes(r.status))fail("الطلب لا ينتظر المراجعة.");
   if(mode==="oversight"){oversight();if(!r.escalated)forbid();}
   const decision=input.decision;const note=txt(input.note,"سبب القرار",1000,decision!=="approve");
   if(decision==="escalate"){op();r.escalated=true;r.status="review";}
   else if(decision==="reject"){r.status="rejected";r.reason=note;}
   else if(decision==="more"){r.status="more";r.reason=note;}
   else if(decision==="approve"){
    const approved=amount(input.amount);if(approved>r.requested)fail("المبلغ المعتمد أكبر من المطلوب.");
    if(mode==="operator"&&approved>state.limits[r.currency].approval)fail("المبلغ يتجاوز تفويضك. أحل الطلب للاعتماد.",409);
    if(!state.opening?.approvedAt)fail("اعتمد الرصيد الافتتاحي أولًا.");
    const b=findBudget(state,input.budgetId,r.unitId,r.currency,r.needDate);
    r.budgetId=b.id;r.approved=approved;r.status="approved";r.reason=note;
   }else fail("قرار غير صحيح.");
   addNote(r,actor,decision,note);
  }else if(action==="cancel"){
   if(mode==="requester")own(r);else if(mode==="oversight")forbid();
   if(!["review","more","approved"].includes(r.status)||a.delivered||a.spent)fail("لا يمكن إلغاء طلب سبق الصرف عليه.");
   r.status="cancelled";addNote(r,actor,"cancel",txt(input.note,"سبب الإلغاء",600));
  }else if(action==="proof"){
   own(r);if(!["delivered","settling"].includes(r.status)||!a.outstanding)fail("لا توجد أموال بانتظار التسوية.");
   const spent=amount(input.spent,true),returned=amount(input.returned,true);if(!spent&&!returned||spent+returned>a.outstanding)fail("المبالغ تتجاوز المال المسلم.");
   r.proof={spent,returned,...docs(input,spent>0),note:txt(input.note,"التفاصيل",600,false),at:new Date().toISOString()};r.status="settling";addNote(r,actor,"proof");
  }else{
   if(action==="settle"&&isSelf(actor,r))forbid();
   if(action==="settle"&&mode==="oversight"){oversight();if(!r.escalated||!r.requester.roles.includes("finance-lead"))forbid();}else op();
   if(!OPEN_STATES.includes(r.status))fail("الطلب غير معتمد أو مكتمل.");
   if(action==="deliver"){
    const n=amount(input.amount);if(n>a.cashReserved)fail("المبلغ يتجاوز الجزء المعتمد غير المسلم.");
    const w=findWallet(state,input.walletId,r.currency);const personId=input.personId;if(!knownPerson(personId)||personId!==r.requester.id)fail("اختر مقدم الطلب مستلمًا للأموال.");
    entry(state,actor,command,{type:"delivery",title:r.title,requestId:r.id,budgetId:r.budgetId,unitId:r.unitId,eventId:r.eventId,personId,amount:n,currency:r.currency,walletId:w.id,date:date(input.date),method:txt(input.method,"طريقة التسليم",100),document:validateAttachment(input.document)});
    r.status="delivered";addNote(r,actor,"deliver");
   }else if(action==="pay"){
    const n=amount(input.amount);if(n>a.cashReserved)fail("المبلغ يتجاوز الجزء المعتمد غير المصروف.");
    const w=findWallet(state,input.walletId,r.currency);
    entry(state,actor,command,{type:"expense",title:r.title,requestId:r.id,budgetId:r.budgetId,unitId:r.unitId,eventId:r.eventId,amount:n,currency:r.currency,walletId:w.id,date:date(input.date),...docs(input,true)});
    if(input.close===true){if(a.outstanding)fail("توجد أموال لم تتم تسويتها.");r.status="complete";}
    addNote(r,actor,"pay");
   }else if(action==="settle"){
    if(!r.proof)fail("لا توجد مستندات مقدمة للمراجعة.");
    if(input.reject===true){r.proof=null;r.status="delivered";addNote(r,actor,"proof-rejected",txt(input.note,"سبب طلب الاستكمال",600));}
    else{
     const p=r.proof;if(p.spent+p.returned>a.outstanding)fail("المبالغ لم تعد مطابقة للرصيد المسلم.");
     const common={title:r.title,requestId:r.id,budgetId:r.budgetId,unitId:r.unitId,eventId:r.eventId,personId:r.requester.id,currency:r.currency,date:date(input.date)};
     if(p.spent)entry(state,actor,command,{...common,type:"settlement",amount:p.spent,document:p.document,alternative:p.alternative,evidenceKind:p.evidenceKind});
     if(p.returned){const w=findWallet(state,input.walletId,r.currency);entry(state,actor,command,{...common,type:"return",amount:p.returned,walletId:w.id,note:p.note});}
     r.proof=null;r.status=p.spent+p.returned===a.outstanding?"complete":"delivered";addNote(r,actor,"settle");
    }
   }
  }
 }else if(["income","expense","transfer","correction"].includes(action)){
  op();if(!state.opening?.approvedAt)fail("اعتمد الرصيد الافتتاحي أولًا.");
  if(action==="correction"){
   const e=state.ledger.find(x=>x.id===input.id);if(!e||e.requestId||!["income","expense","transfer"].includes(e.type)||state.ledger.some(l=>l.originalId===e.id))fail("هذه المعاملة تحتاج مراجعة خاصة ولا يمكن عكسها مباشرة.");
   entry(state,actor,command,{type:"correction",title:"تصحيح "+e.reference,originalId:e.id,currency:e.currency,amount:e.amount,budgetId:e.budgetId||null,unitId:e.unitId||null,date:date(input.date),note:txt(input.note,"سبب التصحيح",600)});
  }else{
   const w=findWallet(state,input.walletId),n=amount(input.amount);
   const common={title:txt(input.title,"عنوان المعاملة",160),currency:w.currency,walletId:w.id,amount:n,date:date(input.date),note:txt(input.note,"السبب",600),...docs(input,action==="expense")};
   if(action==="transfer"){
    const to=findWallet(state,input.toWalletId);if(to.id===w.id)fail("اختر مصدرًا آخر.");
    const targetAmount=amount(input.toAmount),fee=amount(input.fee||"0",true);
    if(to.currency===w.currency&&targetAmount!==n)fail("التحويل بين مصدرين بالعملة نفسها يجب أن يتطابق.");
    if(to.currency!==w.currency&&financeSummary(state)[w.currency].available<n+fee)fail("لا يكفي الرصيد المتاح للتحويل.");
    if(fee>state.limits[w.currency].approval)fail("الرسوم تتجاوز التفويض.");
    entry(state,actor,command,{...common,type:"transfer",toWalletId:to.id,toCurrency:to.currency,toAmount:targetAmount,fee,exchangeRate:targetAmount/n});
   }else{
    let b=null;let u=null;if(action==="expense"){if(input.personId&&(!knownPerson(input.personId)||input.personId===actor.volunteerId))fail("المصروف الشخصي يحتاج طلبًا واعتمادًا مستقلًا.",403);if(n>state.limits[w.currency].approval)fail("المصروف يتجاوز التفويض.");u=unit(input.unitId,units);b=findBudget(state,input.budgetId,u.id,w.currency,common.date);}
    entry(state,actor,command,{...common,type:action,budgetId:b?.id||null,unitId:u?.id||null,personId:action==="expense"?(input.personId||null):null,eventId:getEvent(input.eventId)});
   }
  }
 }else fail("إجراء غير معروف.");
 assertInvariants(state);
 state.commands.push({id:command,action,digest,accountId:actor.accountId||actor.id,at:new Date().toISOString()});
 const oldSummary=financeSummary(original),newSummary=financeSummary(state);
 const changedCurrencies=CURRENCIES.filter(c=>JSON.stringify(oldSummary[c])!==JSON.stringify(newSummary[c]));
 details={...details,...(changedCurrencies.length?{before:Object.fromEntries(changedCurrencies.map(c=>[c,oldSummary[c]])),after:Object.fromEntries(changedCurrencies.map(c=>[c,newSummary[c]]))}:{})};
 return {state,details};
}
