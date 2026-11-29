import { requireActor,forbidden } from "./platform/session.js";
import { json,readInput,errorResponse } from "./http.js";
import { TeamError } from "./team-data.js";
import { financeMode,financeUnits,requestUnits } from "./platform/finance-policy.js";
import { financeSummary,budgetSummary,requestAmounts,applyFinance,STATES,walletBalances } from "./platform/finance-model.js";
import { PLATFORM_ROLES } from "../shared/platform-roles.js";
export function createFinanceHandler(teamStore,platformStore,financeStore){
 return async request=>{
  try{
   const actor=await requireActor(request,{teamStore,platformStore});
   const mode=financeMode(actor),{revision,state}=await financeStore.load(actor.isTest);
   const people=await platformStore.people(actor.isTest);
   const units=financeUnits(people,state.projects);
   const allowed=requestUnits(actor,state,units);
   const own=state.requests.filter(r=>r.requester.accountId===(actor.accountId||actor.id));
   const manager=mode!=="requester";
   const events=(await teamStore.listEvents(actor.isTest,actor.permissions)).map(e=>({id:e.id,title:e.title}));
   if(request.method==="GET"){
    const requests=(manager?state.requests:own).map(r=>({...r,amounts:requestAmounts(state,r),transactions:state.ledger.filter(l=>l.requestId===r.id)}));
    return json({mode,revision,allowedUnits:allowed,requests,states:STATES,events,
     ...(manager?{units,people:mode==="operator"?people.filter(p=>p.status==="نشط").map(p=>({id:p.id,name:p.fullName,university:p.university})):[],roles:PLATFORM_ROLES.map(r=>({id:r.id,title:r.title})),wallets:state.wallets.map(w=>({...w,balance:walletBalances(state)[w.id]})),summary:financeSummary(state),budgets:state.budgets.map(b=>budgetSummary(state,b)),ledger:state.ledger,grants:state.grants,limits:state.limits,opening:state.opening,reserve:state.reserve}:{}),
    });
   }
   if(request.method!=="POST")throw forbidden();
   const input=await readInput(request,1800*1024);
   if(!Number.isSafeInteger(input.revision))throw new TeamError("نسخة السجل غير صحيحة.");
   const result=applyFinance(state,actor,input,{units,people,events});
   if(result.duplicate)return json({saved:true,revision});
   if(input.revision!==revision)throw new TeamError("حدث تعديل آخر. حدّث الصفحة.",409,"CONFLICT");
   const next=await financeStore.commit(actor,revision,result.state,input.action,result.details);
   return json({saved:true,revision:next});
  }catch(error){return errorResponse(error);}
 };
}
