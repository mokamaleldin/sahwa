#!/usr/bin/env node
/**
 * Isolated demonstration data seeder for the Sahwa Ramadan Program MVP.
 * Clearly labeled with is_demo=true and neutral placeholders (never presented as approved production content).
 *
 * Usage:
 *   node scripts/seed-ramadan-demo.mjs          # seed demo records
 *   node scripts/seed-ramadan-demo.mjs --clean  # remove demo accounts/participants/ledger rows
 */
import { randomUUID } from "node:crypto";
import { getSql } from "../server/db.js";
import { hashPassword } from "../server/auth.js";
import { createPlatformStore } from "../server/platform/store.js";
import { createProgramStore } from "../server/programs/store.js";
import { completeTask, dateInTimezone } from "../server/programs/engine.js";

const CLEAN = process.argv.includes("--clean");
const DEMO_PASSWORD = process.env.SAHWA_DEMO_PASSWORD || "SahwaDemo2026!";

async function main() {
  const sql = getSql();
  const platformStore = createPlatformStore(() => sql);
  const programStore = createProgramStore(() => sql);

  if (CLEAN) {
    await sql.query(`DELETE FROM sahwa_program_points_ledger WHERE is_demo = true`);
    await sql.query(`DELETE FROM sahwa_program_participants WHERE is_demo = true`);
    await sql.query(`DELETE FROM sahwa_accounts WHERE is_demo = true`);
    console.log("Cleaned isolated demo accounts, participants, and demo ledger transactions.");
    return;
  }

  const program = await programStore.getProgramBySlug("ramadan");
  if (!program) throw new Error("Default ramadan program shell not found. Run migrations first.");
  const season = await programStore.currentSeason(program.id);
  const categories = await programStore.listCategories(program.id);
  const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c.id]));
  const today = dateInTimezone(program.timezone);

  // 1. Sample Daily Tasks (illustrative & editable from /team/programs)
  const existingTasks = await programStore.listTasks(season.id);
  if (existingTasks.length === 0) {
    const sampleTasks = [
      { categoryId: bySlug.faith, title: "[تجريبي] قراءة ورد يومي من القرآن الكريم", description: "صفحتان على الأقل بتدبر.", points: 2, puzzleWeight: 1 },
      { categoryId: bySlug.faith, title: "[تجريبي] أذكار الصباح والمساء", description: "المحافظة على الأذكار اليومية.", points: 1, puzzleWeight: 1 },
      { categoryId: bySlug.knowledge, title: "[تجريبي] القراءة النافعة لمدة 20 دقيقة", description: "قراءة فصل من كتاب مفيد أو مقال معرفي.", points: 2, puzzleWeight: 1 },
      { categoryId: bySlug.giving, title: "[تجريبي] مبادرة خير أو مساعدة زميل", description: "مساعدة طالب أو عمل تطوعي أو صدقة يومية.", points: 2, puzzleWeight: 1 },
      { categoryId: bySlug.growth, title: "[تجريبي] المشي أو التمرين الرياضي 25 دقيقة", description: "نشاط بدني منتظم للحفاظ على الصحة.", points: 1, puzzleWeight: 1 },
    ];
    for (const t of sampleTasks) {
      await programStore.saveTask(program.id, season.id, { ...t, isDaily: true, status: "published" });
    }
  }

  // 2. Neutral Placeholder Geometric Puzzles (no assumed imagery)
  const existingPuzzles = await programStore.listPuzzles(season.id);
  if (existingPuzzles.length === 0) {
    await programStore.savePuzzle(program.id, season.id, {
      title: "[نموذج تجريبي] البازل الأول — النمط الهندسي (1)",
      pieceCount: 6,
      sortOrder: 1,
      isActive: true,
      completionBehavior: "loop",
    });
    await programStore.savePuzzle(program.id, season.id, {
      title: "[نموذج تجريبي] البازل الثاني — النمط الهندسي (2)",
      pieceCount: 9,
      sortOrder: 2,
      isActive: true,
      completionBehavior: "loop",
    });
  }

  // 3. Example Daily & Extended Challenges
  const existingChallenges = await programStore.listChallenges(season.id);
  if (existingChallenges.length === 0) {
    await programStore.saveChallenge(program.id, season.id, {
      challengeType: "daily",
      title: "[تجريبي] إنجاز 3 مهام في يوم واحد",
      description: "أكمل ثلاث مهام يومية اليوم لتحصل على نقاط إضافية.",
      metricType: "daily_tasks",
      targetCount: 3,
      bonusPoints: 5,
      status: "published",
    });
    await programStore.saveChallenge(program.id, season.id, {
      challengeType: "extended",
      title: "[تجريبي] الالتزام 7 أيام متواصلة",
      description: "حافظ على نشاطك اليومي لمدة 7 أيام متتالية.",
      metricType: "streak_days",
      targetCount: 7,
      bonusPoints: 15,
      status: "published",
    });
  }

  // 4. Sample Daily Quiz
  const existingQuizzes = await programStore.listQuizzes(season.id);
  if (existingQuizzes.length === 0) {
    await programStore.saveQuiz(program.id, season.id, {
      category: "معرفة عامة",
      question: "[تجريبي] أيّ الكواكب التالية يُعرف بالكوكب الأحمر؟",
      options: ["الزهرة", "المريخ", "المشتري", "عطارد"],
      correctIndex: 1,
      explanation: "يُعرف المريخ بالكوكب الأحمر بسبب وفرة أكسيد الحديد على سطحه.",
      publishDate: today,
      points: 3,
      maxAttempts: 1,
      status: "published",
    });
  }

  // 5. Demonstration Educational Series
  const existingSeries = await programStore.listSeries(season.id);
  if (existingSeries.length === 0) {
    const s = await programStore.saveSeries(program.id, season.id, {
      title: "[تجريبي] سلسلة مهارات الطالب الجامعي في رمضان",
      description: "حلقات قصيرة تجريبية لتوضيح تجربة السلاسل التعليمية.",
      completionBonusPoints: 10,
      status: "published",
    });
    await programStore.saveEpisode(s.id, {
      title: "الحلقة 1: تنظيم الوقت بين الدراسة والعبادة",
      episodeOrder: 1,
      content: "نص توضيحي تجريبي للحلقة الأولى.",
      points: 2,
    });
    await programStore.saveEpisode(s.id, {
      title: "الحلقة 2: بناء العادات الإيجابية المستمرة",
      episodeOrder: 2,
      content: "نص توضيحي تجريبي للحلقة الثانية.",
      points: 2,
    });
  }

  // 6. Demo Announcement
  const existingAnn = await programStore.listAnnouncements(season.id);
  if (existingAnn.length === 0) {
    await programStore.createAnnouncement(
      program.id,
      season.id,
      {
        title: "[تجريبي] أهلًا بكم في البيئة التجريبية لبرنامج صحوة الرمضاني",
        body: "هذه البيانات للتجربة والاختبار فقط ويمكن تعديل جميع المهام والأسئلة والنقاط من لوحة إدارة البرامج.",
        isPublic: true,
      },
      "seed-demo",
    );
  }

  // 7. Demo Football Tournament & Community Project
  const existingTournaments = await programStore.listTournaments(season.id);
  if (existingTournaments.length === 0) {
    const tourney = await programStore.saveTournament(program.id, season.id, {
      title: "[تجريبي] بطولة صحوة الرمضانية لكرة القدم",
      division: "youth",
      format: "league",
      status: "open",
    });
    const t1 = await programStore.registerTeam(tourney.id, {
      university: "استنيا",
      teamName: "فريق استنيا (تجريبي)",
      representativeName: "أحمد التجريبي",
      players: ["لاعب 1", "لاعب 2", "لاعب 3"],
      status: "approved",
    });
    const t2 = await programStore.registerTeam(tourney.id, {
      university: "بيلجي",
      teamName: "فريق بيلجي (تجريبي)",
      representativeName: "عمر التجريبي",
      players: ["لاعب أ", "لاعب ب", "لاعب ج"],
      status: "approved",
    });
    await programStore.saveMatch(tourney.id, {
      roundLabel: "الجولة الأولى",
      homeTeamId: t1.id,
      awayTeamId: t2.id,
      location: "ملعب إسطنبول (تجريبي)",
      status: "scheduled",
      winnerBonusPoints: 20,
    });
  }

  // 8. Demo Student Accounts across 3 universities
  const pwHash = await hashPassword(DEMO_PASSWORD);
  const demoStudents = [
    { username: "demo.istinye", fullName: "أحمد الطالب (تجريبي)", email: "demo.istinye@sahwa.demo", phoneE164: "+905550000001", university: "استنيا", gender: "شاب" },
    { username: "demo.bilgi", fullName: "سارة الطالبة (تجريبي)", email: "demo.bilgi@sahwa.demo", phoneE164: "+905550000002", university: "بيلجي", gender: "بنت" },
    { username: "demo.gelisim", fullName: "يوسف الطالب (تجريبي)", email: "demo.gelisim@sahwa.demo", phoneE164: "+905550000003", university: "جليشيم", gender: "شاب" },
  ];
  const tasks = await programStore.listTasks(season.id, { publishedOnly: true });
  for (let i = 0; i < demoStudents.length; i++) {
    const st = demoStudents[i];
    let account = await platformStore.accountByEmail(st.email);
    let accountId = account?.accountId;
    if (!accountId) {
      const created = await platformStore.createStudentAccount({
        ...st,
        passwordHash: pwHash,
        emailVerified: true,
        isDemo: true,
      });
      accountId = created.id;
    }
    const participant = await programStore.upsertParticipant({
      programId: program.id,
      seasonId: season.id,
      accountId,
      university: st.university,
      isDemo: true,
    });
    // Complete a few sample tasks so rankings show realistic live DB progression
    for (let t = 0; t < Math.min(tasks.length, 3 - i + 1); t++) {
      await completeTask(programStore, { program, season, participant, taskId: tasks[t].id });
    }
  }

  // 9. Demo Admin Account (isolated is_demo owner/super-admin for preview testing)
  const adminEmail = "demo.admin@sahwa.demo";
  const existingAdmin = await platformStore.accountByEmail(adminEmail);
  if (!existingAdmin) {
    await sql.query(
      `INSERT INTO sahwa_accounts(id, volunteer_id, username, email, display_name, password_hash, must_change_password, status, is_owner, is_super_admin, account_type, email_verified_at, created_by, is_demo)
       VALUES ($1, NULL, 'demo.admin', $2, 'مسؤول تجريبي', $3, false, 'active', true, true, 'owner', now(), 'seed-demo', true)
       ON CONFLICT DO NOTHING`,
      [randomUUID(), adminEmail, pwHash],
    );
  }

  console.log("Demo data seeded cleanly!");
  console.log("Demo Student Login: demo.istinye@sahwa.demo (or +905550000001) /", DEMO_PASSWORD);
  console.log("Demo Admin Login:   demo.admin@sahwa.demo /", DEMO_PASSWORD);
}

main().catch((err) => {
  console.error("Demo seed failed:", err);
  process.exit(1);
});
