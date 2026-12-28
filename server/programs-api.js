import { json, readInput, errorResponse } from "./http.js";
import { TeamError, UUID } from "./team-data.js";
import { UNIVERSITIES } from "../shared/team-options.js";
import { currentActor, requireActor } from "./platform/session.js";
import { canAny } from "./platform/access.js";
import {
  dateInTimezone,
  assertProgramAllowsRegistration,
  completeTask,
  submitQuizAnswer,
  completeEpisode,
  getLeaderboard,
} from "./programs/engine.js";

function isProgramAdmin(actor) {
  if (!actor || actor.kind === "student") return false;
  return [
    "programs.manage",
    "programs.settings",
    "programs.content",
    "programs.participants",
    "programs.competitions",
    "programs.points",
  ].some((p) => canAny(actor, p));
}

async function listAvailableUniversities(platformStore) {
  const list = [...UNIVERSITIES];
  if (platformStore?.listUniversityRequests) {
    const reqs = await platformStore.listUniversityRequests();
    for (const r of reqs) {
      if (r.status === "approved" && r.universityName && !list.includes(r.universityName)) {
        list.push(r.universityName);
      }
    }
  }
  return list;
}

// GET /api/programs — public list of visible programs (used by navigation, homepage, and mobile app)
export function createProgramsListHandler(programStore) {
  return async (request) => {
    try {
      if (request.method !== "GET") return json({ error: "طريقة طلب غير متاحة." }, 405);
      const url = new URL(request.url);
      const navOnly = url.searchParams.get("nav") === "1";
      const homeOnly = url.searchParams.get("home") === "1";
      const all = await programStore.listPrograms({ publicOnly: true });
      const programs = all.filter((p) => {
        if (navOnly && !p.showInNav) return false;
        if (homeOnly && !p.showOnHome) return false;
        return true;
      });
      return json({ programs });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

// GET/POST /api/programs/[slug] — public landing page + authenticated student participation API
export function createProgramDetailHandler(teamStore, platformStore, programStore) {
  const stores = { teamStore, platformStore };
  return async (request, slug) => {
    try {
      const cleanSlug = String(slug || "").trim().toLowerCase();
      const program = await programStore.getProgramBySlug(cleanSlug);
      if (!program) return json({ error: "البرنامج غير موجود." }, 404);

      const actor = await currentActor(request, stores);
      const admin = isProgramAdmin(actor);
      if (!admin && (!program.isPublic || program.status === "hidden" || program.status === "draft")) {
        return json({ error: "هذا البرنامج غير متاح للعرض العام حاليًا." }, 404);
      }

      const season = await programStore.currentSeason(program.id);
      if (!season) return json({ error: "لا يوجد موسم نشط لهذا البرنامج حاليًا." }, 404);
      const today = dateInTimezone(program.timezone);

      if (request.method === "GET") {
        const url = new URL(request.url);
        const period = ["today", "week", "season"].includes(url.searchParams.get("period"))
          ? url.searchParams.get("period")
          : "season";

        const [
          stats,
          categories,
          tasks,
          challenges,
          quizzes,
          series,
          announcements,
          tournaments,
          communityProjects,
          universities,
          leaderboardToday,
          leaderboardWeek,
          leaderboardSeason,
        ] = await Promise.all([
          programStore.seasonOverviewStats(season.id, today),
          programStore.listCategories(program.id),
          programStore.listTasks(season.id, { publishedOnly: true }),
          programStore.listChallenges(season.id, { publishedOnly: true }),
          // NEVER expose correctIndex or explanation in unauthenticated / pre-submission list
          programStore.listQuizzes(season.id, { publishedOnly: true, includeAnswer: false }),
          programStore.listSeries(season.id, { publishedOnly: true }),
          programStore.listAnnouncements(season.id, { publicOnly: !actor }),
          program.features?.football
            ? programStore.listTournaments(season.id, { publicOnly: true })
            : [],
          program.features?.communityProjects
            ? programStore.listCommunityProjects(season.id, { publicOnly: true })
            : [],
          listAvailableUniversities(platformStore),
          program.rankingsVisible || admin ? getLeaderboard(programStore, season.id, { period: "today", timezone: program.timezone }) : [],
          program.rankingsVisible || admin ? getLeaderboard(programStore, season.id, { period: "week", timezone: program.timezone }) : [],
          program.rankingsVisible || admin ? getLeaderboard(programStore, season.id, { period: "season", timezone: program.timezone }) : [],
        ]);

        // Public-safe rankings (strip internal/private fields; keep public aggregate stats)
        const toPublicRank = (rows) =>
          rows.map((r) => ({
            rank: r.rank,
            university: r.university,
            totalPoints: r.totalPoints,
            participantCount: r.participantCount,
            completedTasks: r.completedTasks,
          }));

        const visibleQuizzes = quizzes.filter((q) => !q.publishDate || q.publishDate <= today);
        const visibleTasks = tasks.filter(
          (t) => (!t.availableFrom || t.availableFrom <= today) && (!t.availableTo || t.availableTo >= today),
        );

        let participation = null;
        if (actor) {
          const participant = await programStore.getParticipant(season.id, actor.accountId);
          if (participant) {
            const [todayCompletions, allCompletions, puzzleProgress, challengeCompletions, quizAttempts, episodeCompletions, recentLedger, activePuzzles] =
              await Promise.all([
                programStore.listParticipantCompletions(participant.id, { date: today }),
                programStore.listParticipantCompletions(participant.id),
                programStore.listPuzzleProgress(participant.id),
                programStore.listChallengeCompletions(participant.id),
                programStore.listQuizAttempts(participant.id),
                programStore.listEpisodeCompletions(participant.id),
                programStore.listPointsLedger(season.id, { participantId: participant.id, limit: 40 }),
                programStore.listPuzzles(season.id, { activeOnly: true }),
              ]);

            const currentPuzzleProgress = puzzleProgress[0] || null;
            const currentPuzzle = currentPuzzleProgress
              ? {
                  sequenceNo: currentPuzzleProgress.sequenceNo,
                  puzzleId: currentPuzzleProgress.puzzleId,
                  title: currentPuzzleProgress.title,
                  imageUrl: currentPuzzleProgress.imageUrl,
                  pieceCount: currentPuzzleProgress.pieceCount,
                  piecesUnlocked: currentPuzzleProgress.piecesUnlocked,
                  completedAt: currentPuzzleProgress.completedAt,
                }
              : activePuzzles[0]
                ? {
                    sequenceNo: 1,
                    puzzleId: activePuzzles[0].id,
                    title: activePuzzles[0].title,
                    imageUrl: activePuzzles[0].imageUrl,
                    pieceCount: activePuzzles[0].pieceCount,
                    piecesUnlocked: 0,
                    completedAt: null,
                  }
                : null;

            const seasonRankRow = leaderboardSeason.find((r) => r.university === participant.university) || null;
            const todayTaskCount = todayCompletions.filter((c) => c.completionDate === today).length;

            // Compute live challenge progress cleanly on the server
            const challengeStatus = challenges.map((ch) => {
              const periodKey = ch.challengeType === "daily" ? today : "season";
              const completed = challengeCompletions.find(
                (cc) => cc.challengeId === ch.id && cc.periodKey === periodKey,
              );
              let current = 0;
              if (ch.metricType === "daily_tasks") current = todayTaskCount;
              else if (ch.metricType === "tasks_count") current = participant.completedTasksCount;
              else if (ch.metricType === "streak_days") current = participant.currentStreak;
              else if (ch.metricType === "episodes_count") current = episodeCompletions.length;
              else if (ch.metricType === "quizzes_correct")
                current = new Set(quizAttempts.filter((a) => a.isCorrect).map((a) => a.quizId)).size;
              return {
                ...ch,
                current: Math.min(current, ch.targetCount),
                completed: Boolean(completed),
                completedAt: completed?.completedAt || null,
              };
            });

            // Only attach correctIndex & explanation for quizzes this participant has ALREADY answered
            const attemptsByQuiz = new Map();
            for (const a of quizAttempts) {
              if (!attemptsByQuiz.has(a.quizId)) attemptsByQuiz.set(a.quizId, []);
              attemptsByQuiz.get(a.quizId).push(a);
            }
            const enrichedQuizzes = visibleQuizzes.map((q) => {
              const qa = attemptsByQuiz.get(q.id) || [];
              if (!qa.length) return { ...q, attemptsUsed: 0, answered: false };
              const latest = qa[0];
              const solved = qa.some((x) => x.isCorrect);
              return {
                ...q,
                attemptsUsed: qa.length,
                answered: true,
                solved,
                selectedIndex: latest.selectedIndex,
                correctIndex: latest.correctIndex,
                explanation: latest.explanation,
                pointsAwarded: qa.reduce((s, x) => s + (x.pointsAwarded || 0), 0),
              };
            });

            participation = {
              participant,
              universityRank: seasonRankRow?.rank || null,
              universityPoints: seasonRankRow?.totalPoints || 0,
              completedTaskIdsToday: todayCompletions.map((c) => c.taskId),
              totalCompletedTasks: allCompletions.length,
              currentPuzzle,
              completedPuzzles: puzzleProgress.filter((p) => p.completedAt),
              challenges: challengeStatus,
              quizzes: enrichedQuizzes,
              completedEpisodeIds: episodeCompletions.map((e) => e.episodeId),
              recentActivity: recentLedger,
            };
          }
        }

        const rankings = {
          period,
          today: toPublicRank(leaderboardToday),
          week: toPublicRank(leaderboardWeek),
          season: toPublicRank(leaderboardSeason),
        };

        return json({
          program,
          season,
          today,
          stats: {
            totalParticipants: stats.totalParticipants,
            activeParticipants: stats.activeParticipants,
            participatingUniversities: stats.participatingUniversities,
            completedTasks: stats.completedTasks,
            completedPuzzles: stats.completedPuzzles,
            completedChallenges: stats.completedChallenges,
            totalPoints: stats.totalPoints,
          },
          categories,
          tasks: visibleTasks,
          challenges,
          quizzes: participation ? participation.quizzes : visibleQuizzes,
          series,
          announcements,
          tournaments,
          communityProjects,
          rankings: program.rankingsVisible || admin ? rankings : null,
          universities,
          authenticated: Boolean(actor),
          user: actor
            ? {
                userId: actor.userId,
                fullName: actor.fullName,
                university: actor.university,
                accountType: actor.accountType,
                emailVerified: actor.emailVerified,
              }
            : null,
          participation,
        });
      }

      if (request.method === "POST") {
        const actor = await requireActor(request, stores, { allowStudent: true });
        const input = await readInput(request, 8192);
        const action = String(input.action || "");

        if (action === "join") {
          assertProgramAllowsRegistration(program);
          const universities = await listAvailableUniversities(platformStore);
          const chosenUniversity = String(input.university || actor.university || "").trim();
          if (!chosenUniversity || chosenUniversity.length < 2)
            throw new TeamError("اختر جامعتك للمشاركة في البرنامج.");
          // Accept any existing university or the student's own registered university
          if (!universities.includes(chosenUniversity) && chosenUniversity !== actor.university) {
            throw new TeamError("اختر جامعة من القائمة المعتمدة.");
          }
          const participant = await programStore.upsertParticipant({
            programId: program.id,
            seasonId: season.id,
            accountId: actor.accountId,
            university: chosenUniversity,
            isDemo: Boolean(actor.isDemo),
          });
          return json({ ok: true, participant }, 201);
        }

        const participant = await programStore.getParticipant(season.id, actor.accountId);
        if (!participant)
          throw new TeamError("انضم إلى البرنامج أولًا قبل تسجيل الإنجازات.", 403, "NOT_JOINED");

        if (action === "complete-task") {
          if (typeof input.taskId !== "string" || !UUID.test(input.taskId))
            throw new TeamError("معرّف المهمة غير صالح.");
          const result = await completeTask(programStore, {
            program,
            season,
            participant,
            taskId: input.taskId,
          });
          return json({ ok: true, ...result });
        }

        if (action === "submit-quiz") {
          if (typeof input.quizId !== "string" || !UUID.test(input.quizId))
            throw new TeamError("معرّف السؤال غير صالح.");
          const result = await submitQuizAnswer(programStore, {
            program,
            season,
            participant,
            quizId: input.quizId,
            selectedIndex: input.selectedIndex,
          });
          return json({ ok: true, ...result });
        }

        if (action === "complete-episode") {
          if (typeof input.episodeId !== "string" || !UUID.test(input.episodeId))
            throw new TeamError("معرّف الحلقة غير صالح.");
          const result = await completeEpisode(programStore, {
            program,
            season,
            participant,
            episodeId: input.episodeId,
            answerText: input.answerText || "",
          });
          return json({ ok: true, ...result });
        }

        if (action === "update-share-prefs") {
          const prefs = {
            showPoints: input.showPoints !== false,
            showRank: input.showRank !== false,
            showPuzzles: input.showPuzzles !== false,
            showStreak: input.showStreak !== false,
          };
          const updated = await programStore.updateParticipantSharePrefs(participant.id, prefs);
          return json({ ok: true, sharePreferences: updated.sharePreferences });
        }

        if (action === "register-team") {
          if (!program.features?.football)
            throw new TeamError("بطولة كرة القدم غير مفعلة حاليًا.", 403);
          if (typeof input.tournamentId !== "string" || !UUID.test(input.tournamentId))
            throw new TeamError("اختر البطولة.");
          const teamName = String(input.teamName || "").trim();
          if (teamName.length < 2 || teamName.length > 120)
            throw new TeamError("أدخل اسم الفريق (2 إلى 120 حرفًا).");
          const team = await programStore.registerTeam(input.tournamentId, {
            university: participant.university,
            teamName,
            representativeName: String(input.representativeName || actor.fullName).trim().slice(0, 120),
            representativeAccountId: actor.accountId,
            players: Array.isArray(input.players) ? input.players : [],
          });
          return json({ ok: true, team }, 201);
        }

        if (action === "submit-community-project") {
          if (!program.features?.communityProjects)
            throw new TeamError("تحدي الأثر المجتمعي غير مفعل حاليًا.", 403);
          const title = String(input.title || "").trim();
          if (title.length < 3 || title.length > 160)
            throw new TeamError("أدخل عنوان المشروع (3 إلى 160 حرفًا).");
          const project = await programStore.createCommunityProject(program.id, season.id, {
            university: participant.university,
            title,
            problemDescription: String(input.problemDescription || "").trim().slice(0, 2000),
            proposedSolution: String(input.proposedSolution || "").trim().slice(0, 2000),
            objectives: String(input.objectives || "").trim().slice(0, 1500),
            progressNotes: String(input.progressNotes || "").trim().slice(0, 1500),
            evidenceUrl: String(input.evidenceUrl || "").trim().slice(0, 500),
            submittedByAccountId: actor.accountId,
          });
          return json({ ok: true, project }, 201);
        }

        throw new TeamError("إجراء غير معروف.");
      }

      return json({ error: "طريقة طلب غير متاحة." }, 405);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
