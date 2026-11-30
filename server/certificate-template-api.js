import {requireActor,forbidden} from "./platform/session.js";
import {json,readInput,errorResponse} from "./http.js";
import {TeamError} from "./team-data.js";
export function validateCertificateTemplate(value){
 if(typeof value!=="string"||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length>2800000)throw new TeamError("اختر قالب PNG بحجم أقل من 2 ميغابايت.");
 const bytes=Buffer.from(value.slice("data:image/png;base64,".length),"base64");
 if(bytes.length<33||bytes.length>2*1024*1024||bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a"||bytes.readUInt32BE(8)!==13||bytes.toString("ascii",12,16)!=="IHDR")throw new TeamError("ملف PNG غير صالح.");
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
 if(width<1000||height<700||width>4000||height>3000||Math.abs(width/height-Math.SQRT2)>.02)throw new TeamError("اختر قالب شهادة أفقيًا بنسبة A4.");
 return {data:value,width,height};
}
export function createCertificateTemplateHandler(stores){
 return async request=>{try{
  const actor=await requireActor(request,stores),key="achievement_certificate_template_"+(actor.isTest?"test":"production");
  const canEdit=actor.kind==="owner"&&!actor.preview;
  if(request.method==="GET")return json({template:await stores.platformStore.setting(key,null),canEdit});
  if(request.method!=="POST"||!canEdit)throw forbidden();
  const input=await readInput(request,2900000),template=validateCertificateTemplate(input.template);
  await stores.platformStore.setSetting(key,template,actor.fullName);
  await stores.platformStore.audit({actor:actor.fullName,actorVolunteer:actor.volunteerId,action:"achievement.certificate-template",details:{width:template.width,height:template.height},isTest:actor.isTest});
  return json({saved:true});
 }catch(e){return errorResponse(e);}};
}
