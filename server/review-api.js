import { requireActor, forbidden } from "./platform/session.js";
import { can, reviewAccess } from "./platform/access.js";
import { json, readInput, errorResponse } from "./http.js";
import { TeamError, UUID } from "./team-data.js";

function message(value, max, label) {
  if (typeof value !== "string" || !value.trim() || value.length > max || value.includes("\0"))
    throw new TeamError("راجع حقل " + label + ".");
  return value.trim();
}

export function createReviewHandler(stores, review) {
  return async request => {
    try {
      const actor = await requireActor(request, stores);
      const view = new URL(request.url).searchParams.get("view");
      const access = reviewAccess(actor);
      if (actor.preview) throw forbidden();
      if (view === "form" && actor.kind === "account" && can(actor,"forms.submit")) {
        if (request.method === "GET") return json(await review.targets(actor));
        if (request.method !== "POST") throw forbidden();
        const input = await readInput(request);
        const {type,id} = input;
        if (typeof id !== "string" || !["person","entity"].includes(type) || (type==="person" && !UUID.test(id)))
          throw new TeamError("اختر الشخص أو الجهة المعنية.");
        await review.file(actor, {type,id}, message(input.details,3000,"ما الذي حدث"));
        return json({saved:true},201);
      }
      if (view === "complaints" && access.complaints && request.method === "GET")
        return json({complaints:await review.complaints(actor)});
      if (view === "warnings" && access.warnings) {
        if (request.method === "GET") return json({people:await review.warnings(actor)});
        if (request.method !== "POST") throw forbidden();
        const {id,revision,operation,reason} = await readInput(request);
        if (typeof id !== "string" || !UUID.test(id) || !Number.isSafeInteger(revision) || revision<0 || revision>2147483646
          || !["issue","revoke"].includes(operation)) throw new TeamError("راجع بيانات الإنذار.");
        if (actor.volunteerId===id) throw forbidden();
        await review.change(actor,{id,revision,operation,reason:message(reason,500,"السبب")});
        return json({saved:true});
      }
      throw forbidden();
    } catch (error) {
      return errorResponse(error);
    }
  };
}
