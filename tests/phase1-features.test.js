import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testDatabase, person } from "./helpers/database.js";
import { createTeamStore } from "../server/team-store.js";
import { createPlatformStore } from "../server/platform/store.js";
import { createAdminHandler } from "../server/admin-api.js";
import { createFormsHandler, createPublicFormHandler } from "../server/forms-api.js";
import { hashPassword } from "../server/auth.js";
import { createAccountSession, currentActor, navFor } from "../server/platform/session.js";
import { can, isSuperAdmin } from "../server/platform/access.js";

let db, sql, team, platform, ownerCookie;

before(async () => {
  process.env.SAHWA_SESSION_SECRET ||= "sahwa-test-secret-0123456789abcdef";
  ({ db, sql } = await testDatabase());
  team = createTeamStore(() => sql);
  platform = createPlatformStore(() => sql);
  const ownerId = randomUUID();
  await sql.query(
    `INSERT INTO sahwa_accounts(id,volunteer_id,username,email,password_hash,must_change_password,is_owner,display_name)
     VALUES ($1,NULL,'owner','owner@sahwa.example',$2,false,true,'أدمن المنصة')`,
    [ownerId, await hashPassword("OwnerPass123")],
  );
  ownerCookie = (await createAccountSession(ownerId, false, new Request("http://localhost/"), platform)).split(";")[0];
});

after(async () => {
  await db.close();
});

function req(path, method = "GET", body, cookie = "") {
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  if (method !== "GET") headers.set("origin", "http://localhost");
  if (body !== undefined) headers.set("content-type", "application/json");
  return new Request(`http://localhost/api/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function createMember(fullName, { university = "استنيا", gender = "شاب", roleId = "university-volunteer", sector = "youth" } = {}) {
  const v = await team.createVolunteer(person({ fullName, university, gender, status: "نشط" }));
  if (roleId) {
    await platform.addAssignment({
      volunteerId: v.id,
      roleId,
      university: roleId === "sahwa-lead" || roleId.startsWith("central-") || roleId === "expansion-lead" ? null : university,
      sector: roleId === "sahwa-lead" || roleId === "expansion-lead" ? null : sector,
      assignedBy: "test",
      source: "test",
    });
  }
  const account = await platform.createAccount({
    volunteerId: v.id,
    username: `u.${v.id.slice(0, 8)}`,
    email: `${v.id.slice(0, 8)}@sahwa.example`,
    passwordHash: await hashPassword("MemberPass123"),
    mustChange: false,
    expiresAt: null,
    createdBy: "test",
  });
  const cookie = (await createAccountSession(account.id, false, new Request("http://localhost/"), platform)).split(";")[0];
  return { id: v.id, accountId: account.id, cookie };
}

test("Super Admin is distinct from sahwa-lead and supports 3-level permissions + restore defaults", async () => {
  const admin = createAdminHandler(team, platform);
  const lead = await createMember("مسؤول صحوة العام", { roleId: "sahwa-lead" });
  const activityLead = await createMember("مسؤول أنشطة", { roleId: "internal-activities-lead" });

  const leadActor = await currentActor(req("auth", "GET", undefined, lead.cookie), { platformStore: platform });
  assert.equal(isSuperAdmin(leadActor), false, "sahwa-lead is NOT automatically Super Admin");
  assert.equal(can(leadActor, "permissions.manage"), false);
  assert.equal(can(leadActor, "settings.manage"), false);

  // sahwa-lead cannot promote himself or anyone to Super Admin
  assert.equal(
    (await admin(req("admin", "POST", { action: "set-super-admin", volunteerId: activityLead.id, enabled: true }, lead.cookie))).status,
    403,
  );

  // Owner (Super Admin) can view permissions list and person-permissions
  const permsList = await admin(req("admin?view=permissions", "GET", undefined, ownerCookie));
  assert.equal(permsList.status, 200);
  const permsData = await permsList.json();
  assert.ok(permsData.people.length >= 2);
  assert.ok(permsData.sections.some((s) => s.id === "relations"));

  // Grant extra permission (relations.view + relations.open) to activities lead
  assert.equal(
    (await admin(req("admin", "POST", { action: "grant", volunteerId: activityLead.id, permission: "relations.view", reason: "تكليف" }, ownerCookie))).status,
    200,
  );
  const updatedActor = await currentActor(req("auth", "GET", undefined, activityLead.cookie), { platformStore: platform });
  assert.equal(can(updatedActor, "relations.view"), true);
  assert.equal(can(updatedActor, "relations.open"), true);

  // Restore defaults revokes custom grants
  assert.equal(
    (await admin(req("admin", "POST", { action: "restore-defaults", volunteerId: activityLead.id }, ownerCookie))).status,
    200,
  );
  const restoredActor = await currentActor(req("auth", "GET", undefined, activityLead.cookie), { platformStore: platform });
  assert.equal(can(restoredActor, "relations.view"), false);

  // Promote activityLead to Super Admin, verify nav & permissions, then demote
  assert.equal(
    (await admin(req("admin", "POST", { action: "set-super-admin", volunteerId: activityLead.id, enabled: true }, ownerCookie))).status,
    200,
  );
  // New session after session_version bump
  const newCookie = (await createAccountSession(activityLead.accountId, false, new Request("http://localhost/"), platform)).split(";")[0];
  const promoted = await currentActor(req("auth", "GET", undefined, newCookie), { platformStore: platform });
  assert.equal(isSuperAdmin(promoted), true);
  assert.equal(can(promoted, "settings.manage"), true);
  assert.equal(navFor(promoted).globalAdmin, true);
});

test("Public volunteer form works without login, enforces spam/rate limits, and never auto-creates accounts", async () => {
  const pub = createPublicFormHandler(platform);
  const forms = createFormsHandler(team, platform);
  const expansionLead = await createMember("مسؤول التوسع", { roleId: "expansion-lead" });

  // Unauthenticated GET works and includes dynamic universities/branches
  const getRes = await pub(req("public/forms/volunteer", "GET"), "volunteer");
  assert.equal(getRes.status, 200);
  const { form } = await getRes.json();
  assert.equal(form.slug, "volunteer");
  assert.equal(form.open, true);
  assert.ok(form.fields.some((f) => f.id === "university" && f.options.includes("أخرى / غير مدرجة")));

  const beforeVolunteers = (await platform.people(false)).length;

  // Honeypot blocks spam
  const spamRes = await pub(
    req("public/forms/volunteer", "POST", { _hp: "bot", answers: {} }),
    "volunteer",
  );
  assert.equal(spamRes.status, 400);

  // Valid submission without login succeeds
  const validAnswers = {
    full_name: "سالم عبد الله",
    phone: "+905551234567",
    birth_date: "2003-05-10",
    gender: "شاب",
    university: "استنيا",
    other_university: "",
    major: "هندسة البرمجيات",
    study_year: "السنة الثانية",
    branch: "استنيا",
  };
  const postRes = await pub(req("public/forms/volunteer", "POST", { answers: validAnswers }), "volunteer");
  assert.equal(postRes.status, 201);
  const { id: subId } = await postRes.json();

  // No volunteer account was auto-created
  assert.equal((await platform.people(false)).length, beforeVolunteers);

  // Unauthorized regular volunteer cannot view responses
  const regular = await createMember("متطوع عادي", { roleId: "university-volunteer" });
  assert.equal(
    (await forms(req(`forms?view=responses&formId=${form.id}`, "GET", undefined, regular.cookie))).status,
    403,
  );

  // Owner (Super Admin) can view responses and update application status
  const respList = await forms(req(`forms?view=responses&formId=${form.id}`, "GET", undefined, ownerCookie));
  assert.equal(respList.status, 200);
  const respData = await respList.json();
  const sub = respData.submissions.find((s) => s.id === subId);
  assert.ok(sub);
  assert.equal(sub.applicationStatus, "new");

  assert.equal(
    (await forms(req("forms", "PUT", { action: "respond-application", id: subId, revision: sub.revision, applicationStatus: "contacted", response: "تم التواصل عبر واتساب" }, ownerCookie))).status,
    200,
  );

  // Rate limiting: 4 more allowed (total 5 in 10 min), 6th returns 429
  for (let i = 0; i < 4; i++) {
    assert.equal((await pub(req("public/forms/volunteer", "POST", { answers: validAnswers }), "volunteer")).status, 201);
  }
  assert.equal((await pub(req("public/forms/volunteer", "POST", { answers: validAnswers }), "volunteer")).status, 429);

  // Closing the form blocks further public submissions
  const manageRes = await (await forms(req("forms?view=manage", "GET", undefined, ownerCookie))).json();
  const volDef = manageRes.forms.find((f) => f.slug === "volunteer");
  assert.equal(
    (await forms(req("forms", "PUT", { action: "set-status", id: volDef.id, revision: volDef.revision, status: "closed" }, ownerCookie))).status,
    200,
  );
  assert.equal((await pub(req("public/forms/volunteer", "POST", { answers: validAnswers }), "volunteer")).status, 409);
  assert.ok(expansionLead.id);
});

test("Internal form targeting, duplication without responses, and organizational history timeline", async () => {
  const forms = createFormsHandler(team, platform);
  const admin = createAdminHandler(team, platform);
  const istinyeMember = await createMember("عضو استنيا", { university: "استنيا", roleId: "university-volunteer" });
  const bilgiMember = await createMember("عضو بيلجي", { university: "بيلجي", roleId: "university-volunteer" });

  // Create internal form targeted only at استنيا
  assert.equal(
    (await forms(
      req(
        "forms",
        "PUT",
        {
          action: "save-form",
          form: {
            title: "استمارة استنيا الخاصة",
            description: "خاصة بفرع استنيا",
            formType: "internal",
            status: "published",
            fields: [{ id: "note", label: "ملاحظة", type: "short_text", required: true }],
            audience: { sectors: ["youth", "women"], scope: "all", universities: ["استنيا"], roles: [], people: [] },
            routing: { by: "fixed", role: "sahwa-lead" },
          },
        },
        ownerCookie,
      ),
    )).status,
    200,
  );

  const istinyeForms = (await (await forms(req("forms", "GET", undefined, istinyeMember.cookie))).json()).forms;
  const bilgiForms = (await (await forms(req("forms", "GET", undefined, bilgiMember.cookie))).json()).forms;
  const targetForm = istinyeForms.find((f) => f.title === "استمارة استنيا الخاصة");
  assert.ok(targetForm, "Targeted university member sees the form");
  assert.ok(!bilgiForms.some((f) => f.title === "استمارة استنيا الخاصة"), "Other university member does NOT see it");

  // Duplicate form without copying responses
  await forms(req("forms", "POST", { formId: targetForm.id, answers: { note: "مشاركة" } }, istinyeMember.cookie));
  const dupRes = await forms(req("forms", "POST", { action: "duplicate-form", id: targetForm.id }, ownerCookie));
  assert.equal(dupRes.status, 201);
  const { id: dupId } = await dupRes.json();
  const dupResponses = await (await forms(req(`forms?view=responses&formId=${dupId}`, "GET", undefined, ownerCookie))).json();
  assert.equal(dupResponses.submissions.length, 0);

  // Organizational history: add past role, update dates, and set joinedOn
  assert.equal(
    (await admin(
      req(
        "admin",
        "POST",
        {
          action: "add-historical-role",
          volunteerId: istinyeMember.id,
          roleId: "internal-activities-member",
          university: "بيلجي",
          startsOn: "2023-10-01",
          endsOn: "2024-06-01",
          notes: "فترة سابقة في جامعة بيلجي",
        },
        ownerCookie,
      ),
    )).status,
    201,
  );
  assert.equal(
    (await admin(req("admin", "POST", { action: "set-joined-on", volunteerId: istinyeMember.id, joinedOn: "2023-09-15" }, ownerCookie))).status,
    200,
  );

  const personRes = await (await admin(req(`admin?view=person&id=${istinyeMember.id}`, "GET", undefined, ownerCookie))).json();
  assert.equal(personRes.joinedOn, "2023-09-15");
  assert.equal(personRes.assignments.filter((a) => a.status === "active").length, 1);
  assert.equal(personRes.assignments.filter((a) => a.status === "ended").length, 1);
  assert.equal(personRes.assignments.find((a) => a.status === "ended").notes, "فترة سابقة في جامعة بيلجي");
});
