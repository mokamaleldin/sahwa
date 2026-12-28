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
    id: row.id,
    volunteerId: row.id,
    accountId: row.accountId,
    username: row.username,
    email: row.email,
    fullName: row.fullName,
    university: row.university,
    gender: row.gender,
    sector: sectorForGender(row.gender),
    membershipLevel: row.membershipLevel,
    status: row.status,
    isTest: row.isTest,
    isSuperAdmin: Boolean(row.isSuperAdmin),
    mustChangePassword: row.mustChangePassword,
    formInbox: false,
    assignments: assignments.map((a) => ({ id: a.id, roleId: a.roleId, university: a.university, sector: a.sector })),
    grants,
  };
  actor.permissions = buildPermissions(actor);
  if (store.forms && store.routedSubmissions) actor.formInbox = await mayReceiveForms(actor,store);
  return actor;
}

// The platform owner: a personal account with full administration and no
// volunteer record of its own.
function ownerActor(row) {
  const actor = {
    kind: "owner",
    id: row.accountId,
    volunteerId: null,
    accountId: row.accountId,
    username: row.username,
    email: row.email,
    fullName: row.displayName || "المسؤول العام",
    university: "",
    sector: null,
    membershipLevel: null,
    status: null,
    isTest: false,
    isSuperAdmin: true,
    mustChangePassword: row.mustChangePassword,
    formInbox: false,
    assignments: [],
    grants: [],
  };
  actor.permissions = buildPermissions(actor);
  return actor;
}

// Resolves the signed-in person from the session cookie, checking account
// status, session version and archive state on every request.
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
    const target=await platformStore.previewAccount(row.previewVolunteerId);
    if (!target) return null;
    const actor=await actorFromRow(target, platformStore);
    return {...actor,preview:{expiresAt:row.previewExpiresAt}};
  }
  if (!row.id || row.archivedAt) return null;
  return actorFromRow(row, platformStore);
}

export async function requireActor(request, stores, { allowPasswordChange = false } = {}) {
  const actor = await currentActor(request, stores);
  if (!actor) throw new TeamError("سجّل الدخول للوصول إلى مساحة الفريق.", 401, "UNAUTHORIZED");
  if (actor.preview && !["GET","HEAD","OPTIONS"].includes(request.method))
    throw new TeamError("أنت في وضع المعاينة للقراءة فقط. ارجع إلى حساب الإدارة لتنفيذ التعديلات.",403,"PREVIEW_READ_ONLY");
  if (actor.mustChangePassword && !allowPasswordChange)
    throw new TeamError("غيّر كلمة المرور المؤقتة أولًا.", 403, "PASSWORD_CHANGE_REQUIRED");
  return actor;
}

export function forbidden(message = "لا تملك صلاحية لهذا الإجراء.") {
  return new TeamError(message, 403, "FORBIDDEN");
}

export async function createAccountSession(accountId, remember, request, store) {
  const lifetime = remember ? REMEMBER_SECONDS : SESSION_SECONDS;
  const token = randomBytes(32).toString("base64url");
  await store.saveAccountSession(tokenHash(token), accountId, new Date(Date.now() + lifetime * 1000).toISOString());
  return sessionCookie(token, lifetime, remember, request);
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
  const ws = workspaceData(actor);
  return {
    id: actor.id,
    fullName: actor.fullName,
    email: actor.email || "",
    username: actor.username,
    kind: actor.kind,
    isSuperAdmin: actor.kind === "owner" || actor.isSuperAdmin === true,
    accessRole: nav.admin ? "admin" : "volunteer",
    university: actor.university,
    isTest: actor.isTest,
    mustChangePassword: actor.mustChangePassword,
    nav,
    ...(actor.preview ? {preview:actor.preview} : {}),
    workspaceTools: ws.map(({ id, title, href }) => ({ id, title, href })),
  };
}
