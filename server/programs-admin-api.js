import { json, readInput, errorResponse } from "./http.js";
import { TeamError, UUID } from "./team-data.js";
import { requireActor, forbidden } from "./platform/session.js";
import { can, canAny } from "./platform/access.js";
import {
  dateInTimezone,
  getLeaderboard,
  adjustPoints,
  reversePointsTransaction,
  approveMatchResult,
  reviewCommunityProject,
} from "./programs/engine.js";

const PROGRAM_PERMS = [
  "programs.manage",
  "programs.content",
  "programs.participants",
  "programs.competitions",
  "programs.points",
  "programs.settings",
];

function hasAnyProgramPerm(actor) {
  return PROGRAM_PERMS.some((p) => canAny(actor, p));
}

function requirePerm(actor, perm) {
  if (!canAny(actor, "programs.manage") && !canAny(actor, perm)) {
    throw forbidden("لا تملك صلاحية تنفيذ هذا الإجراء في إدارة البرامج.");
  }
}

function cleanSlug(value) {
  const s = String(value || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(s))
    throw new TeamError("الرابط المختصر يجب أن يتكون من أحرف إنجليزية صغيرة وأرقام وشرطات فقط.");
  return s;
}

// GET/POST /api/admin/programs — full backend-authorized Program Management API
export function createProgramsAdminHandler(teamStore, platformStore, programStore) {
  const stores = { teamStore, platformStore };
  return async (request) => {
    try {
      // Strictly reject public student accounts (allowStudent is false by default)
      const actor = await requireActor(request, stores);
      if (!hasAnyProgramPerm(actor)) throw forbidden("لا تملك صلاحية الوصول إلى إدارة البرامج.");

      const caps = {
        manage: canAny(actor, "programs.manage"),
        content: canAny(actor, "programs.manage") || canAny(actor, "programs.content"),
        participants: canAny(actor, "programs.manage") || canAny(actor, "programs.participants"),
        competitions: canAny(actor, "programs.manage") || canAny(actor, "programs.competitions"),
        points: canAny(actor, "programs.manage") || canAny(actor, "programs.points"),
        settings: canAny(actor, "programs.manage") || canAny(actor, "programs.settings"),
      };

      if (request.method === "GET") {
        const url = new URL(request.url);
        const slug = url.searchParams.get("slug") || "ramadan";
        const includeDemo = url.searchParams.get("includeDemo") !== "0";
        const programs = await programStore.listPrograms({ publicOnly: false });
        const selected = programs.find((p) => p.slug === slug) || programs[0] || null;
        const season = selected ? await programStore.currentSeason(selected.id) : null;
        const today = dateInTimezone(selected?.timezone || "Europe/Istanbul");

        const [
          overview,
          categories,
          tasks,
          challenges,
          quizzes,
          series,
          puzzles,
          announcements,
          tournaments,
          communityProjects,
          leaderboardSeason,
          leaderboardToday,
          leaderboardWeek,
          ledger,
          participants,
          students,
          universityRequests,
          volunteers,
        ] = selected && season
          ? await Promise.all([
              programStore.seasonOverviewStats(season.id, today),
              programStore.listCategories(selected.id),
              programStore.listTasks(season.id, { publishedOnly: false }),
              programStore.listChallenges(season.id, { publishedOnly: false }),
              caps.content ? programStore.listQuizzes(season.id, { publishedOnly: false, includeAnswer: true }) : [],
              programStore.listSeries(season.id, { publishedOnly: false }),
              programStore.listPuzzles(season.id, { activeOnly: false }),
              programStore.listAnnouncements(season.id, { publicOnly: false }),
              caps.competitions ? programStore.listTournaments(season.id, { publicOnly: false }) : [],
              caps.competitions ? programStore.listCommunityProjects(season.id, { publicOnly: false }) : [],
              getLeaderboard(programStore, season.id, { period: "season", timezone: selected.timezone }),
              getLeaderboard(programStore, season.id, { period: "today", timezone: selected.timezone }),
              getLeaderboard(programStore, season.id, { period: "week", timezone: selected.timezone }),
              caps.points ? programStore.listPointsLedger(season.id, { limit: 150 }) : [],
              caps.participants ? programStore.listParticipants(season.id) : [],
              caps.participants ? platformStore.listStudentAccounts({ includeDemo }) : [],
              caps.participants ? platformStore.listUniversityRequests() : [],
              caps.participants ? platformStore.people(false) : [],
            ])
          : [[], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []];

        // Scope student list to actor's university if they only hold university-scoped programs.participants
        const scopedStudents = students.filter(
          (st) =>
            caps.manage ||
            can(actor, "programs.participants", { university: st.university || null }),
        );
        const unlinkedVolunteers = volunteers
          .filter((v) => !v.accountId)
          .map((v) => ({ id: v.id, fullName: v.fullName, university: v.university }));

        return json({
          capabilities: caps,
          programs,
          program: selected,
          season,
          overview,
          categories,
          tasks,
          challenges,
          quizzes,
          series,
          puzzles,
          announcements,
          tournaments,
          communityProjects,
          leaderboard: { season: leaderboardSeason, today: leaderboardToday, week: leaderboardWeek },
          ledger,
          participants,
          students: scopedStudents,
          universityRequests,
          unlinkedVolunteers,
        });
      }

      if (request.method !== "POST") return json({ error: "طريقة طلب غير متاحة." }, 405);
      const input = await readInput(request, 32768);
      const action = String(input.action || "");
      const actorLabel = `${actor.fullName} (${actor.username})`;

      if (action === "create-program") {
        requirePerm(actor, "programs.settings");
        const slug = cleanSlug(input.slug);
        const name = String(input.name || "").trim();
        if (name.length < 2 || name.length > 140) throw new TeamError("أدخل اسم البرنامج.");
        const created = await programStore.createProgram({ ...input, slug, name }, actorLabel);
        await platformStore.audit({
          actor: actorLabel,
          actorVolunteer: actor.volunteerId,
          action: "program.create",
          target: null,
          details: { programId: created.id, slug },
          isTest: Boolean(actor.isTest),
        });
        return json({ ok: true, program: created }, 201);
      }

      // Resolve target program & season
      const program = input.programId
        ? await programStore.getProgramById(input.programId)
        : await programStore.getProgramBySlug(input.slug || "ramadan");
      if (!program) throw new TeamError("البرنامج غير موجود.", 404);
      const season = await programStore.currentSeason(program.id);
      if (!season) throw new TeamError("الموسم غير موجود.", 404);

      if (action === "update-program") {
        requirePerm(actor, "programs.settings");
        const patch = { ...input };
        if (patch.slug !== undefined) patch.slug = cleanSlug(patch.slug);
        const updated = await programStore.updateProgram(program.id, patch, actorLabel);
        await platformStore.audit({
          actor: actorLabel,
          actorVolunteer: actor.volunteerId,
          action: "program.update",
          target: null,
          details: {
            programId: program.id,
            status: updated.status,
            isPublic: updated.isPublic,
            showOnHome: updated.showOnHome,
            showInNav: updated.showInNav,
            registrationOpen: updated.registrationOpen,
            submissionsOpen: updated.submissionsOpen,
            rankingsVisible: updated.rankingsVisible,
          },
          isTest: Boolean(actor.isTest),
        });
        return json({ ok: true, program: updated });
      }

      // Content Management
      if (action === "save-category") {
        requirePerm(actor, "programs.content");
        const slug = cleanSlug(input.catSlug || input.slugKey || "custom");
        const title = String(input.title || "").trim();
        if (!title) throw new TeamError("أدخل عنوان التصنيف.");
        const category = await programStore.saveCategory(program.id, { ...input, slug, title });
        return json({ ok: true, category });
      }
      if (action === "save-task") {
        requirePerm(actor, "programs.content");
        const title = String(input.title || "").trim();
        if (!title) throw new TeamError("أدخل عنوان المهمة.");
        const task = await programStore.saveTask(program.id, season.id, { ...input, title });
        return json({ ok: true, task });
      }
      if (action === "delete-task") {
        requirePerm(actor, "programs.content");
        if (!UUID.test(String(input.taskId || ""))) throw new TeamError("معرّف المهمة غير صالح.");
        await programStore.deleteTask(input.taskId, season.id);
        return json({ ok: true });
      }
      if (action === "save-puzzle") {
        requirePerm(actor, "programs.content");
        const title = String(input.title || "").trim();
        if (!title) throw new TeamError("أدخل عنوان البازل.");
        const puzzle = await programStore.savePuzzle(program.id, season.id, { ...input, title });
        return json({ ok: true, puzzle });
      }
      if (action === "save-challenge") {
        requirePerm(actor, "programs.content");
        const title = String(input.title || "").trim();
        if (!title) throw new TeamError("أدخل عنوان التحدي.");
        const challenge = await programStore.saveChallenge(program.id, season.id, { ...input, title });
        return json({ ok: true, challenge });
      }
      if (action === "save-quiz") {
        requirePerm(actor, "programs.content");
        const question = String(input.question || "").trim();
        if (!question) throw new TeamError("أدخل نص السؤال.");
        const publishDate = input.publishDate || dateInTimezone(program.timezone);
        const quiz = await programStore.saveQuiz(program.id, season.id, { ...input, question, publishDate });
        return json({ ok: true, quiz });
      }
      if (action === "save-series") {
        requirePerm(actor, "programs.content");
        const title = String(input.title || "").trim();
        if (!title) throw new TeamError("أدخل عنوان السلسلة.");
        const series = await programStore.saveSeries(program.id, season.id, { ...input, title });
        return json({ ok: true, series });
      }
      if (action === "save-episode") {
        requirePerm(actor, "programs.content");
        if (!UUID.test(String(input.seriesId || ""))) throw new TeamError("اختر السلسلة.");
        const title = String(input.title || "").trim();
        if (!title) throw new TeamError("أدخل عنوان الحلقة.");
        const episode = await programStore.saveEpisode(input.seriesId, { ...input, title });
        return json({ ok: true, episode });
      }
      if (action === "create-announcement") {
        requirePerm(actor, "programs.content");
        const title = String(input.title || "").trim();
        if (!title) throw new TeamError("أدخل عنوان الإعلان.");
        const announcement = await programStore.createAnnouncement(program.id, season.id, { ...input, title }, actorLabel);
        return json({ ok: true, announcement }, 201);
      }
      if (action === "delete-announcement") {
        requirePerm(actor, "programs.content");
        if (!UUID.test(String(input.announcementId || ""))) throw new TeamError("معرّف الإعلان غير صالح.");
        await programStore.deleteAnnouncement(input.announcementId, season.id);
        return json({ ok: true });
      }

      // Competitions Management (Football + Community Impact)
      if (action === "save-tournament") {
        requirePerm(actor, "programs.competitions");
        const title = String(input.title || "").trim();
        if (!title) throw new TeamError("أدخل عنوان البطولة.");
        const tournament = await programStore.saveTournament(program.id, season.id, { ...input, title });
        return json({ ok: true, tournament });
      }
      if (action === "save-team") {
        requirePerm(actor, "programs.competitions");
        if (!UUID.test(String(input.tournamentId || ""))) throw new TeamError("اختر البطولة.");
        const team = await programStore.registerTeam(input.tournamentId, {
          university: String(input.university || "").trim(),
          teamName: String(input.teamName || "").trim(),
          representativeName: String(input.representativeName || "").trim(),
          players: Array.isArray(input.players) ? input.players : [],
          status: input.status || "approved",
        });
        return json({ ok: true, team }, 201);
      }
      if (action === "save-match") {
        requirePerm(actor, "programs.competitions");
        if (!UUID.test(String(input.tournamentId || ""))) throw new TeamError("اختر البطولة.");
        const match = await programStore.saveMatch(input.tournamentId, input);
        return json({ ok: true, match });
      }
      if (action === "approve-match") {
        requirePerm(actor, "programs.competitions");
        if (!UUID.test(String(input.matchId || ""))) throw new TeamError("معرّف المباراة غير صالح.");
        const result = await approveMatchResult(programStore, platformStore, actor, {
          program,
          season,
          matchId: input.matchId,
          homeScore: input.homeScore,
          awayScore: input.awayScore,
          winnerBonusPoints: input.winnerBonusPoints,
        });
        return json({ ok: true, ...result });
      }
      if (action === "review-community-project") {
        requirePerm(actor, "programs.competitions");
        if (!UUID.test(String(input.projectId || ""))) throw new TeamError("معرّف المشروع غير صالح.");
        const result = await reviewCommunityProject(programStore, platformStore, actor, {
          program,
          season,
          projectId: input.projectId,
          status: input.status,
          approvedPoints: input.approvedPoints,
          isPublic: input.isPublic,
        });
        return json({ ok: true, ...result });
      }

      // Points Management (Audited)
      if (action === "adjust-points") {
        requirePerm(actor, "programs.points");
        const result = await adjustPoints(programStore, platformStore, actor, {
          program,
          season,
          participantId: input.participantId || null,
          university: input.university || "",
          scope: input.scope || "university",
          points: input.points,
          reason: input.reason,
        });
        return json({ ok: true, ...result }, 201);
      }
      if (action === "reverse-points") {
        requirePerm(actor, "programs.points");
        if (!UUID.test(String(input.transactionId || ""))) throw new TeamError("معرّف العملية غير صالح.");
        const result = await reversePointsTransaction(programStore, platformStore, actor, {
          program,
          season,
          transactionId: input.transactionId,
          reason: input.reason,
        });
        return json({ ok: true, ...result });
      }

      // Student Management (restrict/activate, link public student account to volunteer record, review university request)
      if (action === "set-student-status") {
        requirePerm(actor, "programs.participants");
        if (!UUID.test(String(input.accountId || ""))) throw new TeamError("معرّف الحساب غير صالح.");
        const status = input.status === "suspended" ? "suspended" : "active";
        await platformStore.setAccountStatus(input.accountId, status);
        await platformStore.audit({
          actor: actorLabel,
          actorVolunteer: actor.volunteerId,
          action: "student.status-changed",
          target: null,
          details: { accountId: input.accountId, status, reason: String(input.reason || "").slice(0, 300) },
          isTest: Boolean(actor.isTest),
        });
        return json({ ok: true, status });
      }
      if (action === "link-student-volunteer") {
        requirePerm(actor, "programs.manage");
        if (!UUID.test(String(input.accountId || "")) || !UUID.test(String(input.volunteerId || "")))
          throw new TeamError("اختر الحساب وسجل المتطوع.");
        await platformStore.linkAccountToVolunteer(input.accountId, input.volunteerId);
        await platformStore.audit({
          actor: actorLabel,
          actorVolunteer: actor.volunteerId,
          action: "student.linked-to-volunteer",
          target: input.volunteerId,
          details: { accountId: input.accountId, volunteerId: input.volunteerId },
          isTest: Boolean(actor.isTest),
        });
        return json({ ok: true });
      }
      if (action === "review-university-request") {
        requirePerm(actor, "programs.participants");
        if (!UUID.test(String(input.requestId || ""))) throw new TeamError("معرّف الطلب غير صالح.");
        const status = input.status === "approved" ? "approved" : "rejected";
        await programStore.query(
          `UPDATE sahwa_university_requests SET status=$2, reviewed_by=$3 WHERE id=$1`,
          [input.requestId, status, actorLabel],
        );
        return json({ ok: true, status });
      }

      throw new TeamError("إجراء غير معروف.");
    } catch (error) {
      return errorResponse(error);
    }
  };
}
