import { assignmentScope, canRecruit } from "./platform/assignment.js";
import { TeamError, UUID, date } from "./team-data.js";
import { json, readInput, errorResponse } from "./http.js";
import { requireActor, forbidden, temporaryCredential, validateNewPassword, USERNAME } from "./platform/session.js";
import { hashPassword } from "./auth.js";
import {
  PERMISSIONS,
  PERMISSION_KEYS,
  PERMISSION_SECTIONS,
  NON_DELEGABLE,
  assignmentManageTargets,
  buildPermissions,
  can,
  canAny,
  covers,
  isGlobalAdmin,
  isSuperAdmin,
  mayAssignRole,
  isProtectedLead,
  mayManagePerson,
  roleDefaults,
  roleSectionStates,
  scopesFor,
  volunteerTargets,
} from "./platform/access.js";
import { describeAssignment, directoryGroups, loadRealm, visibleToViewer } from "./platform/service.js";
import { uniqueUsername, RESERVED } from "./platform/usernames.js";
import {
  CENTRAL,
  LEGACY_ROLE_MAP,
  LEGACY_SUGGESTIONS,
  PLATFORM_ROLES,
  TEAM_TITLES,
  roleById,
  roleTitle,
  sectorForGender,
} from "../shared/platform-roles.js";
import { volunteerRolesById } from "../shared/volunteer-roles.js";

const LEVELS = ["متطوع", "عضو فاعل", "مسؤول"];
const nullableText = (value, max) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const sectorValue = (value) => (value === "youth" || value === "women" ? value : null);
const uuid = (value, label = "السجل") => {
  if (typeof value !== "string" || !UUID.test(value)) throw new TeamError(`${label} غير صالح.`);
  return value;
};

async function loadTarget(platformStore, actor, volunteerId) {
  const person = await platformStore.person(uuid(volunteerId, "المتطوع"));
  if (!person || person.isTest !== actor.isTest || person.archivedAt) throw new TeamError("المتطوع غير موجود.", 404, "NOT_FOUND");
  const assignments = await platformStore.assignmentsOf(person.id, { includeScheduled: true });
  const sector = sectorForGender(person.gender);
  return { person: { ...person, sector }, assignments, targets: volunteerTargets({ ...person, sector }, assignments) };
}

function actorLabel(actor) {
  return `${actor.fullName} (${actor.username})`;
}

function grantInput(input) {
  const permission = typeof input.permission === "string" ? input.permission : "";
  if (!PERMISSION_KEYS.has(permission)) throw new TeamError("اختر صلاحية من القائمة.");
  const effect = input.effect === "deny" ? "deny" : "allow";
  const university = nullableText(input.university, 120);
  const sector = sectorValue(input.sector);
  const team = nullableText(input.team, 64);
  if (team && !TEAM_TITLES[team]) throw new TeamError("اختر فريقًا من القائمة.");
  const expiresOn = input.expiresOn ? date(String(input.expiresOn), "تاريخ انتهاء") : "";
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 300) : "";
  if (!reason) throw new TeamError("اكتب سبب منح الصلاحية أو منعها.");
  return { permission, effect, university, sector, team, reason, expiresAt: expiresOn ? `${expiresOn}T23:59:59+03:00` : null };
}

// Legacy titles that the migration could not match with confidence.
function reviewItems(realm, people) {
  const assigned = new Set(realm.assignments.map((a) => a.volunteerId));
  return people
    .filter((p) => !assigned.has(p.id) && (p.roleId || p.responsibility))
    .map((p) => {
      const legacy = p.roleId ? volunteerRolesById.get(p.roleId) : null;
      const clear = p.roleId ? LEGACY_ROLE_MAP[p.roleId] : null;
      const suggestion = p.roleId ? LEGACY_SUGGESTIONS[p.roleId] : null;
      let reason = "المسمى الحالي لا يطابق أيًّا من التصنيفات المعتمدة بصورة واضحة.";
      if (clear) reason = "المطابقة تحتاج جامعة أو نوعًا (شاب/بنت) يتوافق مع الدور.";
      else if (suggestion) reason = suggestion.reason;
      return {
        id: p.id,
        fullName: p.fullName,
        university: p.university,
        gender: p.gender,
        currentTitle: legacy?.title || p.responsibility,
        detail: p.team,
        suggestedRole: clear?.roleId || suggestion?.roleId || null,
        suggestedTitle: clear?.roleId || suggestion?.roleId ? roleTitle(clear?.roleId || suggestion.roleId, clear?.sector || sectorForGender(p.gender)) : "",
        reason,
      };
    });
}

export function createAdminHandler(teamStore, platformStore) {
  const stores = { teamStore, platformStore };
  return async (request) => {
    try {
      const actor = await requireActor(request, stores);
      const isTest = actor.isTest;
      const label = actorLabel(actor);
      const audit = (action, target, details) => platformStore.audit({ actor: label, actorVolunteer: actor.volunteerId, action, target, details, isTest });

      if (request.method === "GET") {
        const view = new URL(request.url).searchParams.get("view") || "officials";
        if (view === "officials" || view === "accounts") {
          if (!canAny(actor, "accounts.view")) throw forbidden();
          const realm = await loadRealm(platformStore, isTest);
          const byUniversity = new Map();
          for (const p of realm.people) {
            const own = realm.assignmentsByPerson.get(p.id) || [];
            const targets = volunteerTargets(p, own);
            if (!can(actor, "accounts.view", targets)) continue;
            const mayChange = (permission) => p.id !== actor.volunteerId && mayManagePerson(actor, own, permission, p) && can(actor, permission, targets);
            const described = own.map((a) => describeAssignment(a, p.sector));
            const key = p.university || "مركزي / بدون جامعة";
            if (!byUniversity.has(key)) byUniversity.set(key, []);
            byUniversity.get(key).push({
              volunteerId: p.id,
              fullName: p.fullName,
              university: p.university || "",
              gender: p.gender || "",
              role: described[0] || { title: p.responsibility || "متطوع", scope: p.university || "مركزي" },
              roles: described.map((r) => ({ title: r.title, scope: r.scope })),
              account: p.accountId ? { username: p.username, email: p.accountEmail, status: p.accountStatus, pending: p.mustChangePassword, lastResetAt: p.lastResetAt, lastLoginAt: p.lastLoginAt } : { status: "none" },
              canCreate: mayChange("accounts.create"),
              canReset: mayChange("accounts.reset"),
              canSuspend: mayChange("accounts.suspend"),
            });
          }
          const groups = [...byUniversity.entries()]
            .sort(([a], [b]) => {
              if (a === "مركزي / بدون جامعة") return 1;
              if (b === "مركزي / بدون جامعة") return -1;
              return a.localeCompare(b, "ar");
            })
            .map(([title, people]) => ({ id: title, title, people }));
          return json({ groups });
        }
        if (view === "review") {
          if (!isGlobalAdmin(actor)) throw forbidden();
          const realm = await loadRealm(platformStore, isTest);
          return json({ items: reviewItems(realm, realm.people) });
        }
        if (view === "grants") {
          if (!canAny(actor, "permissions.manage") && !canAny(actor, "permissions.delegate")) throw forbidden();
          const [grants, realm] = await Promise.all([platformStore.allGrants(isTest), loadRealm(platformStore, isTest)]);
          const global = isGlobalAdmin(actor);
          const people = realm.people.flatMap((p) => {
            const own = realm.assignmentsByPerson.get(p.id) || [];
            if (p.id === actor.volunteerId || isProtectedLead(own) || (!global && !can(actor, "permissions.delegate", volunteerTargets(p, own)))) return [];
            return [{ id: p.id, fullName: p.fullName, university: p.university, groups: directoryGroups(p, own) }];
          });
          return json({
            grants: global ? grants : grants.filter((g) => g.grantedBy === label),
            people,
            permissions: PERMISSIONS.filter((p) => global || (!NON_DELEGABLE.has(p.key) && canAny(actor,p.key))).map((p) => ({ ...p, delegable: !NON_DELEGABLE.has(p.key) })),
            teams: Object.entries(TEAM_TITLES).map(([id, title]) => ({ id, title })),
            delegateScopes: isGlobalAdmin(actor) ? null : scopesFor(actor, "permissions.delegate"),
          });
        }
        if (view === "permissions") {
          if (!canAny(actor, "permissions.manage") && !canAny(actor, "permissions.delegate")) throw forbidden();
          const [grants, realm] = await Promise.all([platformStore.allGrants(isTest), loadRealm(platformStore, isTest)]);
          const global = isGlobalAdmin(actor);
          const grantCountByPerson = new Map();
          for (const g of grants) grantCountByPerson.set(g.volunteerId, (grantCountByPerson.get(g.volunteerId) || 0) + 1);
          const people = realm.people.flatMap((p) => {
            const own = realm.assignmentsByPerson.get(p.id) || [];
            if (!global && (p.id === actor.volunteerId || isProtectedLead(own) || !can(actor, "permissions.delegate", volunteerTargets(p, own)))) return [];
            const described = own.map((a) => describeAssignment(a, p.sector));
            return [{
              id: p.id,
              fullName: p.fullName,
              university: p.university || "",
              status: p.status,
              membershipLevel: p.membershipLevel,
              accountStatus: p.accountId ? p.accountStatus : "none",
              username: p.username || "",
              isSuperAdmin: Boolean(p.isSuperAdmin),
              roles: described.map((r) => ({ roleId: r.roleId, title: r.title, team: r.team, teamTitle: r.teamTitle, scope: r.scope })),
              customGrantsCount: grantCountByPerson.get(p.id) || 0,
              groups: directoryGroups(p, own),
            }];
          });
          const permByKey = new Map(PERMISSIONS.map((p) => [p.key, p]));
          const sections = PERMISSION_SECTIONS.map((s) => ({
            ...s,
            permissions: s.permissions
              .map((item) => {
                const def = permByKey.get(item.key);
                return def ? { ...def, kind: item.kind, delegable: !NON_DELEGABLE.has(item.key) } : null;
              })
              .filter((p) => p && (global || (p.delegable && canAny(actor, p.key)))),
          })).filter((s) => s.permissions.length > 0);
          const roleOverrides = await platformStore.setting("role.sectionOverrides", {});
          return json({
            people,
            sections,
            roles: PLATFORM_ROLES.map((r) => ({ id: r.id, title: r.title, category: r.category, team: r.team })),
            roleStates: Object.fromEntries(PLATFORM_ROLES.map((r) => [r.id, roleSectionStates(r.id, roleOverrides)])),
            teams: Object.entries(TEAM_TITLES).map(([id, title]) => ({ id, title })),
            isSuperAdmin: isSuperAdmin(actor),
          });
        }
        if (view === "person-permissions") {
          if (!canAny(actor, "permissions.manage") && !canAny(actor, "permissions.delegate")) throw forbidden();
          const { person, assignments, targets } = await loadTarget(platformStore, actor, new URL(request.url).searchParams.get("id"));
          const global = isGlobalAdmin(actor);
          if (!global && (isProtectedLead(assignments) || !can(actor, "permissions.delegate", targets))) throw forbidden();
          const [grants, account, roleOverrides] = await Promise.all([
            platformStore.grantsOf(person.id),
            platformStore.accountForVolunteer(person.id),
            platformStore.setting("role.sectionOverrides", {}),
          ]);
          const targetActor = {
            kind: "account",
            id: person.id,
            volunteerId: person.id,
            status: person.status,
            isSuperAdmin: Boolean(account?.isSuperAdmin),
            assignments: assignments.map((a) => ({ id: a.id, roleId: a.roleId, university: a.university, sector: a.sector })),
            grants,
          };
          const built = buildPermissions(targetActor, roleOverrides);
          const roleSources = new Map();
          if (person.status === "نشط") {
            for (const a of assignments) {
              for (const [perm] of roleDefaults(a.roleId)) {
                if (!roleSources.has(perm)) roleSources.set(perm, []);
                roleSources.get(perm).push(roleTitle(a.roleId, a.sector || person.sector));
              }
            }
          }
          return json({
            person: {
              id: person.id,
              fullName: person.fullName,
              university: person.university,
              status: person.status,
              accountId: account?.accountId || null,
              accountStatus: account?.accountStatus || "none",
              username: account?.username || "",
              isSuperAdmin: Boolean(account?.isSuperAdmin),
              roles: assignments.map((a) => describeAssignment(a, person.sector)),
            },
            grants,
            allow: built.allow,
            deny: built.deny,
            roleSources: Object.fromEntries(roleSources),
          });
        }
        if (view === "audit") {
          if (!canAny(actor, "audit.view")) throw forbidden();
          return json({ log: await platformStore.auditLog(isTest) });
        }
        if (view === "archived") {
          if (!isGlobalAdmin(actor)) throw forbidden();
          return json({ people: (await platformStore.people(isTest, { includeArchived: true })).filter((p) => p.archivedAt).map((p) => ({ id: p.id, fullName: p.fullName, university: p.university, archivedAt: p.archivedAt })) });
        }
        if (view === "settings") {
          if (!canAny(actor, "settings.manage")) throw forbidden();
          const [crossSector, dashboardSections, homeVolunteerForm] = await Promise.all([
            platformStore.setting("directory.crossSector", "leads"),
            platformStore.setting("dashboard.sections", [
              { id: "welcome", title: "رسالة الترحيب", visible: true, order: 1, audience: "all" },
              { id: "role", title: "دوري في صحوة", visible: true, order: 2, audience: "all" },
              { id: "community", title: "ما يجري في صحوة", visible: true, order: 3, audience: "all" },
              { id: "achievements", title: "مسيرة عطائك في صحوة", visible: true, order: 4, audience: "all" },
            ]),
            platformStore.setting("public.homeVolunteerForm", {
              enabled: true,
              formSlug: "volunteer",
              eyebrow: "كُنْ جُزْءًا مِنَ الأَثَرِ",
              title: "فرصة للتطوع في صحوة",
              description: "انضم إلى فريق صحوة الطلابي وكن شريكًا في صناعة الأثر.",
              buttonText: "فرصة للتطوع في صحوة",
              placement: "bottom",
            }),
          ]);
          return json({
            settings: {
              "directory.crossSector": crossSector,
              "dashboard.sections": dashboardSections,
              "public.homeVolunteerForm": homeVolunteerForm,
            },
          });
        }
        if (view === "person") {
          const { person, assignments, targets } = await loadTarget(platformStore, actor, new URL(request.url).searchParams.get("id"));
          if (!can(actor, "volunteers.view", targets)) throw forbidden();
          const history = await platformStore.assignmentsOf(person.id, { includeEnded: true });
          const grants = canAny(actor, "permissions.manage") ? await platformStore.grantsOf(person.id) : [];
          return json({
            joinedOn: person.joinedOn || "",
            assignments: history.map((a) => ({
              ...describeAssignment(a, person.sector),
              status: a.status,
              startsOn: a.startsOn,
              endsOn: a.endsOn,
              notes: a.notes || "",
              endReason: a.endReason || "",
              assignedBy: a.assignedBy,
              endedBy: a.endedBy || "",
            })),
            active: assignments.length,
            grants,
          });
        }
        return json({ error: "طلب غير معروف." }, 400);
      }

      if (request.method !== "POST") return json({ error: "طريقة طلب غير متاحة." }, 405);
      const input = await readInput(request, 32 * 1024);
      const action = input.action;

      if (action === "assign-role" || action === "replace-role") {
        const { person, assignments } = await loadTarget(platformStore, actor, input.volunteerId);
        if (person.archivedAt) throw new TeamError("السجل مؤرشف.", 409);
        if (person.id === actor.volunteerId) throw forbidden("لا يمكنك تعديل أدوارك بنفسك.");
        const role = roleById(input.roleId);
        const scope = assignmentScope(role, person, input);
        if (!mayAssignRole(actor, role.id)) throw forbidden("لا تملك حق إسناد هذا الدور.");
        if (!canRecruit(actor, person, assignments, role.id, scope.university)) throw forbidden("هذا الإسناد خارج نطاق صلاحياتك.");
        if (!isGlobalAdmin(actor)) {
          const policy = await platformStore.setting("directory.crossSector", "leads");
          if ((role.sector !== "none" && !visibleToViewer(actor, actor.assignments, person, assignments, policy))
            || !can(actor, "directory.view", volunteerTargets(person, assignments))) throw forbidden();
        }
        const startsOn = input.startsOn ? date(String(input.startsOn), "تاريخ بداية التكليف") : "";
        const next = { volunteerId: person.id, roleId: role.id, university: scope.university, sector: scope.sector, startsOn, assignedBy: label, source: isTest ? "test" : "manual" };
        if (action === "replace-role") {
          const previous = assignments.find((a) => a.id === input.assignmentId);
          const canReplace = previous && assignmentManageTargets(previous, person).some((t) => mayAssignRole(actor, previous.roleId, t));
          if (!canReplace) throw forbidden();
          if (startsOn && startsOn > new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" })) throw new TeamError("اختر تاريخ اليوم أو تاريخًا سابقًا لاستبدال التكليف.");
          const id = await platformStore.replaceAssignment(previous.id, next);
          await audit("role.replace", person.id, { previous: previous.id, assignmentId: id, roleId: role.id });
          return json({ assigned: true, id });
        }
        const id = await platformStore.addAssignment(next);
        await audit("role.assign", person.id, { roleId: role.id, university: scope.university, sector: scope.sector, assignmentId: id, previousCount: assignments.length });
        return json({ assigned: true, id });
      }

      if (action === "end-role") {
        const assignment = await platformStore.assignment(uuid(input.assignmentId, "الإسناد"));
        if (!assignment) throw new TeamError("الإسناد غير موجود.", 404);
        const { person, assignments } = await loadTarget(platformStore, actor, assignment.volunteerId);
        if (isProtectedLead(assignments)) throw forbidden();
        if (person.id === actor.volunteerId) throw forbidden("لا يمكنك تعديل أدوارك بنفسك.");
        const allowedEnd = assignmentManageTargets(assignment, person).some(
          (t) => mayAssignRole(actor, assignment.roleId, t) && can(actor, "roles.assign", t),
        );
        if (!allowedEnd) throw forbidden("إنهاء هذا الدور خارج نطاق صلاحياتك.");
        const endReason = typeof input.endReason === "string" ? input.endReason.trim().slice(0, 200) : "";
        await platformStore.endAssignment(assignment.id, label, endReason);
        await audit("role.end", person.id, { roleId: assignment.roleId, university: assignment.university, sector: assignment.sector });
        return json({ ended: true });
      }

      if (action === "update-assignment-history") {
        const assignment = await platformStore.assignment(uuid(input.assignmentId, "الإسناد"));
        if (!assignment) throw new TeamError("الإسناد غير موجود.", 404);
        const { person, assignments, targets } = await loadTarget(platformStore, actor, assignment.volunteerId);
        if ((isProtectedLead(assignments) && !isGlobalAdmin(actor)) || (!mayManagePerson(actor, assignments, "volunteers.edit", person) && !can(actor, "roles.assign", targets))) {
          throw forbidden();
        }
        const startsOn = input.startsOn ? date(String(input.startsOn), "تاريخ البداية") : "";
        const endsOn = input.endsOn ? date(String(input.endsOn), "تاريخ النهاية") : "";
        if (startsOn && endsOn && startsOn > endsOn) throw new TeamError("تاريخ النهاية يجب أن يكون بعد تاريخ البداية.");
        const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 500) : "";
        const endReason = typeof input.endReason === "string" ? input.endReason.trim().slice(0, 200) : "";
        await platformStore.updateAssignmentHistory(assignment.id, { startsOn, endsOn, notes, endReason });
        await audit("role.history-update", person.id, { roleId: assignment.roleId, startsOn, endsOn });
        return json({ saved: true });
      }

      if (action === "add-historical-role") {
        const { person, assignments, targets } = await loadTarget(platformStore, actor, input.volunteerId);
        if ((isProtectedLead(assignments) && !isGlobalAdmin(actor)) || (!mayManagePerson(actor, assignments, "roles.assign", person) && !can(actor, "roles.assign", targets))) {
          throw forbidden();
        }
        const role = roleById(input.roleId);
        if (!role) throw new TeamError("اختر دورًا صحيحًا.");
        const scope = assignmentScope(role, person, input);
        const startsOn = input.startsOn ? date(String(input.startsOn), "تاريخ البداية") : "";
        const endsOn = input.endsOn ? date(String(input.endsOn), "تاريخ النهاية") : "";
        if (startsOn && endsOn && startsOn > endsOn) throw new TeamError("تاريخ النهاية يجب أن يكون بعد تاريخ البداية.");
        const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 500) : "";
        const id = await platformStore.addHistoricalAssignment({
          volunteerId: person.id,
          roleId: role.id,
          university: scope.university,
          sector: scope.sector,
          startsOn,
          endsOn,
          notes,
          assignedBy: label,
          source: isTest ? "test" : "manual",
        });
        await audit("role.history-add", person.id, { roleId: role.id, university: scope.university, startsOn, endsOn });
        return json({ added: true, id }, 201);
      }

      if (action === "set-joined-on") {
        const { person, assignments, targets } = await loadTarget(platformStore, actor, input.volunteerId);
        if (!mayManagePerson(actor, assignments, "volunteers.edit", person) || !can(actor, "volunteers.edit", targets)) {
          throw forbidden();
        }
        const joinedOn = input.joinedOn ? date(String(input.joinedOn), "تاريخ الانضمام") : "";
        await platformStore.setJoinedOn(person.id, joinedOn);
        await audit("volunteer.edit", person.id, { joinedOn });
        return json({ saved: true });
      }

      if (action === "set-level") {
        const { person, assignments, targets } = await loadTarget(platformStore, actor, input.volunteerId);
        if (!LEVELS.includes(input.level)) throw new TeamError("اختر المستوى التنظيمي من القائمة.");
        if (person.id === actor.volunteerId || !mayManagePerson(actor, assignments, "volunteers.edit", person) || !can(actor, "volunteers.edit", targets)) throw forbidden();
        await platformStore.setMembershipLevel(person.id, input.level);
        await audit("volunteer.level", person.id, { from: person.membershipLevel, to: input.level });
        return json({ saved: true });
      }

      if (["create-account", "reset-account", "suspend-account", "reactivate-account"].includes(action)) {
        const { person, assignments, targets } = await loadTarget(platformStore, actor, input.volunteerId);
        if (person.archivedAt) throw new TeamError("السجل مؤرشف.", 409);
        if (person.id === actor.volunteerId) throw forbidden("لا يمكنك إدارة حسابك من هنا. استخدم إعدادات الحساب.");

        const permission = { "create-account": "accounts.create", "reset-account": "accounts.reset", "suspend-account": "accounts.suspend", "reactivate-account": "accounts.suspend" }[action];
        const bootstrapHead = action === "create-account" && actor.kind === "owner";
        if ((!bootstrapHead && !mayManagePerson(actor, assignments, permission, person)) || !can(actor, permission, targets)) throw forbidden();
        const account = await platformStore.accountForVolunteer(person.id);
        // Accept an admin-chosen password on account creation or reset (validated,
        // hashed, and requiring change on first login for new accounts); otherwise
        // generate a random one-time temporary password.
        async function credentialFor() {
          if ((action === "create-account" || action === "reset-account") && typeof input.password === "string" && input.password) {
            validateNewPassword(input.password);
            const mustChange = action === "create-account" ? true : input.requireChange !== false;
            return { chosen: true, hash: await hashPassword(input.password), expiresAt: null, mustChange };
          }
          return { ...(await temporaryCredential()), mustChange: true };
        }
        if (action === "create-account") {
          // An existing account is reused; its password is never replaced here.
          if (account) return json({ existing: true, username: account.username, status: account.accountStatus }, 200);
          const email = typeof input.email === "string" && input.email.trim() ? input.email.trim().toLowerCase() : null;
          if (email && (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254)) throw new TeamError("أدخل بريدًا إلكترونيًا صحيحًا.");
          if (email && (await platformStore.emailTaken(email))) throw new TeamError("هذا البريد مستخدم في حساب آخر.", 409, "EMAIL_TAKEN");
          let username;
          if (typeof input.username === "string" && input.username.trim()) {
            username = input.username.trim().toLowerCase();
            if (!USERNAME.test(username) || RESERVED.has(username)) throw new TeamError("اسم المستخدم من 3 إلى 40 حرفًا لاتينيًا أو أرقامًا أو (. _ -).");
            if (await platformStore.usernameTaken(username)) throw new TeamError("اسم المستخدم هذا مستخدم بالفعل.", 409, "USERNAME_TAKEN");
          } else username = await uniqueUsername(person.fullName, (u) => platformStore.usernameTaken(u));
          const credential = await credentialFor();
          const created = await platformStore.createAccount({ volunteerId: person.id, username, email, passwordHash: credential.hash, mustChange: credential.mustChange, expiresAt: credential.expiresAt, createdBy: label });
          if (!created) {
            const current = await platformStore.accountForVolunteer(person.id);
            if (current) return json({ existing: true, username: current.username, status: current.accountStatus });
            throw new TeamError("تزامن إنشاء حساب آخر. أعد المحاولة.", 409);
          }
          await audit("account.create", person.id, { username, email });
          return json({ created: true, fullName: person.fullName, university: person.university, username, email, temporaryPassword: credential.password, chosenPassword: Boolean(credential.chosen), expiresAt: credential.expiresAt }, 201);
        }
        if (!account) throw new TeamError("لا يوجد حساب لهذا الشخص بعد.", 404);
        if (action === "reset-account") {
          const credential = await credentialFor();
          await platformStore.resetAccount(account.accountId, credential.hash, credential.expiresAt, credential.mustChange);
          await audit("account.reset", person.id, { username: account.username });
          return json({ reset: true, fullName: person.fullName, username: account.username, email: account.email || null, temporaryPassword: credential.password, chosenPassword: Boolean(credential.chosen), expiresAt: credential.expiresAt });
        }
        const status = action === "suspend-account" ? "suspended" : "active";
        await platformStore.setAccountStatus(account.accountId, status);
        await audit(action === "suspend-account" ? "account.suspend" : "account.reactivate", person.id, { username: account.username });
        return json({ status });
      }

      if (action === "grant") {
        const { person, assignments, targets } = await loadTarget(platformStore, actor, input.volunteerId);
        if ((isProtectedLead(assignments) && !isSuperAdmin(actor)) || (!isGlobalAdmin(actor) && !can(actor, "permissions.delegate", targets))) throw forbidden();
        if (person.id === actor.volunteerId) throw forbidden("لا يمكنك تعديل صلاحياتك بنفسك.");
        const grant = grantInput(input);
        if (!isGlobalAdmin(actor)) {
          // Delegation: only permissions the actor holds, within the actor's
          // delegation scope, never the non-delegable ones, never a deny.
          const instance = { university: grant.university, sector: grant.sector, team: grant.team };
          const delegates = scopesFor(actor, "permissions.delegate").some((s) => covers(s, instance));
          const holds = scopesFor(actor, grant.permission).some((s) => covers(s, instance));
          const overlaps = (d) => ["university", "sector", "team"].every((k) => !instance[k] || !d[k] || d[k] === instance[k]);
          if (actor.permissions.deny.some((d) => [grant.permission, "permissions.delegate"].includes(d.permission) && overlaps(d))) throw forbidden();
          if (!delegates || !holds || NON_DELEGABLE.has(grant.permission) || grant.effect === "deny") throw forbidden("لا يمكنك تفويض صلاحية لا تملكها أو خارج نطاقك.");
        }
        const id = await platformStore.addGrant({ ...grant, volunteerId: person.id, grantedBy: label, grantedByVolunteer: actor.volunteerId });
        await audit(grant.effect === "deny" ? "permission.deny" : "permission.grant", person.id, { permission: grant.permission, university: grant.university, sector: grant.sector, team: grant.team, expiresAt: grant.expiresAt, reason: grant.reason, id });
        return json({ granted: true, id });
      }

      if (action === "revoke-grant") {
        const grant = await platformStore.grant(uuid(input.grantId, "الصلاحية"));
        if (!grant) throw new TeamError("الصلاحية غير موجودة أو أُلغيت.", 404);
        const { person, assignments, targets } = await loadTarget(platformStore, actor, grant.volunteerId);
        if ((isProtectedLead(assignments) && !isSuperAdmin(actor)) || (!isGlobalAdmin(actor) && !can(actor, "permissions.delegate", targets))) throw forbidden();
        if (person.id === actor.volunteerId) throw forbidden("لا يمكنك تعديل صلاحياتك بنفسك.");
        if (!isGlobalAdmin(actor) && grant.grantedByVolunteer !== actor.volunteerId) throw forbidden();
        await platformStore.revokeGrant(grant.id, label);
        await audit("permission.revoke", person.id, { permission: grant.permission, id: grant.id });
        return json({ revoked: true });
      }

      if (action === "restore-defaults") {
        if (!isGlobalAdmin(actor) && !canAny(actor, "permissions.manage")) throw forbidden();
        const { person, assignments } = await loadTarget(platformStore, actor, input.volunteerId);
        if (isProtectedLead(assignments) && !isSuperAdmin(actor)) throw forbidden();
        if (person.id === actor.volunteerId) throw forbidden("لا يمكنك تعديل صلاحياتك بنفسك.");
        const count = await platformStore.revokeAllGrantsForVolunteer(person.id, label);
        await audit("permission.restore-defaults", person.id, { count });
        return json({ restored: true, count });
      }

      if (action === "set-super-admin") {
        if (!isSuperAdmin(actor)) throw forbidden("هذه الصلاحية محصورة بأدمن المنصة.");
        const { person } = await loadTarget(platformStore, actor, input.volunteerId);
        if (person.id === actor.volunteerId) throw forbidden("لا يمكنك تعديل صلاحية السوبر أدمن لحسابك.");
        const account = await platformStore.accountForVolunteer(person.id);
        if (!account) throw new TeamError("يجب إنشاء حساب دخول لهذا الشخص أولًا.", 400);
        const enabled = input.enabled === true;
        await platformStore.setSuperAdmin(account.accountId, enabled);
        await audit("account.super-admin", person.id, { username: account.username, enabled });
        return json({ saved: true, enabled });
      }

      if (action === "set-role-section") {
        if (!isGlobalAdmin(actor) && !canAny(actor, "permissions.manage")) throw forbidden();
        const roleId = typeof input.roleId === "string" ? input.roleId : "";
        const sectionId = typeof input.sectionId === "string" ? input.sectionId : "";
        if (!roleById(roleId)) throw new TeamError("اختر دورًا صحيحًا.");
        if (!PERMISSION_SECTIONS.some((s) => s.id === sectionId)) throw new TeamError("اختر قسمًا صحيحًا.");
        const enabled = input.enabled === true;
        const current = await platformStore.setting("role.sectionOverrides", {});
        const next = { ...(current && typeof current === "object" ? current : {}) };
        next[roleId] = { ...(next[roleId] && typeof next[roleId] === "object" ? next[roleId] : {}), [sectionId]: enabled };
        await platformStore.setSetting("role.sectionOverrides", next, label);
        await audit("role.permissions", null, { roleId, sectionId, enabled });
        return json({ saved: true, roleStates: roleSectionStates(roleId, next) });
      }

      if (action === "restore") {
        if (!isGlobalAdmin(actor)) throw forbidden();
        const id = uuid(input.volunteerId, "المتطوع");
        const person = await platformStore.person(id);
        if (!person || person.isTest !== isTest) throw new TeamError("المتطوع غير موجود.", 404);
        await platformStore.restorePerson(id);
        await audit("volunteer.restore", id, {});
        return json({ restored: true });
      }

      if (action === "settings") {
        if (!canAny(actor, "settings.manage")) throw forbidden();
        if (input.key === "directory.crossSector") {
          if (!["none", "leads", "all"].includes(input.value)) throw new TeamError("قيمة غير صالحة.");
          await platformStore.setSetting(input.key, input.value, label);
          await audit("settings.update", null, { key: input.key, value: input.value });
          return json({ saved: true });
        }
        if (input.key === "dashboard.sections") {
          const allowedIds = new Set(["welcome", "role", "community", "achievements", "forms"]);
          const allowedAudiences = new Set(["all", "leads", "volunteers", "university", "central"]);
          if (!Array.isArray(input.value) || !input.value.length) throw new TeamError("قائمة الأقسام غير صالحة.");
          const cleaned = input.value
            .filter((s) => s && allowedIds.has(s.id))
            .map((s, idx) => ({
              id: s.id,
              title: typeof s.title === "string" && s.title.trim() ? s.title.trim().slice(0, 80) : s.id,
              visible: Boolean(s.visible),
              order: Number.isFinite(Number(s.order)) ? Number(s.order) : idx + 1,
              audience: allowedAudiences.has(s.audience) ? s.audience : "all",
            }));
          await platformStore.setSetting(input.key, cleaned, label);
          await audit("settings.update", null, { key: input.key });
          return json({ saved: true });
        }
        if (input.key === "public.homeVolunteerForm") {
          const v = input.value || {};
          const cleaned = {
            enabled: Boolean(v.enabled),
            formSlug: typeof v.formSlug === "string" ? v.formSlug.trim().slice(0, 64) : "volunteer",
            eyebrow: typeof v.eyebrow === "string" ? v.eyebrow.trim().slice(0, 80) : "كُنْ جُزْءًا مِنَ الأَثَرِ",
            title: typeof v.title === "string" ? v.title.trim().slice(0, 120) : "فرصة للتطوع في صحوة",
            description: typeof v.description === "string" ? v.description.trim().slice(0, 300) : "",
            buttonText: typeof v.buttonText === "string" ? v.buttonText.trim().slice(0, 80) : "فرصة للتطوع في صحوة",
            placement: ["bottom", "after-hero", "after-vision"].includes(v.placement) ? v.placement : "bottom",
          };
          await platformStore.setSetting(input.key, cleaned, label);
          await audit("settings.update", null, { key: input.key, formSlug: cleaned.formSlug });
          return json({ saved: true });
        }
        throw new TeamError("إعداد غير معروف.");
      }

      return json({ error: "إجراء غير معروف." }, 400);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export const ROLE_OPTIONS = PLATFORM_ROLES.map((r) => ({ id: r.id, title: r.title }));
