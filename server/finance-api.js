import { requireActor,forbidden } from "./platform/session.js";
import { json,readInput,errorResponse } from "./http.js";
import { TeamError } from "./team-data.js";
import { financeMode,financeUnits,requestUnits,defaultRequestUnits,possibleRequestUnits } from "./platform/finance-policy.js";
import { financeSummary,requestAmounts,applyFinance,STATES,walletBalances } from "./platform/finance-model.js";
import { FINANCE_FORM_SLUG,FINANCE_CORE_IDS } from "../shared/finance-form.js";
import { validateAnswers } from "./forms-api.js";
import { buildPermissions } from "./platform/access.js";
export function createFinanceHandler(teamStore,platformStore,financeStore){
 return async request=>{
  try{
   const actor=await requireActor(request,{teamStore,platformStore});
   const mode=financeMode(actor),{revision,state}=await financeStore.load(actor.isTest);
   const people=await platformStore.people(actor.isTest);
   const units=financeUnits(people,state.projects);
   const allowed=requestUnits(actor,state,units);
   const own=state.requests.filter(r=>r.requester.accountId===(actor.accountId||actor.id));
   const mine=new URL(request.url).searchParams.get("view")==="mine";
   const manager=mode!=="requester"&&!mine;
   const definition=(await platformStore.forms()).find(f=>f.slug===FINANCE_FORM_SLUG);
   const extraFields=(definition?.fields||[]).filter(f=>!FINANCE_CORE_IDS.has(f.id));
   const events=(await teamStore.listEvents(actor.isTest,actor.permissions)).map(e=>({id:e.id,title:e.title}));
   if(request.method==="GET"){
    const assignments=manager?await platformStore.assignments(actor.isTest):[];
    const eligible=mode==="operator"&&manager?(await Promise.all(people.filter(p=>p.status==="نشط"&&p.accountStatus==="active").map(async p=>{
      const candidate={kind:"account",status:p.status,volunteerId:p.id,assignments:assignments.filter(a=>a.volunteerId===p.id),grants:await platformStore.grantsOf(p.id)};
      candidate.permissions=buildPermissions(candidate);
      return {id:p.id,name:p.fullName,university:p.university,units:possibleRequestUnits(candidate,units),enabled:requestUnits(candidate,state,units).length>0,automatic:defaultRequestUnits(candidate,units).length>0,edited:(state.requestAllowances||[]).includes(p.id)||(state.requestExclusions||[]).includes(p.id)};
    }))).filter(p=>p.units.length):[];
    const requests=(manager?state.requests:own).map(r=>({...r,amounts:requestAmounts(state,r),transactions:state.ledger.filter(l=>l.requestId===r.id)}));
    return json({mode:mine?"requester":mode,accountId:actor.accountId,readOnly:Boolean(actor.preview),revision,allowedUnits:definition?.active?allowed:[],requests,states:STATES,events,form:{description:definition?.description||"",fields:extraFields},
     ...(manager?{units,eligible,people:mode==="operator"?people.filter(p=>p.status==="نشط").map(p=>({id:p.id,name:p.fullName,university:p.university})):[],wallets:state.wallets.map(w=>({...w,balance:walletBalances(state)[w.id]})),summary:financeSummary(state),ledger:state.ledger,opening:state.opening,reserve:state.reserve}:{}),
    });
   }
   if(request.method!=="POST")throw forbidden();
   const input=await readInput(request,1800*1024);
   if(!Number.isSafeInteger(input.revision))throw new TeamError("نسخة السجل غير صحيحة.");
   if(input.action==="request"){
     if(!definition?.active)throw forbidden("الطلب المالي غير متاح حاليًا.");
     input.extraAnswers=validateAnswers({fields:extraFields},input.extraAnswers);
     input.extraFields=extraFields;
   }
   if(input.action==="request-access"&&input.enabled===true&&mode==="operator"){
     const person=people.find(p=>p.id===input.personId&&p.status==="نشط"&&p.accountStatus==="active");
     if(!person)throw new TeamError("اختر شخصًا لديه حساب مفعّل.");
     const candidate={kind:"account",status:person.status,volunteerId:person.id,assignments:await platformStore.assignmentsOf(person.id),grants:await platformStore.grantsOf(person.id)};
     candidate.permissions=buildPermissions(candidate);
     if(!possibleRequestUnits(candidate,units).length)throw new TeamError("لا توجد جهة عمل فعلية لهذا الشخص.");
   }
   const result=applyFinance(state,actor,input,{units,people,events});
   if(result.duplicate)return json({saved:true,revision});
   if(input.revision!==revision)throw new TeamError("حدث تعديل آخر. حدّث الصفحة.",409,"CONFLICT");
   const next=await financeStore.commit(actor,revision,result.state,input.action,result.details);
   return json({saved:true,revision:next});
  }catch(error){return errorResponse(error);}
 };
}
