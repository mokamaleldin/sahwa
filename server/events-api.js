import { recordVersion, validateEvent, TeamError, UUID } from "./team-data.js";
import { json, readInput, errorResponse } from "./http.js";
import { requireActor, forbidden } from "./platform/session.js";
import { can, canAny, denied, eventTarget, operationScopes, scopeMatches, scopesFor, volunteerTargets } from "./platform/access.js";
import { todayInIstanbul } from "../shared/team-options.js";
import { CENTRAL, sectorForGender } from "../shared/platform-roles.js";

function creationScope(actor, requested) {
  const options = operationScopes(actor, "events.create");
  const match = !requested ? options[0] : options.find((s) =>
    (s.university || null) === (requested.university || null) && s.sector === (requested.sector || null)
      && (requested.team === undefined || requested.team === s.team));
  if (!match) throw forbidden("اختر نطاقًا من تكليفاتك المتاحة.");
  return { ...match, university: match.university === CENTRAL ? null : match.university };
}

function isLegacyUntagged(event) {
  return !event.university && !event.sector && !event.team;
}

function hasWideEventRight(actor, permission, event) {
  const target = eventTarget(event);
  if (denied(actor, permission, target)) return false;
  return scopesFor(actor, permission).some((s) => s.university === null);
}

function editable(actor, event) {
  const target = eventTarget(event);
  if (denied(actor, "events.edit", target)) return false;
  if (can(actor, "events.manage", target)) return true;
  if (isLegacyUntagged(event) && hasWideEventRight(actor, "events.manage", event)) return true;
  const mine = actor.volunteerId && [event.creatorId, event.responsibleId].includes(actor.volunteerId);
  return Boolean(mine && actor.status === "نشط"
    && (event.responsibleId === actor.volunteerId || can(actor, "events.edit", target) || can(actor, "events.create", target)));
}

function deletable(actor, event) {
  const target = eventTarget(event);
  if (denied(actor, "events.delete", target)) return false;
  if (can(actor, "events.delete", target) && (can(actor, "events.manage", target) || (actor.volunteerId && event.creatorId === actor.volunteerId))) return true;
  if (isLegacyUntagged(event) && hasWideEventRight(actor, "events.delete", event)) return true;
  return false;
}

async function responsibleOptions(platform, actor, targets) {
  const [people, assignments] = await Promise.all([platform.people(actor.isTest, { includeArchived: true }), platform.assignments(actor.isTest)]);
  const byPerson = new Map();
  for (const a of assignments) {
    if (!byPerson.has(a.volunteerId)) byPerson.set(a.volunteerId, []);
    byPerson.get(a.volunteerId).push(a);
  }
  return people.filter((p) => {
    const scopes = volunteerTargets({ ...p, sector: sectorForGender(p.gender) }, byPerson.get(p.id));
    return targets.some((t) => can(actor, "events.manage", t)
      || (isLegacyUntagged(t) && hasWideEventRight(actor, "events.manage", t))
      || (t.team === "women-sector" && sectorForGender(p.gender) === "women") || scopeMatches(t, scopes)
      || (t.team === "university-team" && scopeMatches({ ...t, team: null }, scopes)));
  }).map(({ id, fullName, university, status, archivedAt }) => ({ id, fullName, university, status: archivedAt ? "عضو سابق — مؤرشف" : status }));
}

function progressValue(value) {
  if (value == null || value === "") return null;
  if (!["planned", "completed", "cancelled"].includes(value)) throw new TeamError("اختر حالة فعالية صحيحة.");
  return value;
}

function canApproveTeam(actor,event){return (actor.kind==="owner"||actor.status==="نشط")&&can(actor,"achievements.manage",eventTarget(event));}
function eventSnapshot(e){if(!e)return null;const {title,eventDate,responsibleId,attendance,notes,progress,audience,university,sector,team,contributionTeam}=e;return {title,eventDate,responsibleId,attendance,notes,progress,audience,university,sector,team,contributionTeam};}
export function createEventsHandler(store, platformStore) {
  return async (request) => {
    try {
      const actor = await requireActor(request, { teamStore: store, platformStore });
      const { isTest } = actor;
      const options = operationScopes(actor, "events.create");
      const present = (e) => ({ ...e, contributionTeam:editable(actor,e)&&canApproveTeam(actor,e)?e.contributionTeam:undefined, canApproveContributions:editable(actor,e)&&canApproveTeam(actor,e), canEdit: editable(actor, e), canDelete: deletable(actor, e), canPublish: can(actor, "events.publish", eventTarget(e)) || (isLegacyUntagged(e) && hasWideEventRight(actor, "events.publish", e)) });
      if (request.method === "GET") {
        // Standalone event history is postponed; mutations still write the central audit log.
        if (new URL(request.url).searchParams.get("view")==="history") throw forbidden();
        if (!canAny(actor, "events.view") && !options.length) throw forbidden();
        const events = canAny(actor, "events.view") ? await store.listEvents(isTest, actor.permissions) : [];
        const editTargets = events.filter((e) => editable(actor, e)).map(eventTarget);
        const volunteers = options.length || editTargets.length ? await responsibleOptions(platformStore, actor, [...options, ...editTargets]) : [];
        return json({ events: events.map(present), volunteers, scopes: options.map((s) => ({ ...s, canApproveContributions:canApproveTeam(actor,s), canPublish: can(actor, "events.publish", eventTarget(s)) })), canCreate: options.length > 0 });
      }
      if (!["POST", "PUT", "DELETE"].includes(request.method)) return json({ error: "طلب غير متاح." }, 405);
      const input = await readInput(request);
      const creating = request.method === "POST";
      if (!creating) recordVersion(input);
      const existing = creating ? null : await store.eventById(input.id);
      if (!creating && (!existing || existing.isTest !== isTest)) throw new TeamError("تعذر العثور على السجل. حدّث القائمة.", 409, "CONFLICT");
      if(existing && existing.revision!==input.revision) throw new TeamError("تغيرت الفعالية. حدّث السجل.",409,"CONFLICT");
      const scope = creating ? creationScope(actor, input.scope) : eventTarget(existing);
      const target = eventTarget(scope);
      if (request.method === "DELETE") {
        if (!deletable(actor, existing)) throw forbidden();
        await store.deleteEvent(input.id, input.revision, {actor,scope:target,before:eventSnapshot(existing)});
        return json({ deleted: true });
      }
      if (!creating && !editable(actor, existing)) throw forbidden();
      if (!creating && input.scope && (eventTarget(input.scope).university !== target.university || (input.scope.sector || null) !== target.sector || (input.scope.team !== undefined && input.scope.team !== target.team)))
        throw forbidden("نطاق الفعالية مرتبط بالتكليف الذي سُجّلت من خلاله.");
      const event = validateEvent(input.event);
      const audience = input.audience === undefined ? existing?.audience || "private" : input.audience;
      if (!["private", "internal"].includes(audience)) throw new TeamError("اختر جمهورًا صحيحًا.");
      if (audience !== (existing?.audience || "private") && !can(actor, "events.publish", target) && !(existing && isLegacyUntagged(existing) && hasWideEventRight(actor, "events.publish", existing))) throw forbidden();
      if (event.responsibleId && event.responsibleId !== existing?.responsibleId) {
        const options = await responsibleOptions(platformStore, actor, [target]);
        if (!options.some((p) => p.id === event.responsibleId)) throw new TeamError("اختر مسؤولًا من القائمة المتاحة لهذه الفعالية.");
      }
      let progress = input.progress === undefined ? existing?.progress || null : progressValue(input.progress);
      let contributionOptions={};
      // An automatic leadership credit is derived from the saved event, not a
      // separate award. Ordinary responsible-person editors may edit notes,
      // but cannot change the fields that would create or transfer credit.
      const credit=(e,p)=>Boolean(e?.responsibleId&&e.eventDate&&e.eventDate<=todayInIstanbul()&&(p==null||p==="completed"));
      if(existing&&(credit(existing,existing.progress)||credit(event,progress))&&
        (event.responsibleId!==existing.responsibleId||event.eventDate!==existing.eventDate||progress!==existing.progress)&&
        !canApproveTeam(actor,target)&&!can(actor,"events.manage",target))throw forbidden("تعديل قيادة الفعالية الموثقة للمسؤول المختص فقط.");
      if(existing?.contributionTeam?.length&&!canApproveTeam(actor,target)&&(event.title!==existing.title||event.eventDate!==existing.eventDate||event.responsibleId!==existing.responsibleId||progress!==existing.progress))throw forbidden("تعديل بيانات المساهمة المعتمدة للمسؤول المختص فقط.");
      if(Object.hasOwn(input,"contributionIds")){
        if(!canApproveTeam(actor,target))throw forbidden("اعتماد فريق التنفيذ للمسؤول المختص فقط.");
        const ids=input.contributionIds;
        if(!Array.isArray(ids)||ids.length>200||ids.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(ids).size!==ids.length)throw new TeamError("راجع أسماء أعضاء فريق التنفيذ.");
        if(ids.length&&(!event.eventDate||event.eventDate>todayInIstanbul()))throw new TeamError("اعتمد فريق التنفيذ بعد الفعالية فقط، مع تسجيل تاريخها.");
        const eligible=await responsibleOptions(platformStore,actor,[target]);
        const prior=existing?.contributionTeam||[];
        const records=ids.map(id=>{const person=eligible.find(p=>p.id===id)||prior.find(p=>p.id===id);if(!person)throw new TeamError("اختر أعضاء من النطاق المتاح.");return {id,name:person.fullName||person.name,role:id===event.responsibleId?"lead":"member"};});
        contributionOptions={contributionTeam:records};
        if(records.length)progress="completed";
      }
      if((contributionOptions.contributionTeam??existing?.contributionTeam??[]).length&&(!event.eventDate||event.eventDate>todayInIstanbul()||progress!=="completed"))throw new TeamError("ألغِ اعتماد فريق التنفيذ أولًا قبل تغيير الفعالية إلى تاريخ مستقبلي أو ملغاة.");
      if (progress === "completed" && (!event.eventDate || event.eventDate > todayInIstanbul())) throw new TeamError("اختر تاريخًا صحيحًا للفعالية المكتملة.");
      const saved = creating
        ? await store.createEvent(event, { ...scope, audience, progress, ...contributionOptions, creatorId: actor.volunteerId, isTest, audit:{actor,scope:target,before:null} })
        : await store.updateEvent(input.id, input.revision, event, { audience, progress, ...contributionOptions, audit:{actor,scope:target,before:eventSnapshot(existing)} });
      return json({ event: present(saved) }, creating ? 201 : 200);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
