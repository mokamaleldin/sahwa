import { test } from "node:test";
import assert from "node:assert/strict";
import { PLATFORM_ROLES } from "../shared/platform-roles.js";
import { buildPermissions, can, canAny } from "../server/platform/access.js";
import { defaultRequestUnits, financeUnits } from "../server/platform/finance-policy.js";
import { workspaceData, communityData } from "../server/platform/service.js";

const campusLead = ["volunteers", "events", "publish", "studio"];
const activityLead = [...campusLead, "inbox"];
const relationsLead = ["volunteers", "relations", "relations-history", "inbox", "studio", "events"];
const expected = {
  "sahwa-lead": ["complaints","warnings","volunteers","events","relations","finance","media-issues","programs","expansion","forms","audit"],
  "women-sector-lead": activityLead, "university-youth-lead": activityLead, "university-women-lead": activityLead,
  "internal-activities-lead": activityLead, "central-activities-lead": activityLead,
  "internal-activities-member": ["events"], "central-activities-member": ["events"],
  "university-relations-lead": relationsLead, "central-relations-lead": relationsLead,
  "university-relations-member": ["relations", "events"], "central-relations-member": ["relations", "events"],
  "programs-lead": ["programs", "volunteers", "inbox", "events"], "programs-member": ["programs", "events"],
  "technology-lead": ["volunteers", "events"], "technology-member": ["volunteers", "events"],
  "expansion-lead": ["expansion", "volunteers", "events"], "expansion-member": ["expansion", "events"],
  "media-lead": ["volunteers", "inbox", "studio", "events","media-issues"], "media-member": ["events","media-issues"],
  "finance-lead": ["finance","finance-requests","finance-ledger","finance-permissions"], "archive-lead": ["events"], "review-lead": ["volunteers","complaints","warnings"], "review-member": ["complaints","warnings"],
  "university-volunteer": ["events"], "central-volunteer": ["events"],
};
function member(role, status, grants = []) {
  const sector = role.sector === "women" ? "women" : role.sector === "none" ? null : "youth";
  const actor = {kind:"account", status, sector: sector || "youth", university:"استنيا",
    assignments: [{roleId:role.id, university:role.scope === "central" ? null : "استنيا", sector}], grants};
  actor.permissions = buildPermissions(actor);
  return actor;
}

for (const role of PLATFORM_ROLES) {
  for (const status of ["نشط", "غير نشط", "متوقف مؤقتًا"]) {
    test(`workspace and operational permissions: ${role.id} / ${status}`, () => {
      const actor = member(role, status, status === "نشط" ? [] : [{id:"delegation",permission:"events.create",effect:"allow"}]);
      assert.deepEqual(workspaceData(actor).map((t) => t.id).sort(), [...(status === "نشط" ? [...expected[role.id],...(role.level==="lead"&&!["finance-lead","review-lead","technology-lead"].includes(role.id)?["achievements"]:[])] : ["events"])].sort());
      for (const key of ["community.view","guide.view","forms.submit","directory.view","profile.edit"]) assert.ok(can(actor,key),key);
      assert.ok(can(actor,"events.view"));
      assert.equal(canAny(actor,"events.create"), status === "نشط" && role.level === "lead" && !["programs", "expansion", "review", "technology"].includes(role.team));
      if (status !== "نشط") {
        for (const key of ["roles.assign","events.edit","relations.edit","forms.review","permissions.manage","accounts.create","events.create","studio.use"]) assert.equal(canAny(actor,key),false,key);
      }
    });
  }
}

test("page access, record access, explicit delegation and denial remain independent", () => {
  const role = PLATFORM_ROLES.find((r) => r.id === "media-member");
  const actor = member(role,"نشط",[{id:"studio",permission:"studio.use",effect:"allow"},{id:"events",permission:"events.open",effect:"allow"}]);
  assert.deepEqual(workspaceData(actor).map((t) => t.id),["media-issues","studio","events"]);
  assert.equal(can(actor,"events.open"), true);
  assert.equal(can(actor,"events.view"), true);
  actor.grants.push({id:"stop",permission:"studio.use",effect:"deny"});
  actor.permissions = buildPermissions(actor);
  assert.deepEqual(workspaceData(actor).map((t) => t.id),["media-issues","events"]);
});

test("sahwa-lead workspace places audit/settings after studio, uses standalone forms route, and omits create-relation", () => {
  const actor = member(PLATFORM_ROLES.find((r) => r.id === "sahwa-lead"), "نشط");
  const tools = workspaceData(actor);
  const ids = tools.map((t) => t.id);
  assert.ok(!ids.includes("create-relation"));
  assert.ok(!ids.includes("permissions"));
  assert.equal(ids.at(-1), "audit");
  assert.ok(!ids.includes("studio")&&!ids.includes("publish")&&!ids.includes("inbox"));
  assert.equal(tools.find((t) => t.id === "forms")?.href, "/team/forms/manage");
  assert.equal(tools.find((t) => t.id === "audit")?.href, "/team/admin");
});

test("community keeps confirmed completions in the seven Istanbul calendar days and applies per-team visibility", () => {
  const actor = member(PLATFORM_ROLES.find((r) => r.id === "central-activities-member"),"نشط");
  const event = (id, eventDate, progress, team = "central-activities") => ({id,eventDate,progress,team,university:null,sector:"youth"});
  const feed = communityData(actor,[],[
    event("start","2026-11-20","completed"),event("old","2026-11-19","completed"),event("today","2026-11-26","completed"),
    event("missed","2026-11-24","planned"),event("legacy","2026-11-24",null),event("cancel","2026-11-29","cancelled"),event("soon","2026-11-28","planned"),
    event("other","2026-11-26","completed","internal-activities")],"2026-11-26");
  assert.deepEqual(feed.weekEvents.map((e) => e.id),["start","today","other"]);
  assert.deepEqual(feed.upcomingEvents.map((e) => e.id),["soon"]);
});

test("relation managers get a separate workspace history page directly after the ledger",()=>{
  for (const id of ["central-relations-lead","university-relations-lead"]) {
    const actor=member(PLATFORM_ROLES.find(r=>r.id===id),"نشط");
    const tools=workspaceData(actor);
    const index=tools.findIndex(t=>t.id==="relations");
    assert.ok(index>=0);
    assert.equal(tools[index+1]?.href,"/team/relations/history");
  }
  const owner={kind:"owner",assignments:[],grants:[]};owner.permissions=buildPermissions(owner);
  const general=member(PLATFORM_ROLES.find(r=>r.id==="sahwa-lead"),"نشط");
  for(const actor of [owner,general]){
    const ids=workspaceData(actor).map(t=>t.id);
    assert.ok(ids.includes("audit")&&ids.includes("relations")&&!ids.includes("relations-history"));
  }
  const peer=member(PLATFORM_ROLES.find(r=>r.id==="central-relations-member"),"نشط");
  assert.ok(!workspaceData(peer).some(t=>t.id==="relations-history"));
  const denied=member(PLATFORM_ROLES.find(r=>r.id==="central-relations-lead"),"نشط",[{id:"deny",permission:"relations.manage",effect:"deny"}]);
  assert.ok(!workspaceData(denied).some(t=>t.id==="relations-history"));
});

test("media lead sees bank directly after team and events last",()=>{const actor=member(PLATFORM_ROLES.find(r=>r.id==="media-lead"),"نشط");const ids=workspaceData(actor).map(t=>t.id);assert.equal(ids[ids.indexOf("volunteers")+1],"media-issues");assert.equal(ids.at(-1),"events");});

test("review members keep two tools alongside general volunteer status and retain separate operational roles", () => {
  const actor = member(PLATFORM_ROLES.find(r => r.id === "review-member"), "نشط");
  actor.assignments.push({roleId:"university-volunteer",university:"استنيا",sector:"youth"});
  actor.permissions = buildPermissions(actor);
  assert.deepEqual(workspaceData(actor).map(t=>t.id),["complaints","warnings"]);
  actor.assignments.push({roleId:"media-member",university:null,sector:null});
  actor.permissions = buildPermissions(actor);
  const tools = workspaceData(actor).map(t=>t.id);
  assert.ok(tools.includes("media-issues") && tools.includes("complaints") && tools.includes("warnings"));
  assert.ok(!tools.includes("volunteers"));
});

test("technology roles link to the safe directory and receive no management or finance defaults", () => {
  for (const id of ["technology-lead", "technology-member"]) {
    const actor = member(PLATFORM_ROLES.find(r => r.id === id), "نشط");
    assert.deepEqual(workspaceData(actor).map(t => t.href), ["/team/people", "/team/events"]);
    assert.deepEqual(defaultRequestUnits(actor, financeUnits()), []);
    for (const key of ["volunteers.view", "volunteers.edit", "roles.assign", "accounts.view", "accounts.create",
      "events.edit", "events.manage", "events.publish", "events.delete", "achievements.manage", "forms.review"])
      assert.equal(canAny(actor, key), false, key);

    actor.grants.push({id:"directory", permission:"directory.view", effect:"deny"});
    actor.permissions = buildPermissions(actor);
    assert.deepEqual(workspaceData(actor).map(t => t.href), ["/team/events"]);
    actor.assignments.push({roleId:"programs-lead", university:null, sector:null});
    actor.permissions = buildPermissions(actor);
    assert.deepEqual(workspaceData(actor).filter(t => t.id === "volunteers").map(t => t.href), ["/team/volunteers"]);
    assert.deepEqual(defaultRequestUnits(actor, financeUnits()).map(u => u.id), ["c:programs"]);
  }
});
