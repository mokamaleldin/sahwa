import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testDatabase } from "./helpers/database.js";
import { createPlatformStore } from "../server/platform/store.js";
import { createProgramStore } from "../server/programs/store.js";
import { createAuthHandler } from "../server/auth-api.js";
import {
  createRegisterHandler,
  createVerifyEmailHandler,
  createPasswordResetHandler,
  createStudentAccountHandler,
} from "../server/public-auth-api.js";
import { createProgramsListHandler, createProgramDetailHandler } from "../server/programs-api.js";
import { createProgramsAdminHandler } from "../server/programs-admin-api.js";
import { hashPassword } from "../server/auth.js";

process.env.SAHWA_SESSION_SECRET = "test-secret-for-ramadan-mvp-at-least-32-chars!!";

function req(url, { method = "GET", body, cookie, bearer } = {}) {
  const headers = { origin: "http://localhost" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie.split(";")[0];
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  return new Request(`http://localhost${url}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function setup() {
  const { db, sql, store: teamStore } = await testDatabase();
  const platformStore = createPlatformStore(() => sql);
  const programStore = createProgramStore(() => sql);

  // Create an active owner admin account for testing admin flows
  const adminPwHash = await hashPassword("OwnerPass2026!");
  const ownerId = randomUUID();
  await sql.query(
    `INSERT INTO sahwa_accounts(id, volunteer_id, username, email, display_name, password_hash, must_change_password, status, is_owner, is_super_admin, account_type, email_verified_at, created_by)
     VALUES ($1, NULL, 'owner', 'owner@sahwa.test', 'مدير المنصة', $2, false, 'active', true, true, 'owner', now(), 'test')`,
    [ownerId, adminPwHash],
  );

  // Create an existing volunteer with an active account to verify backward compatibility & linking
  const volId = randomUUID();
  await sql.query(
    `INSERT INTO sahwa_volunteers(id, full_name, university, major, study_year, gender, status, is_test)
     VALUES ($1, 'خالد المتطوع', 'بيلجي', 'هندسة الحاسوب', 'السنة الثالثة', 'شاب', 'نشط', false)`,
    [volId],
  );
  const volAccountId = randomUUID();
  const volPwHash = await hashPassword("VolunteerPass2026!");
  await sql.query(
    `INSERT INTO sahwa_accounts(id, volunteer_id, username, email, display_name, password_hash, must_change_password, status, is_owner, is_super_admin, account_type, email_verified_at, created_by)
     VALUES ($1, $2, 'khaled.vol', 'khaled@sahwa.test', 'خالد المتطوع', $3, false, 'active', false, false, 'volunteer', now(), 'test')`,
    [volAccountId, volId, volPwHash],
  );

  // Also create an unlinked volunteer for admin account-linking test
  const unlinkedVolId = randomUUID();
  await sql.query(
    `INSERT INTO sahwa_volunteers(id, full_name, university, major, study_year, gender, status, is_test)
     VALUES ($1, 'مريم المتطوعة', 'استنيا', 'الطب البشري', 'السنة الثانية', 'بنت', 'نشط', false)`,
    [unlinkedVolId],
  );

  const authHandler = createAuthHandler(teamStore, platformStore);
  const registerHandler = createRegisterHandler(teamStore, platformStore);
  const verifyHandler = createVerifyEmailHandler(teamStore, platformStore);
  const resetHandler = createPasswordResetHandler(teamStore, platformStore);
  const studentAccountHandler = createStudentAccountHandler(teamStore, platformStore, programStore);
  const programsListHandler = createProgramsListHandler(programStore);
  const programDetailHandler = createProgramDetailHandler(teamStore, platformStore, programStore);
  const programsAdminHandler = createProgramsAdminHandler(teamStore, platformStore, programStore);

  // Sign in owner
  const ownerLogin = await authHandler(
    req("/api/auth", { method: "POST", body: { identifier: "owner@sahwa.test", password: "OwnerPass2026!" } }),
  );
  assert.equal(ownerLogin.status, 200);
  const ownerCookie = ownerLogin.headers.get("set-cookie");

  return {
    db,
    teamStore,
    platformStore,
    programStore,
    ownerCookie,
    volId,
    unlinkedVolId,
    authHandler,
    registerHandler,
    verifyHandler,
    resetHandler,
    studentAccountHandler,
    programsListHandler,
    programDetailHandler,
    programsAdminHandler,
  };
}

test("Ramadan MVP end-to-end: public view, unified email/phone auth, atomic tasks, puzzles, quizzes, series, rankings, admin visibility & audited reversals", async () => {
  const ctx = await setup();
  try {
    // 1. Public visitor views program & rankings without logging in (real DB = 0 initially)
    const listRes = await ctx.programsListHandler(req("/api/programs?nav=1"));
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.ok(listData.programs.some((p) => p.slug === "ramadan"));

    const pubRes = await ctx.programDetailHandler(req("/api/programs/ramadan"), "ramadan");
    assert.equal(pubRes.status, 200);
    const pubData = await pubRes.json();
    assert.equal(pubData.authenticated, false);
    assert.equal(pubData.stats.totalParticipants, 0);
    assert.ok(pubData.rankings);

    // 12. Admin creates & publishes program content (tasks, puzzle, challenge, quiz, series+episodes, tournament)
    const adminOverviewRes = await ctx.programsAdminHandler(
      req("/api/admin/programs?slug=ramadan", { cookie: ctx.ownerCookie }),
    );
    assert.equal(adminOverviewRes.status, 200);
    const adminData = await adminOverviewRes.json();
    const faithCatId = adminData.categories.find((c) => c.slug === "faith").id;

    const task1Res = await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: { action: "save-task", slug: "ramadan", categoryId: faithCatId, title: "قراءة ورد اليوم", points: 3, puzzleWeight: 2, isDaily: true, status: "published" },
      }),
    );
    assert.equal(task1Res.status, 200);
    const task1Id = (await task1Res.json()).task.id;

    const task2Res = await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: { action: "save-task", slug: "ramadan", categoryId: faithCatId, title: "أذكار الصباح", points: 2, puzzleWeight: 2, isDaily: true, status: "published" },
      }),
    );
    const task2Id = (await task2Res.json()).task.id;

    // Add 2 puzzles (4 pieces each so completing 2 tasks with weight 2 completes puzzle 1 and advances to puzzle 2!)
    await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: { action: "save-puzzle", slug: "ramadan", title: "بازل تجريبي 1", pieceCount: 4, sortOrder: 1 },
      }),
    );
    await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: { action: "save-puzzle", slug: "ramadan", title: "بازل تجريبي 2", pieceCount: 6, sortOrder: 2 },
      }),
    );

    // Add extended challenge (2 tasks -> +10 bonus)
    await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: { action: "save-challenge", slug: "ramadan", challengeType: "extended", title: "إنجاز مهمتين", metricType: "tasks_count", targetCount: 2, bonusPoints: 10 },
      }),
    );

    // Add daily quiz
    const quizRes = await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: {
          action: "save-quiz",
          slug: "ramadan",
          question: "ما هي عاصمة تركيا؟",
          options: ["إسطنبول", "أنقرة", "إزمير"],
          correctIndex: 1,
          explanation: "أنقرة هي العاصمة الرسمية لتركيا.",
          points: 4,
        },
      }),
    );
    const quizId = (await quizRes.json()).quiz.id;

    // Verify public GET NEVER leaks correctIndex before submission!
    const pubWithQuiz = await (await ctx.programDetailHandler(req("/api/programs/ramadan"), "ramadan")).json();
    assert.equal(pubWithQuiz.quizzes.length, 1);
    assert.equal(pubWithQuiz.quizzes[0].correctIndex, undefined);

    // Add educational series with 2 episodes
    const seriesId = (
      await (
        await ctx.programsAdminHandler(
          req("/api/admin/programs", {
            method: "POST",
            cookie: ctx.ownerCookie,
            body: { action: "save-series", slug: "ramadan", title: "سلسلة الهمة", completionBonusPoints: 8 },
          }),
        )
      ).json()
    ).series.id;
    const ep1Id = (
      await (
        await ctx.programsAdminHandler(
          req("/api/admin/programs", {
            method: "POST",
            cookie: ctx.ownerCookie,
            body: { action: "save-episode", slug: "ramadan", seriesId, title: "الحلقة 1", episodeOrder: 1, points: 2 },
          }),
        )
      ).json()
    ).episode.id;
    const ep2Id = (
      await (
        await ctx.programsAdminHandler(
          req("/api/admin/programs", {
            method: "POST",
            cookie: ctx.ownerCookie,
            body: { action: "save-episode", slug: "ramadan", seriesId, title: "الحلقة 2", episodeOrder: 2, points: 2 },
          }),
        )
      ).json()
    ).episode.id;

    // 2. Student creates a public account
    const regRes = await ctx.registerHandler(
      req("/api/auth/register", {
        method: "POST",
        body: {
          fullName: "علي الطالب",
          email: "ali.student@example.com",
          phone: "+90 (532) 111-2233",
          university: "استنيا",
          gender: "شاب",
          password: "StudentPassword99!",
          confirmPassword: "StudentPassword99!",
          clientMode: "token",
        },
      }),
    );
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.authenticated, true);
    assert.equal(regData.user.accessRole, "student");
    assert.ok(regData.user.userId);
    assert.ok(regData.accessToken, "Mobile Bearer token should be returned when clientMode='token'");
    assert.ok(regData.devVerificationToken);
    const studentCookie = regRes.headers.get("set-cookie");
    const studentBearer = regData.accessToken;

    // Verify email token
    const verifyRes = await ctx.verifyHandler(
      req("/api/auth/verify", { method: "POST", body: { token: regData.devVerificationToken } }),
    );
    assert.equal(verifyRes.status, 200);

    // 3. Student signs in using EMAIL and using PHONE NUMBER (same userId!)
    const loginEmail = await ctx.authHandler(
      req("/api/auth", { method: "POST", body: { identifier: "ali.student@example.com", password: "StudentPassword99!" } }),
    );
    assert.equal(loginEmail.status, 200);
    const emailUser = (await loginEmail.json()).user;

    const loginPhone = await ctx.authHandler(
      req("/api/auth", { method: "POST", body: { identifier: "+905321112233", password: "StudentPassword99!" } }),
    );
    assert.equal(loginPhone.status, 200);
    const phoneUser = (await loginPhone.json()).user;
    assert.equal(emailUser.userId, phoneUser.userId);

    // 16. Public student CANNOT access restricted admin endpoints (403)
    const forbiddenAdmin = await ctx.programsAdminHandler(
      req("/api/admin/programs?slug=ramadan", { cookie: studentCookie }),
    );
    assert.equal(forbiddenAdmin.status, 403);

    // 4. Student joins Ramadan program via mobile Bearer token!
    const joinRes = await ctx.programDetailHandler(
      req("/api/programs/ramadan", { method: "POST", bearer: studentBearer, body: { action: "join", university: "استنيا" } }),
      "ramadan",
    );
    assert.equal(joinRes.status, 201);

    // 5, 6, 7, 9. Student completes daily task — test CONCURRENT duplicate submissions!
    const [c1, c2, c3] = await Promise.all([
      ctx.programDetailHandler(req("/api/programs/ramadan", { method: "POST", bearer: studentBearer, body: { action: "complete-task", taskId: task1Id } }), "ramadan"),
      ctx.programDetailHandler(req("/api/programs/ramadan", { method: "POST", bearer: studentBearer, body: { action: "complete-task", taskId: task1Id } }), "ramadan"),
      ctx.programDetailHandler(req("/api/programs/ramadan", { method: "POST", bearer: studentBearer, body: { action: "complete-task", taskId: task1Id } }), "ramadan"),
    ]);
    const results = await Promise.all([c1.json(), c2.json(), c3.json()]);
    const awardedSum = results.reduce((s, r) => s + (r.pointsAwarded || 0), 0);
    assert.equal(awardedSum, 3, "Concurrent duplicate task requests must award points exactly once");

    // 8. Complete task 2 -> completes Puzzle #1 (2+2=4 pieces) AND triggers "2 tasks" challenge (+10 bonus)!
    const t2Res = await ctx.programDetailHandler(
      req("/api/programs/ramadan", { method: "POST", bearer: studentBearer, body: { action: "complete-task", taskId: task2Id } }),
      "ramadan",
    );
    const t2Data = await t2Res.json();
    assert.equal(t2Data.pointsAwarded, 2);
    assert.equal(t2Data.puzzlesCompleted.length, 1);
    assert.equal(t2Data.challengesCompleted.length, 1);
    assert.equal(t2Data.totalPoints, 3 + 2 + 10); // 15

    // Daily quiz: answer correctly -> reveals explanation & awards +4 points
    const quizSubmit = await ctx.programDetailHandler(
      req("/api/programs/ramadan", { method: "POST", bearer: studentBearer, body: { action: "submit-quiz", quizId, selectedIndex: 1 } }),
      "ramadan",
    );
    assert.equal(quizSubmit.status, 200);
    const quizOut = await quizSubmit.json();
    assert.equal(quizOut.isCorrect, true);
    assert.equal(quizOut.correctIndex, 1);
    assert.match(quizOut.explanation, /أنقرة/);
    assert.equal(quizOut.pointsAwarded, 4);

    // Educational series: complete both episodes -> awards 2 + 2 + 8 series bonus = +12!
    await ctx.programDetailHandler(req("/api/programs/ramadan", { method: "POST", bearer: studentBearer, body: { action: "complete-episode", episodeId: ep1Id } }), "ramadan");
    const ep2Out = await (
      await ctx.programDetailHandler(req("/api/programs/ramadan", { method: "POST", bearer: studentBearer, body: { action: "complete-episode", episodeId: ep2Id } }), "ramadan")
    ).json();
    assert.equal(ep2Out.seriesBonusAwarded, 8);
    assert.equal(ep2Out.totalPoints, 15 + 4 + 2 + 2 + 8); // 31

    // 10 & 11. Student views personal achievements & university rankings (Today/Week/Season)
    const dashData = await (
      await ctx.programDetailHandler(req("/api/programs/ramadan", { bearer: studentBearer }), "ramadan")
    ).json();
    assert.equal(dashData.participation.participant.totalPoints, 31);
    assert.equal(dashData.participation.participant.completedPuzzlesCount, 1);
    assert.equal(dashData.participation.participant.currentStreak, 1);
    assert.equal(dashData.rankings.today[0].university, "استنيا");
    assert.equal(dashData.rankings.today[0].totalPoints, 31);
    assert.equal(dashData.rankings.season[0].totalPoints, 31);

    // Football & Community Project university-direct awards do NOT inflate student's personal score
    const tourneyId = (
      await (
        await ctx.programsAdminHandler(
          req("/api/admin/programs", {
            method: "POST",
            cookie: ctx.ownerCookie,
            body: { action: "save-tournament", slug: "ramadan", title: "بطولة رمضان", division: "youth" },
          }),
        )
      ).json()
    ).tournament.id;
    const teamA = (
      await (
        await ctx.programsAdminHandler(
          req("/api/admin/programs", { method: "POST", cookie: ctx.ownerCookie, body: { action: "save-team", slug: "ramadan", tournamentId: tourneyId, university: "استنيا", teamName: "نسور استنيا" } }),
        )
      ).json()
    ).team.id;
    const teamB = (
      await (
        await ctx.programsAdminHandler(
          req("/api/admin/programs", { method: "POST", cookie: ctx.ownerCookie, body: { action: "save-team", slug: "ramadan", tournamentId: tourneyId, university: "بيلجي", teamName: "أبطال بيلجي" } }),
        )
      ).json()
    ).team.id;
    const matchId = (
      await (
        await ctx.programsAdminHandler(
          req("/api/admin/programs", { method: "POST", cookie: ctx.ownerCookie, body: { action: "save-match", slug: "ramadan", tournamentId: tourneyId, homeTeamId: teamA, awayTeamId: teamB, winnerBonusPoints: 20 } }),
        )
      ).json()
    ).match.id;
    const approveMatch = await ctx.programsAdminHandler(
      req("/api/admin/programs", { method: "POST", cookie: ctx.ownerCookie, body: { action: "approve-match", slug: "ramadan", matchId, homeScore: 3, awayScore: 1, winnerBonusPoints: 20 } }),
    );
    assert.equal(approveMatch.status, 200);

    const afterFootball = await (
      await ctx.programDetailHandler(req("/api/programs/ramadan", { bearer: studentBearer }), "ramadan")
    ).json();
    assert.equal(afterFootball.participation.participant.totalPoints, 31, "University football award must NOT inflate individual student score");
    assert.equal(afterFootball.rankings.season[0].totalPoints, 51, "University score must include +20 football bonus");

    // 18. Admin reviews & reverses an incorrect points transaction with mandatory reason
    const ledgerBefore = (
      await (await ctx.programsAdminHandler(req("/api/admin/programs?slug=ramadan", { cookie: ctx.ownerCookie }))).json()
    ).ledger;
    const footballTx = ledgerBefore.find((l) => l.sourceType === "football");
    assert.ok(footballTx);
    const reverseRes = await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: { action: "reverse-points", slug: "ramadan", transactionId: footballTx.id, reason: "تصحيح خطأ إدخال نتيجة" },
      }),
    );
    assert.equal(reverseRes.status, 200);
    const afterReverse = await (
      await ctx.programDetailHandler(req("/api/programs/ramadan", { bearer: studentBearer }), "ramadan")
    ).json();
    assert.equal(afterReverse.rankings.season[0].totalPoints, 31, "Reversal must return university points to 31");

    // 13 & 14. Admin hides the program -> public access blocked (404), participant data preserved!
    await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: { action: "update-program", slug: "ramadan", status: "hidden", isPublic: false },
      }),
    );
    const hiddenPublic = await ctx.programDetailHandler(req("/api/programs/ramadan"), "ramadan");
    assert.equal(hiddenPublic.status, 404);
    const adminCheckPreserved = await (
      await ctx.programsAdminHandler(req("/api/admin/programs?slug=ramadan", { cookie: ctx.ownerCookie }))
    ).json();
    assert.equal(adminCheckPreserved.overview.totalParticipants, 1, "Hiding program must preserve participant data");
    assert.equal(adminCheckPreserved.overview.totalPoints, 31);

    // 15. Existing volunteer retains workspace access AND can also manage account & join programs
    const volLogin = await ctx.authHandler(
      req("/api/auth", { method: "POST", body: { identifier: "khaled@sahwa.test", password: "VolunteerPass2026!" } }),
    );
    assert.equal(volLogin.status, 200);
    const volSession = await volLogin.json();
    assert.equal(volSession.user.accessRole, "volunteer");
    assert.equal(volSession.user.nav.workspace, true);

    // Admin links a public student account to an existing unlinked volunteer record
    const linkRes = await ctx.programsAdminHandler(
      req("/api/admin/programs", {
        method: "POST",
        cookie: ctx.ownerCookie,
        body: { action: "link-student-volunteer", slug: "ramadan", accountId: emailUser.userId, volunteerId: ctx.unlinkedVolId },
      }),
    );
    assert.equal(linkRes.status, 200);

    // 17. Password reset via verified email (anti-enumeration on unknown email) + account update
    const unknownReset = await ctx.resetHandler(
      req("/api/auth/password-reset", { method: "POST", body: { action: "request", email: "nobody@example.com" } }),
    );
    assert.equal(unknownReset.status, 200);
    const unknownData = await unknownReset.json();
    assert.equal(unknownData.devResetToken, undefined);

    const realReset = await ctx.resetHandler(
      req("/api/auth/password-reset", { method: "POST", body: { action: "request", email: "ali.student@example.com" } }),
    );
    assert.equal(realReset.status, 200);
    const realResetData = await realReset.json();
    assert.equal(unknownData.message, realResetData.message, "Reset message must prevent account enumeration");
    assert.ok(realResetData.devResetToken);

    const confirmReset = await ctx.resetHandler(
      req("/api/auth/password-reset", {
        method: "POST",
        body: { action: "confirm", token: realResetData.devResetToken, newPassword: "NewStrongPassword2026!", confirmPassword: "NewStrongPassword2026!" },
      }),
    );
    assert.equal(confirmReset.status, 200);

    // Old Bearer token must be revoked immediately after password reset!
    const oldTokenCheck = await ctx.studentAccountHandler(req("/api/student/account", { bearer: studentBearer }));
    assert.equal(oldTokenCheck.status, 401);

    // New password works and account profile update succeeds
    const relogin = await ctx.authHandler(
      req("/api/auth", { method: "POST", body: { identifier: "+905321112233", password: "NewStrongPassword2026!", clientMode: "token" } }),
    );
    assert.equal(relogin.status, 200);
    const freshBearer = (await relogin.json()).accessToken;
    const accUpdate = await ctx.studentAccountHandler(
      req("/api/student/account", {
        method: "PUT",
        bearer: freshBearer,
        body: { fullName: "علي المحدث", phone: "+905321112244", marketingConsent: true },
      }),
    );
    assert.equal(accUpdate.status, 200);
  } finally {
    await ctx.db.close();
  }
});
