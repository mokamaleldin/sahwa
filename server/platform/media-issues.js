import { randomUUID } from "node:crypto";
import { TeamError, UUID } from "../team-data.js";
import { validateAttachment } from "./attachments.js";
import { mediaIssueAccess } from "./access.js";
export const MEDIA_TITLE="بنك القضايا والأفكار الإعلامية";
export const MEDIA_STAGES={new:"جديد",reviewing:"قيد المراجعة",approved:"معتمد",working:"قيد العمل",published:"تم النشر",postponed:"مؤجل",rejected:"مرفوض"};
export const MEDIA_TYPES=["ريلز","فيديو","مقال","تصميم"];
export const MEDIA_CATEGORIES=["قضية إعلامية","ظاهرة مجتمعية","إشكال مجتمعي","رأي عام","جريمة","توعية فكرية","وعي إعلامي","أخرى"];
export const MEDIA_FIELDS=[{id:"category",label:"تصنيف القضية",type:"select",options:MEDIA_CATEGORIES,required:true},{id:"title",label:"عنوان القضية أو الظاهرة",type:"short_text",required:true},{id:"details",label:"وصف المشكلة",type:"long_text",required:true},{id:"angle",label:"زاوية المعالجة الإعلامية المقترحة",type:"long_text",required:false},{id:"sources",label:"المصادر والروابط",type:"long_text",required:false},{id:"attachment",label:"الصور والمرفقات",type:"file",required:false},{id:"kind",label:"شكل المحتوى المقترح",type:"select",options:MEDIA_TYPES,required:false}];
const fail=(message,status=400)=>{throw new TeamError(message,status);};
const forbid=()=>fail("لا تملك صلاحية لهذا الإجراء.",403);
function text(raw,label,max,required=false){if(raw!=null&&typeof raw!=="string")fail("راجع "+label+".");const v=(raw||"").trim();if(v.length>max||required&&!v||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))fail("راجع "+label+".");return v;}
function url(raw){const v=text(raw,"رابط النشر",600);if(!v)return "";try{const u=new URL(v);if(!["https:","http:"].includes(u.protocol)||u.username||u.password)throw Error();return v;}catch{fail("أدخل رابط نشر صحيحًا.");}}
function date(raw){const v=text(raw,"الموعد المستهدف",10);if(v&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))fail("الموعد غير صحيح.");return v;}
function contentType(raw){const v=text(raw,"شكل المحتوى",50);if(v&&!MEDIA_TYPES.includes(v))fail("اختر شكل المحتوى.");return v;}
const stamp=actor=>({name:actor.fullName,accountId:actor.accountId,volunteerId:actor.volunteerId||null});
const log=(data,actor,action,message="")=>data.history.push({id:randomUUID(),actor:actor.fullName,action,message,at:new Date().toISOString()});
export function newMediaIssue(actor,input){
 if(!mediaIssueAccess(actor).participate)forbid();
 const a={title:text(input.title,"عنوان القضية",160,true),details:text(input.details,"وصف المشكلة",3000,true),category:text(input.category,"تصنيف القضية",100,true),angle:text(input.angle,"زاوية المعالجة",3000),sources:text(input.sources,"المصادر",3000),attachment:validateAttachment(input.attachment),kind:contentType(input.kind)};
 if(!MEDIA_CATEGORIES.includes(a.category))fail("اختر تصنيف القضية من القائمة.");
 const data={stage:"new",category:a.category,author:stamp(actor),legacy:false,archived:false,likes:[],likeNames:{},comments:[],history:[],assigneeId:null,targetDate:"",productionType:"",finalLink:"",guidance:""};
 log(data,actor,"create");return {answers:a,data};
}
export function canSeeIssue(actor,row){
 const access=mediaIssueAccess(actor);
 return access.view&&!row.data.archived&&(!row.data.legacy||access.manage||Boolean(actor.volunteerId&&actor.volunteerId===row.submitterId));
}
export function ownsIssue(actor,row){return Boolean(row.data.author?.accountId?row.data.author.accountId===actor.accountId:actor.volunteerId&&row.submitterId===actor.volunteerId);}
export function canDeleteOwnIssue(actor,row){return ownsIssue(actor,row)&&["new","reviewing","postponed","rejected"].includes(row.data.stage);}
export function presentIssue(actor,row){
 if(!canSeeIssue(actor,row))return null;
 const a=row.answers,d=row.data,access=mediaIssueAccess(actor);
 return {id:row.id,revision:row.revision,createdAt:row.createdAt,author:d.author?.name||row.submitterName||"عضو سابق",canDeleteOwn:access.participate&&canDeleteOwnIssue(actor,row),title:a.title||"قضية سابقة",details:a.details||"",category:d.category||a.category||"غير مصنف",angle:a.angle||"",sources:a.sources||a.link||"",attachment:a.attachment||null,kind:a.kind||"",stage:d.stage,legacy:Boolean(d.legacy),legacyStatus:access.manage?d.legacyStatus:undefined,legacyResponse:access.manage?d.legacyResponse:undefined,likeCount:d.likes.length,liked:d.likes.includes(actor.accountId),supporters:d.likes.map(id=>row.supporterNames?.[id]||d.likeNames?.[id]||"عضو سابق"),comments:d.comments.map(c=>({id:c.id,actor:c.actor,message:c.message,at:c.at,canDelete:access.participate&&c.accountId===actor.accountId})),assigneeId:d.assigneeId||null,assigneeName:d.assigneeName||"",targetDate:d.targetDate||"",productionType:d.productionType||"",finalLink:d.finalLink||"",guidance:d.guidance||"",history:access.manage?d.history:undefined};
}
export const MEDIA_TRANSITIONS={new:["reviewing","approved","postponed","rejected"],reviewing:["new","approved","postponed","rejected"],approved:["working","reviewing","postponed","rejected"],working:["approved","published","postponed","rejected"],postponed:["reviewing","approved","new","rejected"],rejected:["reviewing","new"],published:["working"]};
export function changeMediaIssue(actor,row,input,eligible=[]){
 const access=mediaIssueAccess(actor);
 if(!canSeeIssue(actor,row)||!access.participate)forbid();
 const d=structuredClone(row.data),action=input.action;
 let permission="media.issues.participate",details={issueId:row.id,title:row.answers.title||""};
 if(action==="like"){
  if(typeof input.liked!=="boolean")fail("طلب غير صحيح.");
  const liked=d.likes.includes(actor.accountId);if(liked===input.liked)return {data:d,permission,details,unchanged:true};
  d.likes=input.liked?[...d.likes,actor.accountId]:d.likes.filter(x=>x!==actor.accountId);
  d.likeNames={...(d.likeNames||{})};if(input.liked)d.likeNames[actor.accountId]=actor.fullName;else delete d.likeNames[actor.accountId];
  log(d,actor,input.liked?"like":"unlike");
 }else if(action==="comment"){
  const message=text(input.message,"المناقشة",2000,true);
  if(typeof input.commentId!=="string"||!UUID.test(input.commentId))fail("معرف النقاش غير صحيح.");
  const old=d.comments.find(c=>c.id===input.commentId);
  if(old){if(old.accountId!==actor.accountId||old.message!==message)fail("معرف النقاش مكرر.",409);return {data:d,permission,details,unchanged:true};}
  d.comments.push({id:input.commentId,actor:actor.fullName,accountId:actor.accountId,message,at:new Date().toISOString()});log(d,actor,"comment");
 }else if(action==="delete-own"){
  if(!canDeleteOwnIssue(actor,row))forbid();d.archived=true;log(d,actor,"delete-own","حذف صاحب القضية");
 }else if(action==="delete-comment"){
  const c=d.comments.find(c=>c.id===input.commentId);if(!c||c.accountId!==actor.accountId)forbid();d.comments=d.comments.filter(c=>c.id!==input.commentId);log(d,actor,"delete-comment");details.commentId=c.id;
 }else{
  if(!access.manage)forbid();permission="media.issues.manage";
  if(action==="share"){
   if(!d.legacy)fail("القضية متاحة بالفعل.");d.legacy=false;log(d,actor,"share");
  }else if(action==="archive"){
   const reason=text(input.reason,"سبب الحذف",600,true);d.archived=true;log(d,actor,"archive",reason);details.reason=reason;
  }else if(action==="manage"){
   const before={stage:d.stage,assigneeId:d.assigneeId||null,targetDate:d.targetDate||"",productionType:d.productionType||"",finalLink:d.finalLink||"",guidance:d.guidance||""};
   const stage=input.stage??d.stage;
   if(!Object.hasOwn(MEDIA_STAGES,stage)||stage!==d.stage&&!MEDIA_TRANSITIONS[d.stage]?.includes(stage))fail("الانتقال بين الحالتين غير مسموح.");
   if(Object.hasOwn(input,"assigneeId")){
    if(input.assigneeId!==null&&input.assigneeId!==""){
     const p=eligible.find(p=>p.id===input.assigneeId);if(!p&&d.assigneeId!==input.assigneeId)fail("اختر عضوًا نشطًا من فريق الإعلام.");
     if(p){d.assigneeId=p.id;d.assigneeName=p.name;}
    }else{d.assigneeId=null;d.assigneeName="";}
   }
   if(Object.hasOwn(input,"targetDate"))d.targetDate=date(input.targetDate);
   if(Object.hasOwn(input,"productionType"))d.productionType=contentType(input.productionType);
   if(Object.hasOwn(input,"finalLink"))d.finalLink=url(input.finalLink);
   if(Object.hasOwn(input,"guidance"))d.guidance=text(input.guidance,"التوجيه الرسمي",3000);
   if(stage==="published"&&!d.finalLink)fail("أضف رابط المحتوى المنشور أولًا.");
   d.stage=stage;
   if(stage!==before.stage&&stage==="published")d.publishedAt=new Date().toISOString();
   details.before=before;details.after={stage:d.stage,assigneeId:d.assigneeId||null,targetDate:d.targetDate||"",productionType:d.productionType||"",finalLink:d.finalLink||"",guidance:d.guidance||""};
   if(JSON.stringify(details.before)===JSON.stringify(details.after))return {data:d,permission,details,unchanged:true};
   log(d,actor,"manage",before.stage!==stage?MEDIA_STAGES[before.stage]+" ← "+MEDIA_STAGES[stage]:"تحديث التكليف أو التوجيه");
  }else fail("إجراء غير معروف.");
 }
 return {data:d,permission,details};
}
