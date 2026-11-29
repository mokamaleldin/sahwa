import {requireActor,forbidden} from "./platform/session.js";
import {mediaIssueAccess} from "./platform/access.js";
import {newMediaIssue,changeMediaIssue,presentIssue,MEDIA_STAGES,MEDIA_TYPES,MEDIA_FIELDS,MEDIA_TRANSITIONS} from "./platform/media-issues.js";
import {UUID,TeamError} from "./team-data.js";
import {json,readInput,errorResponse} from "./http.js";
export function createMediaHandler(teamStore,platformStore,mediaStore){
 return async request=>{
  try{
   const actor=await requireActor(request,{teamStore,platformStore}),access=mediaIssueAccess(actor);
   if(!access.view)throw forbidden();
   async function eligible(){
    const [people,assignments]=await Promise.all([platformStore.people(actor.isTest),platformStore.assignments(actor.isTest)]);
    const ids=new Set(assignments.filter(a=>["media-member","media-lead"].includes(a.roleId)).map(a=>a.volunteerId));
    return people.filter(p=>ids.has(p.id)&&p.status==="نشط"&&p.accountStatus==="active").map(p=>({id:p.id,name:p.fullName}));
   }
   if(request.method==="GET"){
    const params=new URL(request.url).searchParams,id=params.get("id");
    if(params.get("view")==="history"){if(!access.manage)throw forbidden();return json({history:await mediaStore.history(actor)});}
    if(id){if(!UUID.test(id))throw new TeamError("معرف القضية غير صحيح.");const row=await mediaStore.one(actor,id);const issue=row&&presentIssue(actor,{...row,supporterNames:await mediaStore.supporterNames(actor,row.data.likes)});if(!issue)throw new TeamError("القضية غير موجودة.",404);return json({issue});}
    const rows=await mediaStore.list(actor);const supporterNames=await mediaStore.supporterNames(actor,[...new Set(rows.flatMap(row=>row.data.likes))]);
    const issues=rows.map(row=>presentIssue(actor,{...row,supporterNames})).filter(Boolean).map(({attachment,comments,history,legacyResponse,legacyStatus,sources,angle,guidance,finalLink,...summary})=>({...summary,commentCount:comments.length}));
    return json({issues,access:{...access,manage:access.manage&&!actor.preview},stages:MEDIA_STAGES,types:MEDIA_TYPES,fields:MEDIA_FIELDS,transitions:MEDIA_TRANSITIONS,people:access.manage?await eligible():[]});
   }
   if(request.method!=="POST"||!access.participate)throw forbidden();
   const input=await readInput(request,1024*1024);
   if(typeof input.id!=="string"||!UUID.test(input.id))throw new TeamError("معرف القضية غير صحيح.");
   if(input.action==="create"){
    const {answers,data}=newMediaIssue(actor,input);
    const previous=await mediaStore.one(actor,input.id);
    if(previous){
      if(previous.data.author?.accountId!==actor.accountId||Object.keys(answers).some(k=>JSON.stringify(previous.answers[k],["name","type","data"])!==JSON.stringify(answers[k],["name","type","data"])))throw new TeamError("معرف القضية مستخدم.",409);
      return json({saved:true,id:input.id});
    }
    const id=await mediaStore.create(actor,input.id,answers,data);return json({saved:true,id},201);
   }
   const row=await mediaStore.one(actor,input.id);
   if(!row)throw new TeamError("القضية غير موجودة.",404);
   const changed=changeMediaIssue(actor,row,input,input.action==="manage"&&access.manage?await eligible():[]);
   if(changed.unchanged)return json({saved:true});
   if(!Number.isSafeInteger(input.revision)||input.revision!==row.revision)throw new TeamError("حدث تعديل آخر. حدّث الصفحة.",409,"CONFLICT");
   await mediaStore.update(actor,row.id,row.revision,changed,input.action);
   return json({saved:true});
  }catch(e){return errorResponse(e);}
 };
}
