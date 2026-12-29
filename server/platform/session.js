import { randomBytes, randomInt } from "node:crypto";
import { hashPassword, readSessionToken, sessionCookie, tokenHash } from "../auth.js";
import { TeamError } from "../team-data.js";
import { sectorForGender } from "../../shared/platform-roles.js";
import { buildPermissions, canAny, ADMIN_PERMISSIONS, isGlobalAdmin } from "./access.js";
import { mayReceiveForms } from "./form-policy.js";
import { workspaceData } from "./service.js";

const REMEMBER_SECONDS = 30 * 24 * 60 * 60;
const SESSION_SECONDS = 24 * 60 * 60;
export const TEMPORARY_DAYS = 7;
export const USERNAME = /^[a-z0-9][a-z0-9._-]{2,39}$/;

export async function actorFromRow(row, store) {
  const [assignments, grants] = await Promise.all([store.assignmentsOf(row.id), store.grantsOf(row.id)]);
  const actor = {
    kind: "account",
    accountType: "volunteer",
    id: row.id,
    userId: row.accountId,
    volunteerId: row.id,
    accountId: row.accountId,
    username: row.username,
    email: row.email,
    phone: row.phoneE164 || row.phone || "",
    emailVerified: Boolean(row.emailVerifiedAt),
    pendingEmail: row.pendingEmail || null,
    deletionRequestedAt: row.deletionRequestedAt || null,
    marketingConsent: Boolean(row.marketingConsent),
    fullName: row.fullName,
    university: row.university,
    gender: row.gender,
    sector: sectorForGender(row.gender),
    membershipLevel: row.membershipLevel,
    status: row.status,
    isTest: row.isTest,
    isDemo: Boolean(row.isDemo),
    isSuperAdmin: Boolean(row.isSuperAdmin),
    mustChangePassword: row.mustChangePassword,
    formInbox: false,
    assignments: assignments.map((a) => ({ id: a.id, roleId: a.roleId, university: a.university, sector: a.sector })),
    grants,
  };
  const roleOverrides = store?.setting ? await store.setting("role.sectionOverrides", {}) : {};
  actor.permissions = buildPermissions(actor, roleOverrides);
  if (store.forms && store.routedSubmissions) actor.formInbox = await mayReceiveForms(actor, store);
  return actor;
}

// Public student account: unified identity in sahwa_accounts with zero internal
// volunteer/admin permissions until explicitly linked by an administrator.
function studentActor(row) {
  const actor = {
    kind: "student",
    accountType: "student",
    id: row.accountId,
    userId: row.accountId,
    volunteerId: null,
    accountId: row.accountId,
    username: row.username,
    email: row.email || "",
    phone: row.phoneE164 || "",
    emailVerified: Boolean(row.emailVerifiedAt),
    pendingEmail: row.pendingEmail || null,
    deletionRequestedAt: row.deletionRequestedAt || null,
    marketingConsent: Boolean(row.marketingConsent),
    fullName: row.displayName || row.username,
    university: row.studentUniversity || "",
    gender: row.studentGender || "",
    sector: sectorForGender(row.studentGender),
    membershipLevel: null,
    status: row.accountStatus,
    isTest: false,
    isDemo: Boolean(row.isDemo),
    isSuperAdmin: false,
    mustChangePassword: false,
    formInbox: false,
    assignments: [],
    grants: [],
  };
  actor.permissions = buildPermissions(actor);
  return actor;
}

// The platform owner: a personal account with full administration and no
// volunteer record of its own.
function ownerActor(row) {
  const actor = {
    kind: "owner",
    accountType: "owner",
    id: row.accountId,
    userId: row.accountId,
    volunteerId: null,
    accountId: row.accountId,
    username: row.username,
    email: row.email,
    phone: row.phoneE164 || "",
    emailVerified: true,
    pendingEmail: row.pendingEmail || null,
    deletionRequestedAt: null,
    marketingConsent: false,
    fullName: row.displayName || "المسؤول العام",
    university: row.studentUniversity || "",
    gender: row.studentGender || "",
    sector: null,
    membershipLevel: null,
    status: null,
    isTest: false,
    isDemo: false,
    isSuperAdmin: true,
    mustChangePassword: row.mustChangePassword,
    formInbox: false,
    assignments: [],
    grants: [],
  };
  actor.permissions = buildPermissions(actor);
  return actor;
}

// Resolves the signed-in person from the session cookie or Bearer token, checking
// account status, session version and archive state on every request.
export async function currentActor(request, { platformStore }) {
  const token = readSessionToken(request);
  if (!token || !platformStore) return null;
  const row = await platformStore.sessionAccount(tokenHash(token));
  if (!row || row.accountStatus !== "active") return null;
  if (row.isOwner) {
    if (!row.previewVolunteerId) return ownerActor(row);
    // Never silently fall back to owner privileges when a preview expires or
    // its target becomes unavailable. The owner must explicitly exit or log in.
    if (!row.previewValid || row.mustChangePassword) return null;
    const target = await platformStore.previewAccount(row.previewVolunteerId);
    if (!target) return null;
    const actor = await actorFromRow(target, platformStore);
    return { ...actor, preview: { expiresAt: row.previewExpiresAt } };
  }
  if (row.accountType === "student" || !row.id) {
    if (row.accountType === "student") return studentActor(row);
    return null;
  }
  if (row.archivedAt) return null;
  return actorFromRow(row, platformStore);
}

export async function requireActor(request, stores, { allowPasswordChange = false, allowStudent = false } = {}) {
  const actor = await currentActor(request, stores);
  if (!actor) throw new TeamError("سجّل الدخول للوصول إلى هذه الصفحة.", 401, "UNAUTHORIZED");
  if (!allowStudent && actor.kind === "student")
    throw new TeamError("هذه المساحة مخصصة لأعضاء فريق صحوة فقط.", 403, "FORBIDDEN");
  if (actor.preview && !["GET", "HEAD", "OPTIONS"].includes(request.method))
    throw new TeamError("أنت في وضع المعاينة للقراءة فقط. ارجع إلى حساب الإدارة لتنفيذ التعديلات.", 403, "PREVIEW_READ_ONLY");
  if (actor.mustChangePassword && !allowPasswordChange)
    throw new TeamError("غيّر كلمة المرور المؤقتة أولًا.", 403, "PASSWORD_CHANGE_REQUIRED");
  return actor;
}

export function forbidden(message = "لا تملك صلاحية لهذا الإجراء.") {
  return new TeamError(message, 403, "FORBIDDEN");
}

export async function createAccountSessionWithToken(accountId, remember, request, store) {
  const lifetime = remember ? REMEMBER_SECONDS : SESSION_SECONDS;
  const token = randomBytes(32).toString("base64url");
  await store.saveAccountSession(tokenHash(token), accountId, new Date(Date.now() + lifetime * 1000).toISOString());
  return { cookie: sessionCookie(token, lifetime, remember, request), token, expiresIn: lifetime };
}

export async function createAccountSession(accountId, remember, request, store) {
  const { cookie } = await createAccountSessionWithToken(accountId, remember, request, store);
  return cookie;
}

// Readable one-time activation secret, unique per call. Never stored in
// plain text; only its scrypt hash is saved.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function temporaryPassword() {
  const pick = (n) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${pick(4)}-${pick(4)}-${pick(4)}`;
}
export async function temporaryCredential() {
  const password = temporaryPassword();
  return { password, hash: await hashPassword(password), expiresAt: new Date(Date.now() + TEMPORARY_DAYS * 86400000).toISOString() };
}

export function validateNewPassword(password, username = "") {
  if (typeof password !== "string" || password.length < 8 || password.length > 128)
    throw new TeamError("كلمة المرور يجب أن تكون من 8 إلى 128 حرفًا.");
  if (username && password.toLowerCase().includes(username.toLowerCase()))
    throw new TeamError("لا تستخدم اسم المستخدم داخل كلمة المرور.");
  if (/^(.)\1+$/.test(password) || ["password", "password123", "12345678", "1234567890"].includes(password.toLowerCase()))
    throw new TeamError("اختر كلمة مرور أقوى.");
}

export function navFor(actor) {
  if (actor.kind === "student") {
    return {
      dashboard: false,
      community: false,
      workspace: false,
      directory: false,
      guide: false,
      forms: false,
      inbox: false,
      manageForms: false,
      profile: false,
      achievements: false,
      admin: false,
      globalAdmin: false,
    };
  }
  const has = (permission) => canAny(actor, permission);
  const admin = ADMIN_PERMISSIONS.some(has);
  return {
    dashboard: true,
    community: has("community.view"),
    workspace: true,
    directory: has("directory.view"),
    guide: has("guide.view"),
    forms: has("forms.submit"),
    inbox: actor.formInbox ?? (has("inbox.open") && has("forms.review")),
    manageForms: has("forms.manage"),
    profile: actor.kind === "account" && has("profile.edit"),
    achievements: actor.kind === "account" || actor.kind === "owner",
    admin,
    globalAdmin: isGlobalAdmin(actor),
  };
}

export function sessionUser(actor) {
  const nav = navFor(actor);
  const ws = actor.kind === "student" ? [] : workspaceData(actor);
  return {
    id: actor.id,
    userId: actor.userId || actor.accountId || actor.id,
    fullName: actor.fullName,
    email: actor.email || "",
    phone: actor.phone || "",
    emailVerified: Boolean(actor.emailVerified),
    username: actor.username,
    kind: actor.kind,
    accountType: actor.accountType || (actor.kind === "owner" ? "owner" : actor.kind === "student" ? "student" : "volunteer"),
    isSuperAdmin: actor.kind === "owner" || actor.isSuperAdmin === true,
    accessRole: actor.kind === "student" ? "student" : nav.admin ? "admin" : "volunteer",
    university: actor.university || "",
    gender: actor.gender || "",
    isTest: Boolean(actor.isTest),
    mustChangePassword: Boolean(actor.mustChangePassword),
    nav,
    ...(actor.preview ? { preview: actor.preview } : {}),
    workspaceTools: ws.map(({ id, title, href }) => ({ id, title, href })),
  };
}
