import { randomBytes } from "node:crypto";
import { hashPassword, verifyPassword, tokenHash } from "./auth.js";
import { json, readInput, errorResponse } from "./http.js";
import { TeamError } from "./team-data.js";
import { UNIVERSITIES, GENDERS } from "../shared/team-options.js";
import {
  requireActor,
  createAccountSessionWithToken,
  currentActor,
  sessionUser,
  validateNewPassword,
} from "./platform/session.js";
import { normalizePhoneE164 } from "./programs/phone.js";

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const ALLOW_DEV_TOKENS = () =>
  process.env.NODE_ENV !== "production" || process.env.SAHWA_DEMO_AUTH_LINKS === "1";

function clientIp(request) {
  return (
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function cleanText(value, min, max, label) {
  if (typeof value !== "string") throw new TeamError(`أدخل ${label}.`);
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length < min || trimmed.length > max)
    throw new TeamError(`${label} يجب أن يكون بين ${min} و${max} حرفًا.`);
  return trimmed;
}

function cleanEmail(value) {
  if (typeof value !== "string") throw new TeamError("أدخل بريدًا إلكترونيًا صالحًا.");
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email))
    throw new TeamError("صيغة البريد الإلكتروني غير صحيحة.");
  return email;
}

async function availableUniversities(platformStore) {
  const base = [...UNIVERSITIES];
  if (platformStore?.listUniversityRequests) {
    const reqs = await platformStore.listUniversityRequests();
    for (const r of reqs) {
      if (r.status === "approved" && r.universityName && !base.includes(r.universityName)) {
        base.push(r.universityName);
      }
    }
  }
  return base;
}

async function generateUniqueStudentUsername(platformStore) {
  for (let i = 0; i < 8; i++) {
    const candidate = `s.${randomBytes(5).toString("hex")}`;
    if (!(await platformStore.usernameTaken(candidate))) return candidate;
  }
  return `s.${randomBytes(8).toString("hex")}`;
}

async function issueAuthToken(platformStore, { accountId, purpose, targetEmail = null, ttlMs }) {
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  await platformStore.createAuthToken({
    tokenHash: tokenHash(rawToken),
    accountId,
    purpose,
    targetEmail,
    expiresAt,
  });
  return rawToken;
}

// POST /api/auth/register — create a public student account
// GET  /api/auth/register — fetch registration metadata (available universities, genders)
export function createRegisterHandler(teamStore, platformStore) {
  const stores = { teamStore, platformStore };
  return async (request) => {
    try {
      if (request.method === "GET") {
        const universities = await availableUniversities(platformStore);
        return json({ universities, genders: GENDERS });
      }
      if (request.method !== "POST") return json({ error: "طريقة طلب غير متاحة." }, 405);
      const input = await readInput(request, 4096);
      const ip = clientIp(request);

      const fullName = cleanText(input.fullName, 3, 120, "الاسم الكامل");
      const email = cleanEmail(input.email);
      const phoneE164 = normalizePhoneE164(input.phone);
      if (!phoneE164)
        throw new TeamError("أدخل رقم هاتف دولي صحيح يبدأ برمز الدولة (مثل ‎+90...‎).");

      const gender = typeof input.gender === "string" ? input.gender.trim() : "";
      if (!GENDERS.includes(gender))
        throw new TeamError("اختر الجنس من القائمة المتاحة.");

      const password = input.password;
      const confirmPassword = input.confirmPassword;
      if (typeof password !== "string" || password !== confirmPassword)
        throw new TeamError("كلمتا المرور غير متطابقتين.");
      validateNewPassword(password, email.split("@")[0]);

      if (!(await teamStore.consumeLoginLimit([tokenHash(`reg-ip:${ip}`), tokenHash(`reg-email:${email}`)]))) {
        return json({ error: "محاولات تسجيل كثيرة. حاول مجددًا بعد 15 دقيقة." }, 429, { "Retry-After": "900" });
      }

      const universities = await availableUniversities(platformStore);
      let university = typeof input.university === "string" ? input.university.trim() : "";
      let requestedUniversityName = "";
      let requestedCity = "";
      if (university === "__request__" || (!universities.includes(university) && input.requestedUniversity)) {
        requestedUniversityName = cleanText(input.requestedUniversity || university, 2, 120, "اسم الجامعة المطلوب إضافتها");
        requestedCity = typeof input.requestedCity === "string" ? input.requestedCity.trim().slice(0, 80) : "";
        university = requestedUniversityName;
      } else if (!universities.includes(university)) {
        throw new TeamError("اختر جامعتك من القائمة أو قدّم طلبًا لإضافتها.");
      }

      if (await platformStore.emailTaken(email))
        throw new TeamError("هذا البريد الإلكتروني مسجل بالفعل. يمكنك تسجيل الدخول بدلًا من ذلك.", 409, "EMAIL_TAKEN");
      if (await platformStore.phoneTaken(phoneE164))
        throw new TeamError("رقم الهاتف هذا مرتبط بحساب آخر بالفعل.", 409, "PHONE_TAKEN");

      const username = await generateUniqueStudentUsername(platformStore);
      const passwordHash = await hashPassword(password);
      const created = await platformStore.createStudentAccount({
        fullName,
        username,
        email,
        phoneE164,
        university,
        gender,
        passwordHash,
        marketingConsent: Boolean(input.marketingConsent),
        emailVerified: false,
      });
      if (!created?.id) throw new TeamError("تعذر إنشاء الحساب. حاول مجددًا.", 500);

      let universityRequestId = null;
      if (requestedUniversityName) {
        universityRequestId = await platformStore.createUniversityRequest({
          universityName: requestedUniversityName,
          city: requestedCity,
          accountId: created.id,
          requesterEmail: email,
        });
      }

      const verifyToken = await issueAuthToken(platformStore, {
        accountId: created.id,
        purpose: "verify_email",
        targetEmail: email,
        ttlMs: 24 * 60 * 60 * 1000,
      });

      const { cookie, token, expiresIn } = await createAccountSessionWithToken(
        created.id,
        input.remember !== false,
        request,
        platformStore,
      );
      const actor = await currentActor(new Request(request.url, { headers: { cookie: cookie.split(";")[0] } }), stores);

      await platformStore.audit({
        actor: `${fullName} (${username})`,
        actorVolunteer: null,
        action: "student.register",
        target: null,
        details: {
          accountId: created.id,
          university,
          universityRequested: Boolean(requestedUniversityName),
          universityRequestId,
        },
        isTest: false,
      });

      const body = {
        authenticated: true,
        user: actor ? sessionUser(actor) : null,
        emailVerificationRequired: true,
        universityRequestSubmitted: Boolean(requestedUniversityName),
        ...(input.clientMode === "token" ? { accessToken: token, expiresIn } : {}),
        ...(ALLOW_DEV_TOKENS() ? { devVerificationToken: verifyToken } : {}),
      };
      return json(body, 201, { "Set-Cookie": cookie });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

// POST /api/auth/verify — confirm email verification or email change, or resend verification
export function createVerifyEmailHandler(teamStore, platformStore) {
  const stores = { teamStore, platformStore };
  return async (request) => {
    try {
      if (request.method !== "POST") return json({ error: "طريقة طلب غير متاحة." }, 405);
      const input = await readInput(request, 2048);

      if (input.action === "resend") {
        const actor = await requireActor(request, stores, { allowStudent: true });
        if (!actor.email) throw new TeamError("لا يوجد بريد إلكتروني مسجل في الحساب.");
        if (actor.emailVerified) return json({ ok: true, alreadyVerified: true, message: "البريد الإلكتروني موثّق بالفعل." });
        const ip = clientIp(request);
        if (!(await teamStore.consumeLoginLimit([tokenHash(`verify-resend:${actor.accountId}`), tokenHash(`verify-ip:${ip}`)]))) {
          return json({ error: "حاول مجددًا بعد قليل." }, 429, { "Retry-After": "900" });
        }
        const verifyToken = await issueAuthToken(platformStore, {
          accountId: actor.accountId,
          purpose: "verify_email",
          targetEmail: actor.email,
          ttlMs: 24 * 60 * 60 * 1000,
        });
        return json({
          ok: true,
          message: "تم إنشاء رابط تأكيد جديد لبريدك الإلكتروني.",
          ...(ALLOW_DEV_TOKENS() ? { devVerificationToken: verifyToken } : {}),
        });
      }

      const rawToken = typeof input.token === "string" ? input.token.trim() : "";
      const purpose = input.purpose === "change_email" ? "change_email" : "verify_email";
      if (!rawToken || rawToken.length > 200) throw new TeamError("رمز التحقق غير صالح أو منتهي الصلاحية.");

      const consumed = await platformStore.consumeAuthToken(tokenHash(rawToken), purpose);
      if (!consumed) throw new TeamError("رابط التحقق غير صالح أو منتهي الصلاحية.", 400, "INVALID_TOKEN");

      if (purpose === "change_email") {
        const nextEmail = cleanEmail(consumed.targetEmail);
        if (await platformStore.emailTaken(nextEmail, consumed.accountId))
          throw new TeamError("هذا البريد الإلكتروني مستخدم في حساب آخر بالفعل.", 409, "EMAIL_TAKEN");
        await platformStore.applyEmailChange(consumed.accountId, nextEmail);
        await platformStore.audit({
          actor: nextEmail,
          actorVolunteer: null,
          action: "account.email-changed",
          target: null,
          details: { accountId: consumed.accountId },
          isTest: false,
        });
        return json({ ok: true, purpose, email: nextEmail, message: "تم تحديث البريد الإلكتروني وتأكيده بنجاح." });
      }

      await platformStore.markEmailVerified(consumed.accountId);
      await platformStore.audit({
        actor: consumed.targetEmail || "student",
        actorVolunteer: null,
        action: "account.email-verified",
        target: null,
        details: { accountId: consumed.accountId },
        isTest: false,
      });
      return json({ ok: true, purpose, message: "تم تأكيد البريد الإلكتروني بنجاح." });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

// POST /api/auth/password-reset — anti-enumeration password reset via verified email
export function createPasswordResetHandler(teamStore, platformStore) {
  return async (request) => {
    try {
      if (request.method !== "POST") return json({ error: "طريقة طلب غير متاحة." }, 405);
      const input = await readInput(request, 2048);
      const ip = clientIp(request);

      if (input.action === "confirm") {
        const rawToken = typeof input.token === "string" ? input.token.trim() : "";
        const newPassword = input.newPassword;
        const confirmPassword = input.confirmPassword;
        if (!rawToken || rawToken.length > 200)
          throw new TeamError("رابط استعادة كلمة المرور غير صالح أو منتهي الصلاحية.");
        if (typeof newPassword !== "string" || newPassword !== confirmPassword)
          throw new TeamError("كلمتا المرور غير متطابقتين.");
        validateNewPassword(newPassword);

        if (!(await teamStore.consumeLoginLimit([tokenHash(`reset-confirm-tok:${rawToken.slice(0, 16)}`), tokenHash(`reset-confirm:${ip}`)]))) {
          return json({ error: "محاولات كثيرة. حاول مجددًا بعد 15 دقيقة." }, 429, { "Retry-After": "900" });
        }

        const consumed = await platformStore.consumeAuthToken(tokenHash(rawToken), "reset_password");
        if (!consumed)
          throw new TeamError("رابط استعادة كلمة المرور غير صالح أو منتهي الصلاحية.", 400, "INVALID_TOKEN");

        const nextHash = await hashPassword(newPassword);
        await platformStore.changePassword(consumed.accountId, nextHash);
        await platformStore.audit({
          actor: consumed.targetEmail || "account",
          actorVolunteer: null,
          action: "account.password-reset-completed",
          target: null,
          details: { accountId: consumed.accountId },
          isTest: false,
        });
        return json({ ok: true, message: "تم تعيين كلمة المرور الجديدة بنجاح. يمكنك تسجيل الدخول الآن." });
      }

      // Default action: "request"
      const email = cleanEmail(input.email);
      if (!(await teamStore.consumeLoginLimit([tokenHash(`reset-ip:${ip}`), tokenHash(`reset-email:${email}`)]))) {
        return json({ error: "محاولات كثيرة. حاول مجددًا بعد 15 دقيقة." }, 429, { "Retry-After": "900" });
      }

      const account = await platformStore.accountByEmail(email);
      let devResetToken = null;
      if (account && account.accountStatus === "active" && account.emailVerifiedAt) {
        devResetToken = await issueAuthToken(platformStore, {
          accountId: account.accountId,
          purpose: "reset_password",
          targetEmail: email,
          ttlMs: 60 * 60 * 1000, // 1 hour
        });
        await platformStore.audit({
          actor: email,
          actorVolunteer: null,
          action: "account.password-reset-requested",
          target: null,
          details: { accountId: account.accountId },
          isTest: false,
        });
      }

      // Identical generic message regardless of whether the account exists or is verified (prevents account enumeration).
      return json({
        ok: true,
        message: "إذا كان هذا البريد الإلكتروني مسجلًا وموثّقًا لدينا فسيتم إرسال رابط استعادة كلمة المرور إليه.",
        ...(ALLOW_DEV_TOKENS() && devResetToken ? { devResetToken } : {}),
      });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

// GET/PUT/POST /api/student/account — unified self-service account management for students & volunteers
export function createStudentAccountHandler(teamStore, platformStore, programStore = null) {
  const stores = { teamStore, platformStore };
  return async (request) => {
    try {
      const actor = await requireActor(request, stores, { allowStudent: true });
      const accountId = actor.accountId;

      if (request.method === "GET") {
        const [universities, participations] = await Promise.all([
          availableUniversities(platformStore),
          programStore?.listAccountParticipations ? programStore.listAccountParticipations(accountId) : [],
        ]);
        return json({
          account: {
            userId: actor.userId,
            fullName: actor.fullName,
            email: actor.email || "",
            emailVerified: Boolean(actor.emailVerified),
            pendingEmail: actor.pendingEmail || null,
            phone: actor.phone || "",
            university: actor.university || "",
            gender: actor.gender || "",
            marketingConsent: Boolean(actor.marketingConsent),
            accountType: actor.accountType,
            volunteerId: actor.volunteerId || null,
            deletionRequestedAt: actor.deletionRequestedAt || null,
          },
          universities,
          genders: GENDERS,
          participations,
        });
      }

      if (request.method === "PUT") {
        const input = await readInput(request, 4096);
        const fullName = cleanText(input.fullName ?? actor.fullName, 3, 120, "الاسم الكامل");
        let phoneE164 = actor.phone || null;
        if (input.phone !== undefined) {
          const rawPhone = String(input.phone || "").trim();
          if (rawPhone) {
            const normalized = normalizePhoneE164(rawPhone);
            if (!normalized) throw new TeamError("أدخل رقم هاتف دولي صحيح يبدأ برمز الدولة.");
            if (await platformStore.phoneTaken(normalized, accountId))
              throw new TeamError("رقم الهاتف مستخدم في حساب آخر بالفعل.", 409, "PHONE_TAKEN");
            phoneE164 = normalized;
          } else {
            phoneE164 = null;
          }
        }
        const gender = input.gender !== undefined ? String(input.gender || "").trim() : actor.gender || "";
        if (gender && !GENDERS.includes(gender)) throw new TeamError("قيمة الجنس غير صالحة.");
        const university = input.university !== undefined ? String(input.university || "").trim().slice(0, 120) : actor.university || "";
        const marketingConsent = input.marketingConsent !== undefined ? Boolean(input.marketingConsent) : Boolean(actor.marketingConsent);

        await platformStore.updateStudentAccount(accountId, {
          fullName,
          phoneE164,
          university: actor.kind === "student" ? university : actor.university || university,
          gender: actor.kind === "student" ? (gender || null) : (actor.gender || null),
          marketingConsent,
        });
        await platformStore.audit({
          actor: `${actor.fullName} (${actor.username})`,
          actorVolunteer: actor.volunteerId,
          action: "account.profile-updated",
          target: actor.volunteerId,
          details: { accountId },
          isTest: actor.isTest,
        });
        return json({
          ok: true,
          account: {
            fullName,
            phone: phoneE164 || "",
            university: actor.kind === "student" ? university : actor.university || "",
            gender: actor.kind === "student" ? gender : actor.gender || "",
            marketingConsent,
          },
        });
      }

      if (request.method === "POST") {
        const input = await readInput(request, 4096);
        const storedHash = await platformStore.accountPasswordHash(accountId);
        const requireCurrentPassword = async () => {
          if (typeof input.currentPassword !== "string" || !input.currentPassword)
            throw new TeamError("أدخل كلمة المرور الحالية لتأكيد هذا الإجراء.", 400);
          if (!storedHash || !(await verifyPassword(input.currentPassword, storedHash)))
            throw new TeamError("كلمة المرور الحالية غير صحيحة.", 401);
        };

        if (input.action === "change-password") {
          await requireCurrentPassword();
          if (typeof input.newPassword !== "string" || input.newPassword !== input.confirmPassword)
            throw new TeamError("كلمتا المرور غير متطابقتين.");
          validateNewPassword(input.newPassword, actor.username);
          const nextHash = await hashPassword(input.newPassword);
          await platformStore.changePassword(accountId, nextHash);
          const { cookie, token, expiresIn } = await createAccountSessionWithToken(
            accountId,
            true,
            request,
            platformStore,
          );
          await platformStore.audit({
            actor: `${actor.fullName} (${actor.username})`,
            actorVolunteer: actor.volunteerId,
            action: "account.password-changed",
            target: actor.volunteerId,
            details: { accountId },
            isTest: actor.isTest,
          });
          return json(
            {
              ok: true,
              message: "تم تغيير كلمة المرور بنجاح.",
              ...(input.clientMode === "token" ? { accessToken: token, expiresIn } : {}),
            },
            200,
            { "Set-Cookie": cookie },
          );
        }

        if (input.action === "request-email-change") {
          await requireCurrentPassword();
          const newEmail = cleanEmail(input.newEmail);
          if (newEmail === actor.email) throw new TeamError("هذا هو بريدك الإلكتروني الحالي بالفعل.");
          if (await platformStore.emailTaken(newEmail, accountId))
            throw new TeamError("هذا البريد الإلكتروني مرتبط بحساب آخر بالفعل.", 409, "EMAIL_TAKEN");
          await platformStore.setPendingEmail(accountId, newEmail);
          const verifyToken = await issueAuthToken(platformStore, {
            accountId,
            purpose: "change_email",
            targetEmail: newEmail,
            ttlMs: 24 * 60 * 60 * 1000,
          });
          await platformStore.audit({
            actor: `${actor.fullName} (${actor.username})`,
            actorVolunteer: actor.volunteerId,
            action: "account.email-change-requested",
            target: actor.volunteerId,
            details: { accountId },
            isTest: actor.isTest,
          });
          return json({
            ok: true,
            pendingEmail: newEmail,
            message: "تم إرسال رابط تأكيد إلى البريد الإلكتروني الجديد.",
            ...(ALLOW_DEV_TOKENS() ? { devVerificationToken: verifyToken } : {}),
          });
        }

        if (input.action === "request-deletion") {
          await requireCurrentPassword();
          await platformStore.requestAccountDeletion(accountId);
          await platformStore.audit({
            actor: `${actor.fullName} (${actor.username})`,
            actorVolunteer: actor.volunteerId,
            action: "account.deletion-requested",
            target: actor.volunteerId,
            details: { accountId, reason: String(input.reason || "").slice(0, 300) },
            isTest: actor.isTest,
          });
          return json({
            ok: true,
            message: "تم استلام طلب حذف الحساب وسيتم مراجعته ومعالجته وفق سياسة الخصوصية.",
          });
        }

        throw new TeamError("إجراء غير معروف.");
      }

      return json({ error: "طريقة طلب غير متاحة." }, 405);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
