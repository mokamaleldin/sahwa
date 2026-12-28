import { verifyPassword, expiredCookie, sameOrigin, readSessionToken, tokenHash } from "./auth.js";
import { json, readInput, errorResponse } from "./http.js";
import { UUID } from "./team-data.js";
import { currentActor, createAccountSessionWithToken, sessionUser, forbidden } from "./platform/session.js";
import { normalizePhoneE164, looksLikePhoneIdentifier } from "./programs/phone.js";

// Keeps timing similar when an account does not exist.
const DUMMY_HASH = "scrypt$16384$00000000000000000000000000000000$" + "0".repeat(64);
const IDENTIFIER = /^(?:[a-z0-9][a-z0-9._-]{2,39}|[^\s@]{1,64}@[^\s@]{1,190})$/;

// Unified sign-in: supports email, international phone number (E.164), or username.
// Web clients use HttpOnly cookies; mobile clients may pass clientMode:"token" to receive a Bearer token.
export function createAuthHandler(store, platformStore) {
  const stores = { teamStore: store, platformStore };
  return async (request) => {
    try {
      if (request.method === "GET") {
        const actor = await currentActor(request, stores);
        return json({ authenticated: Boolean(actor), user: actor ? sessionUser(actor) : null });
      }
      if (request.method === "DELETE") {
        if (!sameOrigin(request)) return json({ error: "أعد تحميل الصفحة وحاول مجددًا." }, 403);
        const token = readSessionToken(request);
        if (token && platformStore) {
          await platformStore.endPreview(tokenHash(token));
          await platformStore.deleteAccountSession(tokenHash(token));
        }
        return json({ authenticated: false, user: null }, 200, { "Set-Cookie": expiredCookie(request) });
      }
      if (request.method !== "POST") return json({ error: "طريقة طلب غير متاحة." }, 405);
      const input = await readInput(request, 2048);
      if (input.action === "preview-start" || input.action === "preview-end") {
        const token = readSessionToken(request);
        const hash = token && tokenHash(token);
        const row = hash && (await platformStore.sessionAccount(hash));
        if (!row?.isOwner || row.accountStatus !== "active" || row.mustChangePassword) throw forbidden();
        if (input.action === "preview-start") {
          if (row.previewVolunteerId || typeof input.volunteerId !== "string" || !UUID.test(input.volunteerId)) throw forbidden();
          if (!(await platformStore.startPreview(hash, input.volunteerId))) throw forbidden("هذا الحساب غير متاح للمعاينة.");
        } else if (!(await platformStore.endPreview(hash))) throw forbidden("لا توجد معاينة نشطة.");
        return json({ changed: true });
      }
      const rawIdentifier = input.identifier ?? input.email ?? input.phone;
      if (typeof rawIdentifier !== "string" || rawIdentifier.length > 254 || typeof input.password !== "string" || input.password.length > 256)
        return json({ error: "راجع بيانات الدخول." }, 400);

      let login = rawIdentifier.trim().toLowerCase();
      let isValidIdentifier = IDENTIFIER.test(login);
      if (!isValidIdentifier && looksLikePhoneIdentifier(rawIdentifier)) {
        const normalizedPhone = normalizePhoneE164(rawIdentifier);
        if (normalizedPhone) {
          login = normalizedPhone;
          isValidIdentifier = true;
        }
      }

      const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
      if (!(await store.consumeLoginLimit([tokenHash(`email:${login}`), tokenHash(`ip:${ip}`)])))
        return json({ error: "محاولات دخول كثيرة. حاول بعد 15 دقيقة." }, 429, { "Retry-After": "900" });

      const invalid = () => json({ error: "بيانات الدخول غير صحيحة." }, 401);
      if (!platformStore || !isValidIdentifier) return invalid();

      const account = await platformStore.accountForLogin(login);
      const valid = await verifyPassword(input.password, account?.passwordHash || DUMMY_HASH);
      if (!account || !valid || account.archivedAt) return invalid();
      if (account.accountStatus !== "active") return json({ error: "هذا الحساب موقوف. تواصل مع المسؤول المختص." }, 403);
      if (account.mustChangePassword && account.temporaryExpiresAt && new Date(account.temporaryExpiresAt) < new Date())
        return json({ error: "انتهت صلاحية كلمة المرور المؤقتة. اطلب من المسؤول إعادة ضبط الحساب." }, 401);

      const { cookie, token, expiresIn } = await createAccountSessionWithToken(account.accountId, input.remember !== false, request, platformStore);
      const previous = readSessionToken(request);
      if (previous) {
        await platformStore.endPreview(tokenHash(previous));
        await platformStore.deleteAccountSession(tokenHash(previous));
      }
      const actor = await currentActor(new Request(request.url, { headers: { cookie: cookie.split(";")[0] } }), stores);
      if (actor) {
        await platformStore.audit({
          actor: `${actor.fullName} (${actor.username})`,
          actorVolunteer: actor.volunteerId,
          action: "account.login",
          target: actor.volunteerId,
          details: { accountType: actor.accountType },
          isTest: actor.isTest,
        });
      }
      const responseBody = {
        authenticated: true,
        user: actor ? sessionUser(actor) : null,
        ...(input.clientMode === "token" ? { accessToken: token, expiresIn } : {}),
      };
      return json(responseBody, 200, { "Set-Cookie": cookie });
    } catch (error) {
      return errorResponse(error);
    }
  };
}
