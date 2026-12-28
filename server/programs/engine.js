import { randomUUID } from "node:crypto";
import { TeamError } from "../team-data.js";

const ONE_TIME_SENTINEL_DATE = "1970-01-01";

export function dateInTimezone(timezone = "Europe/Istanbul", now = new Date()) {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone || "Europe/Istanbul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function subtractDays(ymd, days) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  return dt.toISOString().slice(0, 10);
}

export function assertProgramAllowsRegistration(program) {
  if (!program) throw new TeamError("البرنامج غير موجود.", 404);
  if (program.status !== "active" || !program.registrationOpen)
    throw new TeamError("التسجيل في هذا البرنامج مغلق حاليًا.", 403, "REGISTRATION_CLOSED");
  const now = Date.now();
  if (program.registrationOpensAt && new Date(program.registrationOpensAt).getTime() > now)
    throw new TeamError("لم يبدأ التسجيل في هذا البرنامج بعد.", 403, "REGISTRATION_NOT_OPEN");
  if (program.registrationClosesAt && new Date(program.registrationClosesAt).getTime() < now)
    throw new TeamError("انتهت فترة التسجيل في هذا البرنامج.", 403, "REGISTRATION_CLOSED");
}

export function assertProgramAllowsSubmissions(program) {
  if (!program) throw new TeamError("البرنامج غير موجود.", 404);
  if (program.status !== "active" || !program.submissionsOpen)
    throw new TeamError("تسجيل الإنجازات مغلق حاليًا في هذا البرنامج.", 403, "SUBMISSIONS_CLOSED");
}

// Recomputes participant's total_points strictly from the immutable points ledger.
async function syncParticipantTotalPoints(store, participantId) {
  const row = await store.one(
    `SELECT COALESCE(SUM(points), 0)::int AS total
     FROM sahwa_program_points_ledger
     WHERE participant_id=$1 AND scope='participant'`,
    [participantId],
  );
  const total = row?.total || 0;
  await store.query(
    `UPDATE sahwa_program_participants SET total_points=$2, updated_at=now() WHERE id=$1`,
    [participantId, total],
  );
  return total;
}

// Updates daily activity & streak counters when a participant completes any qualifying daily action.
async function recordDailyActivity(store, participant, program, season, today) {
  const fresh = await store.getParticipantById(participant.id);
  const yesterday = subtractDays(today, 1);
  let nextStreak = fresh.currentStreak || 0;
  let nextLongest = fresh.longestStreak || 0;
  let nextActiveDays = fresh.activeDays || 0;

  if (fresh.lastActiveDate !== today) {
    nextActiveDays += 1;
    nextStreak = fresh.lastActiveDate === yesterday ? nextStreak + 1 : 1;
    if (nextStreak > nextLongest) nextLongest = nextStreak;
    await store.query(
      `UPDATE sahwa_program_participants
       SET current_streak=$2, longest_streak=$3, active_days=$4, last_active_date=$5, updated_at=now()
       WHERE id=$1`,
      [fresh.id, nextStreak, nextLongest, nextActiveDays, today],
    );
  }

  // Evaluate configurable streak milestones (awarded at most once per milestone per season).
  const milestonesAwarded = [];
  const milestones = Array.isArray(program.config?.streakMilestones)
    ? program.config.streakMilestones
    : [];
  if (program.features?.streaks !== false && milestones.length) {
    for (const m of milestones) {
      const targetDays = Number(m.days || 0);
      const bonus = Number(m.bonus || 0);
      if (targetDays < 1 || bonus <= 0 || nextStreak < targetDays) continue;
      const reasonKey = `streak-milestone:${targetDays}`;
      const exists = await store.one(
        `SELECT 1 AS ok FROM sahwa_program_points_ledger
         WHERE participant_id=$1 AND source_type='streak' AND reason=$2 LIMIT 1`,
        [fresh.id, reasonKey],
      );
      if (!exists) {
        await store.query(
          `INSERT INTO sahwa_program_points_ledger(
             id, program_id, season_id, participant_id, university, scope, source_type, points, activity_date, reason, created_by, is_demo
           ) VALUES ($1,$2,$3,$4,$5,'participant','streak',$6,$7,$8,'system',$9)`,
          [randomUUID(), program.id, season.id, fresh.id, fresh.university, bonus, today, reasonKey, Boolean(fresh.isDemo)],
        );
        milestonesAwarded.push({ days: targetDays, bonus, label: m.label || `سلسلة ${targetDays} أيام` });
      }
    }
  }

  return { currentStreak: nextStreak, longestStreak: nextLongest, activeDays: nextActiveDays, milestonesAwarded };
}

// Advances personal puzzle progress across consecutive active puzzles in the season.
async function advancePuzzle(store, participant, program, season, weight) {
  if (program.features?.puzzles === false || weight <= 0) return { completedNow: [] };
  const puzzles = await store.listPuzzles(season.id, { activeOnly: true });
  if (!puzzles.length) return { completedNow: [] };

  let remaining = weight;
  const completedNow = [];

  while (remaining > 0) {
    let progress = await store.one(
      `SELECT id, puzzle_id AS "puzzleId", sequence_no AS "sequenceNo", pieces_unlocked AS "piecesUnlocked", completed_at AS "completedAt"
       FROM sahwa_program_puzzle_progress
       WHERE participant_id=$1 ORDER BY sequence_no DESC LIMIT 1`,
      [participant.id],
    );

    if (!progress || progress.completedAt) {
      const nextSeq = progress ? progress.sequenceNo + 1 : 1;
      const prevIdx = progress ? puzzles.findIndex((p) => p.id === progress.puzzleId) : -1;
      let nextPuzzle = puzzles[prevIdx + 1];
      if (!nextPuzzle) {
        const lastPuzzle = puzzles[prevIdx >= 0 ? prevIdx : puzzles.length - 1];
        if (lastPuzzle?.completionBehavior === "stop" && progress) break;
        nextPuzzle = puzzles[0];
      }
      progress = await store.one(
        `INSERT INTO sahwa_program_puzzle_progress(id, program_id, season_id, participant_id, puzzle_id, sequence_no, pieces_unlocked)
         VALUES ($1,$2,$3,$4,$5,$6,0)
         ON CONFLICT (participant_id, sequence_no) DO UPDATE SET updated_at=now()
         RETURNING id, puzzle_id AS "puzzleId", sequence_no AS "sequenceNo", pieces_unlocked AS "piecesUnlocked", completed_at AS "completedAt"`,
        [randomUUID(), program.id, season.id, participant.id, nextPuzzle.id, nextSeq],
      );
    }

    const currentPuzzle = puzzles.find((p) => p.id === progress.puzzleId) || puzzles[0];
    const needed = Math.max(1, currentPuzzle.pieceCount - progress.piecesUnlocked);
    const add = Math.min(remaining, needed);
    const nextPieces = progress.piecesUnlocked + add;
    const isComplete = nextPieces >= currentPuzzle.pieceCount;

    await store.query(
      `UPDATE sahwa_program_puzzle_progress
       SET pieces_unlocked=$2, completed_at=CASE WHEN $3::boolean THEN now() ELSE completed_at END, updated_at=now()
       WHERE id=$1`,
      [progress.id, nextPieces, isComplete],
    );

    if (isComplete) {
      await store.query(
        `UPDATE sahwa_program_participants SET completed_puzzles_count = completed_puzzles_count + 1, updated_at=now() WHERE id=$1`,
        [participant.id],
      );
      completedNow.push({ puzzleId: currentPuzzle.id, title: currentPuzzle.title, sequenceNo: progress.sequenceNo });
    }
    remaining -= add;
  }

  return { completedNow };
}

// Evaluates active published challenges for a participant and atomically awards bonus points once per period.
async function evaluateChallenges(store, participant, program, season, today) {
  if (program.features?.challenges === false) return [];
  const challenges = await store.listChallenges(season.id, { publishedOnly: true });
  if (!challenges.length) return [];

  const fresh = await store.getParticipantById(participant.id);
  const [dailyTasksRow, seasonTasksRow, episodesRow, quizzesRow] = await Promise.all([
    store.one(
      `SELECT COUNT(*)::int AS c FROM sahwa_program_task_completions WHERE participant_id=$1 AND completion_date=$2`,
      [fresh.id, today],
    ),
    store.one(
      `SELECT COUNT(*)::int AS c FROM sahwa_program_task_completions WHERE participant_id=$1`,
      [fresh.id],
    ),
    store.one(
      `SELECT COUNT(*)::int AS c FROM sahwa_program_episode_completions WHERE participant_id=$1`,
      [fresh.id],
    ),
    store.one(
      `SELECT COUNT(DISTINCT quiz_id)::int AS c FROM sahwa_program_quiz_attempts WHERE participant_id=$1 AND is_correct=true`,
      [fresh.id],
    ),
  ]);

  const metrics = {
    daily_tasks: dailyTasksRow?.c || 0,
    tasks_count: seasonTasksRow?.c || 0,
    streak_days: fresh.currentStreak || 0,
    episodes_count: episodesRow?.c || 0,
    quizzes_correct: quizzesRow?.c || 0,
  };

  const newlyCompleted = [];
  for (const ch of challenges) {
    if (ch.startDate && today < ch.startDate) continue;
    if (ch.endDate && today > ch.endDate) continue;
    const currentVal = metrics[ch.metricType] || 0;
    if (currentVal < ch.targetCount) continue;

    const periodKey = ch.challengeType === "daily" ? today : "season";
    const inserted = await store.one(
      `INSERT INTO sahwa_program_challenge_completions(id, challenge_id, participant_id, period_key, points_awarded)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (challenge_id, participant_id, period_key) DO NOTHING
       RETURNING id`,
      [randomUUID(), ch.id, fresh.id, periodKey, ch.bonusPoints],
    );
    if (!inserted) continue;

    if (ch.bonusPoints > 0) {
      await store.query(
        `INSERT INTO sahwa_program_points_ledger(
           id, program_id, season_id, participant_id, university, scope, source_type, source_id, points, activity_date, reason, created_by, is_demo
         ) VALUES ($1,$2,$3,$4,$5,'participant','challenge',$6,$7,$8,$9,'system',$10)`,
        [randomUUID(), program.id, season.id, fresh.id, fresh.university, ch.id, ch.bonusPoints, today, ch.title, Boolean(fresh.isDemo)],
      );
    }
    newlyCompleted.push({ challengeId: ch.id, title: ch.title, bonusPoints: ch.bonusPoints });
  }

  return newlyCompleted;
}

// Atomically completes an eligible task (concurrency-safe via UNIQUE constraint).
export async function completeTask(store, { program, season, participant, taskId, now = new Date() }) {
  assertProgramAllowsSubmissions(program);
  const task = await store.getTask(taskId);
  if (!task || task.seasonId !== season.id || task.status !== "published")
    throw new TeamError("المهمة غير متاحة حاليًا.", 404);

  const today = dateInTimezone(program.timezone, now);
  if (task.availableFrom && today < task.availableFrom)
    throw new TeamError("لم يبدأ وقت هذه المهمة بعد.", 400);
  if (task.availableTo && today > task.availableTo)
    throw new TeamError("انتهى وقت هذه المهمة.", 400);

  const completionDate = task.isDaily ? today : ONE_TIME_SENTINEL_DATE;
  const inserted = await store.one(
    `INSERT INTO sahwa_program_task_completions(id, program_id, season_id, participant_id, task_id, completion_date, points_awarded)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (participant_id, task_id, completion_date) DO NOTHING
     RETURNING id`,
    [randomUUID(), program.id, season.id, participant.id, task.id, completionDate, task.points],
  );

  if (!inserted) {
    return { alreadyCompleted: true, pointsAwarded: 0, totalPoints: participant.totalPoints };
  }

  if (task.points > 0) {
    await store.query(
      `INSERT INTO sahwa_program_points_ledger(
         id, program_id, season_id, participant_id, university, scope, source_type, source_id, points, activity_date, reason, created_by, is_demo
       ) VALUES ($1,$2,$3,$4,$5,'participant','task',$6,$7,$8,$9,'system',$10)`,
      [randomUUID(), program.id, season.id, participant.id, participant.university, task.id, task.points, today, task.title, Boolean(participant.isDemo)],
    );
  }

  await store.query(
    `UPDATE sahwa_program_participants SET completed_tasks_count = completed_tasks_count + 1, updated_at=now() WHERE id=$1`,
    [participant.id],
  );

  const streak = await recordDailyActivity(store, participant, program, season, today);
  const puzzle = await advancePuzzle(store, participant, program, season, task.puzzleWeight ?? 1);
  const challengesCompleted = await evaluateChallenges(store, participant, program, season, today);
  const totalPoints = await syncParticipantTotalPoints(store, participant.id);

  return {
    alreadyCompleted: false,
    pointsAwarded: task.points,
    totalPoints,
    streak,
    puzzlesCompleted: puzzle.completedNow,
    challengesCompleted,
  };
}

// Submits a daily quiz answer, enforcing attempt rules and never exposing answers before submission.
export async function submitQuizAnswer(store, { program, season, participant, quizId, selectedIndex, now = new Date() }) {
  assertProgramAllowsSubmissions(program);
  if (program.features?.quizzes === false) throw new TeamError("السؤال اليومي غير مفعل في هذا البرنامج.", 403);
  const quiz = await store.getQuizWithAnswer(quizId);
  if (!quiz || quiz.seasonId !== season.id || quiz.status !== "published")
    throw new TeamError("السؤال غير متاح.", 404);

  const today = dateInTimezone(program.timezone, now);
  if (quiz.publishDate && today < quiz.publishDate)
    throw new TeamError("لم يُنشر هذا السؤال بعد.", 403);
  if (quiz.closesAt && new Date(quiz.closesAt).getTime() < now.getTime())
    throw new TeamError("انتهى وقت الإجابة عن هذا السؤال.", 400);

  const idx = Number(selectedIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= (quiz.options?.length || 0))
    throw new TeamError("اختر إجابة صالحة من الخيارات.");

  const attempts = await store.query(
    `SELECT id, is_correct AS "isCorrect" FROM sahwa_program_quiz_attempts WHERE quiz_id=$1 AND participant_id=$2`,
    [quiz.id, participant.id],
  );
  if (attempts.some((a) => a.isCorrect))
    throw new TeamError("لقد أجبت عن هذا السؤال بشكل صحيح مسبقًا.", 409);
  if (attempts.length >= quiz.maxAttempts)
    throw new TeamError("استنفدت عدد المحاولات المسموح به لهذا السؤال.", 409);

  const isCorrect = idx === quiz.correctIndex;
  const pointsAwarded = isCorrect ? quiz.points : 0;

  await store.query(
    `INSERT INTO sahwa_program_quiz_attempts(id, quiz_id, participant_id, selected_index, is_correct, points_awarded)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), quiz.id, participant.id, idx, isCorrect, pointsAwarded],
  );

  let challengesCompleted = [];
  if (isCorrect) {
    if (pointsAwarded > 0) {
      await store.query(
        `INSERT INTO sahwa_program_points_ledger(
           id, program_id, season_id, participant_id, university, scope, source_type, source_id, points, activity_date, reason, created_by, is_demo
         ) VALUES ($1,$2,$3,$4,$5,'participant','quiz',$6,$7,$8,$9,'system',$10)`,
        [randomUUID(), program.id, season.id, participant.id, participant.university, quiz.id, pointsAwarded, today, quiz.question.slice(0, 140), Boolean(participant.isDemo)],
      );
    }
    await recordDailyActivity(store, participant, program, season, today);
    challengesCompleted = await evaluateChallenges(store, participant, program, season, today);
  }
  const totalPoints = await syncParticipantTotalPoints(store, participant.id);

  return {
    isCorrect,
    correctIndex: quiz.correctIndex,
    explanation: quiz.explanation,
    pointsAwarded,
    totalPoints,
    challengesCompleted,
  };
}

// Marks an educational episode completed, awards episode points, and grants series bonus once all episodes finish.
export async function completeEpisode(store, { program, season, participant, episodeId, answerText = "", now = new Date() }) {
  assertProgramAllowsSubmissions(program);
  if (program.features?.series === false) throw new TeamError("السلاسل التعليمية غير مفعلة حاليًا.", 403);

  const episode = await store.one(
    `SELECT e.id, e.series_id AS "seriesId", e.title, e.points,
       s.season_id AS "seasonId", s.title AS "seriesTitle", s.completion_bonus_points AS "completionBonusPoints", s.status
     FROM sahwa_program_episodes e JOIN sahwa_program_series s ON s.id=e.series_id
     WHERE e.id=$1`,
    [episodeId],
  );
  if (!episode || episode.seasonId !== season.id || episode.status !== "published")
    throw new TeamError("الحلقة غير متاحة.", 404);

  const today = dateInTimezone(program.timezone, now);
  const inserted = await store.one(
    `INSERT INTO sahwa_program_episode_completions(id, episode_id, series_id, participant_id, answer_text, points_awarded)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (episode_id, participant_id) DO NOTHING
     RETURNING id`,
    [randomUUID(), episode.id, episode.seriesId, participant.id, String(answerText || "").slice(0, 600), episode.points],
  );
  if (!inserted) {
    return { alreadyCompleted: true, pointsAwarded: 0, seriesBonusAwarded: 0, totalPoints: participant.totalPoints };
  }

  if (episode.points > 0) {
    await store.query(
      `INSERT INTO sahwa_program_points_ledger(
         id, program_id, season_id, participant_id, university, scope, source_type, source_id, points, activity_date, reason, created_by, is_demo
       ) VALUES ($1,$2,$3,$4,$5,'participant','episode',$6,$7,$8,$9,'system',$10)`,
      [randomUUID(), program.id, season.id, participant.id, participant.university, episode.id, episode.points, today, episode.title, Boolean(participant.isDemo)],
    );
  }

  // Check full series completion
  let seriesBonusAwarded = 0;
  const counts = await store.one(
    `SELECT (SELECT COUNT(*)::int FROM sahwa_program_episodes WHERE series_id=$1) AS total,
       (SELECT COUNT(*)::int FROM sahwa_program_episode_completions WHERE series_id=$1 AND participant_id=$2) AS done`,
    [episode.seriesId, participant.id],
  );
  if (counts && counts.total > 0 && counts.done >= counts.total && episode.completionBonusPoints > 0) {
    const alreadyBonus = await store.one(
      `SELECT 1 AS ok FROM sahwa_program_points_ledger
       WHERE participant_id=$1 AND source_type='series' AND source_id=$2 LIMIT 1`,
      [participant.id, episode.seriesId],
    );
    if (!alreadyBonus) {
      seriesBonusAwarded = episode.completionBonusPoints;
      await store.query(
        `INSERT INTO sahwa_program_points_ledger(
           id, program_id, season_id, participant_id, university, scope, source_type, source_id, points, activity_date, reason, created_by, is_demo
         ) VALUES ($1,$2,$3,$4,$5,'participant','series',$6,$7,$8,$9,'system',$10)`,
        [randomUUID(), program.id, season.id, participant.id, participant.university, episode.seriesId, seriesBonusAwarded, today, `إتمام سلسلة: ${episode.seriesTitle}`, Boolean(participant.isDemo)],
      );
    }
  }

  await recordDailyActivity(store, participant, program, season, today);
  const challengesCompleted = await evaluateChallenges(store, participant, program, season, today);
  const totalPoints = await syncParticipantTotalPoints(store, participant.id);

  return {
    alreadyCompleted: false,
    pointsAwarded: episode.points,
    seriesBonusAwarded,
    totalPoints,
    challengesCompleted,
  };
}

// Computes university leaderboard strictly from immutable points ledger rows.
export async function getLeaderboard(store, seasonId, { period = "season", timezone = "Europe/Istanbul", now = new Date() } = {}) {
  const today = dateInTimezone(timezone, now);
  const weekStart = subtractDays(today, 6);

  let dateClause = "";
  const params = [seasonId];
  if (period === "today") {
    dateClause = "AND l.activity_date = $2";
    params.push(today);
  } else if (period === "week") {
    dateClause = "AND l.activity_date >= $2 AND l.activity_date <= $3";
    params.push(weekStart, today);
  }

  const [ledgerRows, participantCounts] = await Promise.all([
    store.query(
      `SELECT l.university,
         COALESCE(SUM(l.points), 0)::int AS "totalPoints",
         COALESCE(SUM(CASE WHEN l.scope='participant' THEN l.points ELSE 0 END), 0)::int AS "participantPoints",
         COALESCE(SUM(CASE WHEN l.scope='university' THEN l.points ELSE 0 END), 0)::int AS "universityDirectPoints",
         COUNT(*) FILTER (WHERE l.source_type='task' AND l.points > 0)::int AS "completedTasks"
       FROM sahwa_program_points_ledger l
       WHERE l.season_id=$1 ${dateClause}
       GROUP BY l.university`,
      params,
    ),
    store.query(
      `SELECT university, COUNT(*)::int AS "participantCount",
         COUNT(*) FILTER (WHERE active_days > 0)::int AS "activeCount"
       FROM sahwa_program_participants
       WHERE season_id=$1
       GROUP BY university`,
      [seasonId],
    ),
  ]);

  const map = new Map();
  for (const pc of participantCounts) {
    map.set(pc.university, {
      university: pc.university,
      totalPoints: 0,
      participantPoints: 0,
      universityDirectPoints: 0,
      completedTasks: 0,
      participantCount: pc.participantCount,
      activeCount: pc.activeCount,
    });
  }
  for (const row of ledgerRows) {
    const existing = map.get(row.university) || {
      university: row.university,
      totalPoints: 0,
      participantPoints: 0,
      universityDirectPoints: 0,
      completedTasks: 0,
      participantCount: 0,
      activeCount: 0,
    };
    existing.totalPoints = row.totalPoints;
    existing.participantPoints = row.participantPoints;
    existing.universityDirectPoints = row.universityDirectPoints;
    existing.completedTasks = row.completedTasks;
    map.set(row.university, existing);
  }

  // Tie-break default (documented): totalPoints DESC -> participantCount DESC -> university name ASC.
  const sorted = [...map.values()].sort(
    (a, b) =>
      b.totalPoints - a.totalPoints ||
      b.participantCount - a.participantCount ||
      a.university.localeCompare(b.university, "ar"),
  );
  return sorted.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

// Admin: audited points adjustment or reversal (mandatory reason, immutable ledger).
export async function adjustPoints(store, platformStore, actor, { program, season, participantId = null, university, scope = "university", points, reason, now = new Date() }) {
  const cleanReason = String(reason || "").trim();
  if (cleanReason.length < 3) throw new TeamError("أدخل سبب التعديل الإداري (3 أحرف على الأقل).");
  const amt = Number(points);
  if (!Number.isInteger(amt) || amt === 0 || Math.abs(amt) > 10000)
    throw new TeamError("قيمة النقاط يجب أن تكون عددًا صحيحًا غير صفري.");

  let targetUniversity = String(university || "").trim();
  let targetScope = scope === "participant" ? "participant" : "university";
  if (targetScope === "participant") {
    if (!participantId) throw new TeamError("اختر المشارك لتعديل نقاطه.");
    const participant = await store.getParticipantById(participantId);
    if (!participant || participant.seasonId !== season.id) throw new TeamError("المشارك غير موجود في هذا الموسم.", 404);
    targetUniversity = participant.university;
  } else if (!targetUniversity) {
    throw new TeamError("حدد الجامعة المستهدفة لمنح أو تعديل نقاط الجامعة.");
  }

  const today = dateInTimezone(program.timezone, now);
  const id = randomUUID();
  await store.query(
    `INSERT INTO sahwa_program_points_ledger(
       id, program_id, season_id, participant_id, university, scope, source_type, points, activity_date, reason, created_by
     ) VALUES ($1,$2,$3,$4,$5,$6,'admin_adjustment',$7,$8,$9,$10)`,
    [id, program.id, season.id, targetScope === "participant" ? participantId : null, targetUniversity, targetScope, amt, today, cleanReason, `${actor.fullName} (${actor.username})`],
  );

  if (targetScope === "participant" && participantId) {
    await syncParticipantTotalPoints(store, participantId);
  }
  if (platformStore) {
    await platformStore.audit({
      actor: `${actor.fullName} (${actor.username})`,
      actorVolunteer: actor.volunteerId,
      action: "program.points-adjust",
      target: null,
      details: { programSlug: program.slug, ledgerId: id, scope: targetScope, participantId, university: targetUniversity, points: amt, reason: cleanReason },
      isTest: Boolean(actor.isTest),
    });
  }
  return { id, points: amt, university: targetUniversity, scope: targetScope };
}

export async function reversePointsTransaction(store, platformStore, actor, { program, season, transactionId, reason }) {
  const cleanReason = String(reason || "").trim();
  if (cleanReason.length < 3) throw new TeamError("أدخل سبب إلغاء/عكس العملية (3 أحرف على الأقل).");

  const original = await store.one(
    `SELECT id, participant_id AS "participantId", university, scope, source_type AS "sourceType",
       points, activity_date::text AS "activityDate", reversed_at AS "reversedAt", season_id AS "seasonId"
     FROM sahwa_program_points_ledger WHERE id=$1 AND season_id=$2`,
    [transactionId, season.id],
  );
  if (!original) throw new TeamError("سجل النقاط غير موجود.", 404);
  if (original.reversedAt || original.sourceType === "reversal")
    throw new TeamError("تم عكس هذه العملية مسبقًا.", 409);

  const reversalId = randomUUID();
  await store.query(`UPDATE sahwa_program_points_ledger SET reversed_at=now() WHERE id=$1`, [original.id]);
  await store.query(
    `INSERT INTO sahwa_program_points_ledger(
       id, program_id, season_id, participant_id, university, scope, source_type, source_id, points, activity_date, reason, created_by, reversed_of_id
     ) VALUES ($1,$2,$3,$4,$5,$6,'reversal',$7,$8,$9,$10,$11,$12)`,
    [
      reversalId,
      program.id,
      season.id,
      original.participantId,
      original.university,
      original.scope,
      original.id,
      -original.points,
      original.activityDate,
      cleanReason,
      `${actor.fullName} (${actor.username})`,
      original.id,
    ],
  );

  if (original.scope === "participant" && original.participantId) {
    await syncParticipantTotalPoints(store, original.participantId);
  }
  if (platformStore) {
    await platformStore.audit({
      actor: `${actor.fullName} (${actor.username})`,
      actorVolunteer: actor.volunteerId,
      action: "program.points-reverse",
      target: null,
      details: { programSlug: program.slug, originalId: original.id, reversalId, reversedPoints: -original.points, reason: cleanReason },
      isTest: Boolean(actor.isTest),
    });
  }
  return { reversalId, reversedPoints: -original.points };
}

// Admin: approve football match result and award university-direct bonus points to winner (never to individual students).
export async function approveMatchResult(store, platformStore, actor, { program, season, matchId, homeScore, awayScore, winnerBonusPoints = 0, now = new Date() }) {
  const match = await store.one(
    `SELECT m.id, m.status, m.approved_at AS "approvedAt", m.winner_bonus_points AS "winnerBonusPoints",
       ht.university AS "homeUniversity", at.university AS "awayUniversity",
       t.season_id AS "seasonId"
     FROM sahwa_program_matches m
     JOIN sahwa_program_tournaments t ON t.id=m.tournament_id
     LEFT JOIN sahwa_program_teams ht ON ht.id=m.home_team_id
     LEFT JOIN sahwa_program_teams at ON at.id=m.away_team_id
     WHERE m.id=$1 AND t.season_id=$2`,
    [matchId, season.id],
  );
  if (!match) throw new TeamError("المباراة غير موجودة.", 404);
  const hs = Number(homeScore);
  const as = Number(awayScore);
  if (!Number.isInteger(hs) || hs < 0 || !Number.isInteger(as) || as < 0)
    throw new TeamError("أدخل نتيجة صالحة للمباراة.");

  const bonus = Number(winnerBonusPoints ?? match.winnerBonusPoints ?? 0);
  await store.query(
    `UPDATE sahwa_program_matches
     SET home_score=$2, away_score=$3, winner_bonus_points=$4, status='approved', approved_by=$5, approved_at=now()
     WHERE id=$1`,
    [match.id, hs, as, bonus, `${actor.fullName} (${actor.username})`],
  );

  let awardedUniversity = null;
  if (bonus > 0 && hs !== as) {
    awardedUniversity = hs > as ? match.homeUniversity : match.awayUniversity;
    if (awardedUniversity) {
      const already = await store.one(
        `SELECT 1 AS ok FROM sahwa_program_points_ledger WHERE source_type='football' AND source_id=$1 AND reversed_at IS NULL LIMIT 1`,
        [match.id],
      );
      if (!already) {
        const today = dateInTimezone(program.timezone, now);
        await store.query(
          `INSERT INTO sahwa_program_points_ledger(
             id, program_id, season_id, participant_id, university, scope, source_type, source_id, points, activity_date, reason, created_by
           ) VALUES ($1,$2,$3,NULL,$4,'university','football',$5,$6,$7,$8,$9)`,
          [randomUUID(), program.id, season.id, awardedUniversity, match.id, bonus, today, "فوز معتمد في بطولة كرة القدم الرمضانية", `${actor.fullName} (${actor.username})`],
        );
      }
    }
  }
  if (platformStore) {
    await platformStore.audit({
      actor: `${actor.fullName} (${actor.username})`,
      actorVolunteer: actor.volunteerId,
      action: "program.match-approve",
      target: null,
      details: { matchId: match.id, homeScore: hs, awayScore: as, bonus, awardedUniversity },
      isTest: Boolean(actor.isTest),
    });
  }
  return { matchId: match.id, homeScore: hs, awayScore: as, awardedUniversity, bonus };
}

// Admin: evaluate/approve community impact project and award university-direct points.
export async function reviewCommunityProject(store, platformStore, actor, { program, season, projectId, status, approvedPoints = 0, isPublic = false, now = new Date() }) {
  const project = await store.one(
    `SELECT id, university, title, status, approved_points AS "approvedPoints"
     FROM sahwa_program_community_projects WHERE id=$1 AND season_id=$2`,
    [projectId, season.id],
  );
  if (!project) throw new TeamError("المشروع غير موجود.", 404);
  const validStatuses = ["submitted", "reviewing", "approved", "rejected"];
  if (!validStatuses.includes(status)) throw new TeamError("حالة التقييم غير صالحة.");
  const pts = Math.max(0, Number(approvedPoints) || 0);

  await store.query(
    `UPDATE sahwa_program_community_projects
     SET status=$2, approved_points=$3, is_public=$4, reviewed_by=$5, updated_at=now()
     WHERE id=$1`,
    [project.id, status, pts, Boolean(isPublic), `${actor.fullName} (${actor.username})`],
  );

  if (status === "approved" && pts > 0) {
    const already = await store.one(
      `SELECT 1 AS ok FROM sahwa_program_points_ledger WHERE source_type='community_project' AND source_id=$1 AND reversed_at IS NULL LIMIT 1`,
      [project.id],
    );
    if (!already) {
      const today = dateInTimezone(program.timezone, now);
      await store.query(
        `INSERT INTO sahwa_program_points_ledger(
           id, program_id, season_id, participant_id, university, scope, source_type, source_id, points, activity_date, reason, created_by
         ) VALUES ($1,$2,$3,NULL,$4,'university','community_project',$5,$6,$7,$8,$9)`,
        [randomUUID(), program.id, season.id, project.university, project.id, pts, today, `اعتماد مشروع مجتمعي: ${project.title}`, `${actor.fullName} (${actor.username})`],
      );
    }
  }
  if (platformStore) {
    await platformStore.audit({
      actor: `${actor.fullName} (${actor.username})`,
      actorVolunteer: actor.volunteerId,
      action: "program.community-project-review",
      target: null,
      details: { projectId: project.id, status, approvedPoints: pts, isPublic: Boolean(isPublic) },
      isTest: Boolean(actor.isTest),
    });
  }
  return { projectId: project.id, status, approvedPoints: pts, isPublic: Boolean(isPublic) };
}
