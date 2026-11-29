import { can, canAny, denied, scopesFor } from "./platform/access.js";
import { mayOpenRelationsHistory } from "./platform/service.js";
import { forbidden, requireActor } from "./platform/session.js";
import { errorResponse, json, readInput } from "./http.js";
import { TeamError, recordVersion, text } from "./team-data.js";
import { CENTRAL, roleById } from "../shared/platform-roles.js";
import { UNIVERSITIES } from "../shared/team-options.js";

const targetOf = (university) => ({ university: university || CENTRAL, team: university ? "university-relations" : "central-relations", sector: null });

function fields(input) {
  const name = text(input, "name", "اسم الجهة أو الشخص", 160, true);
  const kind = text(input, "kind", "نوع الجهة", 120);
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length > 3000) throw new TeamError("التفاصيل طويلة جدًا.");
  const link = text(input, "link", "الرابط", 300);
  if (link && !URL.canParse(link)) throw new TeamError("أدخل رابطًا صحيحًا.");
  if (link && !["https:", "http:"].includes(new URL(link).protocol)) throw new TeamError("أدخل رابط ويب صحيحًا.");
  return { name, kind, reason, link };
}

export function relationAbilities(actor, record) {
  const target = targetOf(record.university);
  const manager = can(actor,"relations.manage",target) && can(actor,"relations.view",target);
  const id = actor.volunteerId;
  const acl = id && record.access?.[id] || {};
  const own = Boolean(id && (record.ownerId === id || record.contributorId === id));
  const eligible = actor.kind === "owner" || actor.status === "نشط";
  const view = eligible && can(actor,"relations.view",target) && (manager || own || acl.view === true);
  const edit = view && !denied(actor,"relations.edit",target) && ((manager && can(actor,"relations.edit",target)) || acl.edit === true || (record.ownerId === id && Boolean(id) && can(actor,"relations.edit",target)));
  const remove = view && !denied(actor,"relations.delete",target) && (can(actor,"relations.delete",target) && manager || acl.delete === true);
  return { view, canEdit:edit, canDelete:remove, canAssign:manager };
}


export function createRelationsHandler(teamStore, platformStore) {
  return async (request) => {
    try {
      const actor = await requireActor(request, { teamStore, platformStore });
      if (!canAny(actor, "relations.view") && !canAny(actor, "relations.create")) throw forbidden();
      const [records, assignments] = await Promise.all([platformStore.relations(actor.isTest, actor.permissions), platformStore.assignments(actor.isTest)]);
      const teamMembers = assignments.filter(a => roleById(a.roleId)?.category === "relations");
      if (request.method === "GET") {
        if (new URL(request.url).searchParams.get("view") === "history") {
          if (!mayOpenRelationsHistory(actor)) throw forbidden();
          const history = (await platformStore.domainHistory(actor.isTest,"relation")).filter(h=>h.details.scope && can(actor,"relations.manage",h.details.scope) && can(actor,"relations.view",h.details.scope)).slice(0,200);
          return json({history});
        }
        const places = new Set([CENTRAL, ...UNIVERSITIES, ...teamMembers.map(a=>a.university), ...scopesFor(actor,"relations.create").map(s=>s.university)]);
        const scopes = [...places].filter(u=>u && can(actor,"relations.create",targetOf(u===CENTRAL?null:u)));
        const members = teamMembers.filter(a=>can(actor,"relations.manage",targetOf(a.university)));
        const names = members.length ? new Map((await platformStore.people(actor.isTest)).filter(p=>p.status==="نشط").map(p=>[p.id,p.fullName])) : new Map();
        return json({records:records.flatMap(r=>{
          const {view,...abilities}=relationAbilities(actor,r);
          if(!view) return [];
          const {access,contributorId,...safe}=r;
          return [{...safe,...abilities,...(abilities.canAssign?{access:access||{}}:{})}];
        }),scopes,members:members.filter(a=>names.has(a.volunteerId)).map(a=>({id:a.volunteerId,name:names.get(a.volunteerId),university:a.university})),canHistory:mayOpenRelationsHistory(actor)});
      }
      if (!["POST","PUT","DELETE"].includes(request.method)) return json({error:"طلب غير متاح."},405);
      const input=await readInput(request);
      const creating=request.method==="POST";
      if(!creating) recordVersion(input);
      const record=creating?null:records.find(r=>r.id===input.id);
      const university=creating?text(input,"university","الجامعة",120)||null:record?.university;
      const target=targetOf(university);
      const abilities=record?relationAbilities(actor,record):null;
      if(creating ? !can(actor,"relations.create",target) : !record || !abilities.view) throw forbidden();
      if(record && record.revision!==input.revision) throw new TeamError("تغيرت العلاقة. حدّث السجل ثم حاول مجددًا.",409,"CONFLICT");
      if(request.method==="DELETE"){
        if(!abilities.canDelete) throw forbidden();
        await platformStore.changeRelation(actor,record,input.revision,null,"relation.delete");
        return json({deleted:true});
      }
      if(!creating && !abilities.canEdit && !(input.action==="access" && abilities.canAssign)) throw forbidden();
      const previousOwner=creating?actor.volunteerId:record.ownerId;
      const ownerId=input.ownerId===undefined?previousOwner:input.ownerId||null;
      const activePeople = new Set((await platformStore.people(actor.isTest)).filter(p=>p.status==="نشط").map(p=>p.id));
      const eligible=id=>activePeople.has(id)&&teamMembers.some(a=>a.volunteerId===id && a.university===university);
      if(ownerId!==previousOwner && (!can(actor,"relations.manage",target)||(ownerId&&!eligible(ownerId)))) throw forbidden();
      const details=input.action==="access" && record ? record.details : fields(input);
      if(creating){
        const id=await platformStore.registerRelation(actor,university,details,ownerId);
        return json({id},201);
      }
      let access=record.access||{};
      if(input.access!==undefined){
        if(!abilities.canAssign || !input.access || typeof input.access!=="object" || Array.isArray(input.access)) throw forbidden();
        access={};
        for(const [id,rights] of Object.entries(input.access)){
          if(!eligible(id) || !rights || typeof rights!=="object") throw forbidden("اختر عضوًا من فريق العلاقة.");
          if(rights.view===true) access[id]={view:true,edit:rights.edit===true,delete:rights.delete===true};
        }
      }
      if(input.action==="access" && !abilities.canAssign) throw forbidden();
      await platformStore.changeRelation(actor,record,input.revision,{details,ownerId,access},input.action==="access"?"relation.access":"relation.edit");
      return json({saved:true});
    }catch(error){return errorResponse(error);}
  };
}
