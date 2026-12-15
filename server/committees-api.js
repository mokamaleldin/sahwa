import { forbidden, requireActor } from "./platform/session.js";
import { committeeAccess } from "./platform/access.js";
import { tracks, validateRecord, workflows } from "./platform/committees.js";
import { errorResponse, json, readInput } from "./http.js";

export function createCommitteeHandler(stores, records) {
  return async request => {
    try {
      const actor = await requireActor(request, stores);
      const team = new URL(request.url).searchParams.get("team");
      const access = committeeAccess(actor, team);
      if (!access.view || (request.method !== "GET" && (!access.manage || request.method !== "POST"))) throw forbidden();
      const { platformStore } = stores;
      const [people, assignments] = await Promise.all([
        platformStore.people(actor.isTest), platformStore.assignments(actor.isTest),
      ]);
      const ids = new Set(assignments.filter(a => [team + "-lead", team + "-member"].includes(a.roleId)).map(a => a.volunteerId));
      const members = people.filter(p => ids.has(p.id) && p.status === "نشط").map(p => ({ id: p.id, name: p.fullName }));
      if (request.method === "GET") {
        return json({ records: await records.list(actor, team), manage: access.manage, people: members, tracks, workflows: workflows[team] });
      }
      const record = validateRecord(team, await readInput(request, 32 * 1024), members);
      return json(await records.save(actor, team, record), record.id ? 200 : 201);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
