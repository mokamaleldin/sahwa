import { randomUUID } from "node:crypto";
import { getSql } from "../db.js";
import { TeamError } from "../team-data.js";

const PROGRAM_COLS = `p.id, p.slug, p.name, p.subtitle, p.description, p.banner_url AS "bannerUrl",
  p.accent_color AS "accentColor", p.status, COALESCE(p.start_date::text,'') AS "startDate",
  COALESCE(p.end_date::text,'') AS "endDate", p.registration_opens_at AS "registrationOpensAt",
  p.registration_closes_at AS "registrationClosesAt", p.timezone, p.is_public AS "isPublic",
  p.show_on_home AS "showOnHome", p.show_in_nav AS "showInNav",
  p.registration_open AS "registrationOpen", p.submissions_open AS "submissionsOpen",
  p.rankings_visible AS "rankingsVisible", p.features, p.config, p.is_demo AS "isDemo",
  p.created_at AS "createdAt", p.updated_at AS "updatedAt"`;

const SEASON_COLS = `s.id, s.program_id AS "programId", s.slug, s.title,
  COALESCE(s.start_date::text,'') AS "startDate", COALESCE(s.end_date::text,'') AS "endDate",
  s.is_current AS "isCurrent", s.status, s.created_at AS "createdAt"`;

const PARTICIPANT_COLS = `pt.id, pt.program_id AS "programId", pt.season_id AS "seasonId",
  pt.account_id AS "accountId", pt.university, pt.total_points AS "totalPoints",
  pt.completed_tasks_count AS "completedTasksCount", pt.completed_puzzles_count AS "completedPuzzlesCount",
  pt.current_streak AS "currentStreak", pt.longest_streak AS "longestStreak",
  pt.active_days AS "activeDays", COALESCE(pt.last_active_date::text,'') AS "lastActiveDate",
  pt.share_preferences AS "sharePreferences", pt.is_demo AS "isDemo", pt.joined_at AS "joinedAt"`;

export function createProgramStore(getClient = getSql) {
  const query = (statement, params = []) => getClient().query(statement, params);
  const one = async (statement, params = []) => (await query(statement, params))[0] || null;

  return {
    query,
    one,

    // Programs & Seasons
    async listPrograms({ publicOnly = false } = {}) {
      const where = publicOnly
        ? "WHERE p.is_public = true AND p.status NOT IN ('draft', 'hidden')"
        : "";
      return query(`SELECT ${PROGRAM_COLS} FROM sahwa_programs p ${where} ORDER BY p.created_at ASC`);
    },
    async getProgramBySlug(slug) {
      return one(`SELECT ${PROGRAM_COLS} FROM sahwa_programs p WHERE p.slug = $1`, [slug]);
    },
    async getProgramById(id) {
      return one(`SELECT ${PROGRAM_COLS} FROM sahwa_programs p WHERE p.id = $1`, [id]);
    },
    async createProgram(data, actorLabel) {
      const id = randomUUID();
      const row = await one(
        `INSERT INTO sahwa_programs AS p(
           id, slug, name, subtitle, description, banner_url, accent_color, status,
           start_date, end_date, registration_opens_at, registration_closes_at, timezone,
           is_public, show_on_home, show_in_nav, registration_open, submissions_open, rankings_visible,
           features, config, is_demo, created_by, updated_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21::jsonb,$22,$23,$23)
         RETURNING ${PROGRAM_COLS}`,
        [
          id,
          data.slug,
          data.name,
          data.subtitle || "",
          data.description || "",
          data.bannerUrl || "",
          data.accentColor || "#752026",
          data.status || "draft",
          data.startDate || null,
          data.endDate || null,
          data.registrationOpensAt || null,
          data.registrationClosesAt || null,
          data.timezone || "Europe/Istanbul",
          data.isPublic ?? true,
          data.showOnHome ?? false,
          data.showInNav ?? false,
          data.registrationOpen ?? true,
          data.submissionsOpen ?? true,
          data.rankingsVisible ?? true,
          JSON.stringify(data.features || {}),
          JSON.stringify(data.config || {}),
          Boolean(data.isDemo),
          actorLabel || "system",
        ],
      );
      await this.createSeason(id, {
        slug: `${data.slug}-s1`,
        title: `الموسم الأول — ${data.name}`,
        startDate: data.startDate || null,
        endDate: data.endDate || null,
        isCurrent: true,
        status: "active",
      });
      return row;
    },
    async updateProgram(id, patch, actorLabel) {
      const existing = await this.getProgramById(id);
      if (!existing) throw new TeamError("البرنامج غير موجود.", 404);
      const next = {
        slug: patch.slug ?? existing.slug,
        name: patch.name ?? existing.name,
        subtitle: patch.subtitle ?? existing.subtitle,
        description: patch.description ?? existing.description,
        bannerUrl: patch.bannerUrl ?? existing.bannerUrl,
        accentColor: patch.accentColor ?? existing.accentColor,
        status: patch.status ?? existing.status,
        startDate: patch.startDate !== undefined ? patch.startDate || null : existing.startDate || null,
        endDate: patch.endDate !== undefined ? patch.endDate || null : existing.endDate || null,
        registrationOpensAt: patch.registrationOpensAt !== undefined ? patch.registrationOpensAt || null : existing.registrationOpensAt,
        registrationClosesAt: patch.registrationClosesAt !== undefined ? patch.registrationClosesAt || null : existing.registrationClosesAt,
        timezone: patch.timezone ?? existing.timezone,
        isPublic: patch.isPublic ?? existing.isPublic,
        showOnHome: patch.showOnHome ?? existing.showOnHome,
        showInNav: patch.showInNav ?? existing.showInNav,
        registrationOpen: patch.registrationOpen ?? existing.registrationOpen,
        submissionsOpen: patch.submissionsOpen ?? existing.submissionsOpen,
        rankingsVisible: patch.rankingsVisible ?? existing.rankingsVisible,
        features: patch.features ? { ...(existing.features || {}), ...patch.features } : existing.features || {},
        config: patch.config ? { ...(existing.config || {}), ...patch.config } : existing.config || {},
      };
      return one(
        `UPDATE sahwa_programs AS p
         SET slug=$2, name=$3, subtitle=$4, description=$5, banner_url=$6, accent_color=$7,
             status=$8, start_date=$9, end_date=$10, registration_opens_at=$11, registration_closes_at=$12,
             timezone=$13, is_public=$14, show_on_home=$15, show_in_nav=$16,
             registration_open=$17, submissions_open=$18, rankings_visible=$19,
             features=$20::jsonb, config=$21::jsonb, updated_by=$22, updated_at=now()
         WHERE p.id=$1 RETURNING ${PROGRAM_COLS}`,
        [
          id,
          next.slug,
          next.name,
          next.subtitle,
          next.description,
          next.bannerUrl,
          next.accentColor,
          next.status,
          next.startDate,
          next.endDate,
          next.registrationOpensAt,
          next.registrationClosesAt,
          next.timezone,
          next.isPublic,
          next.showOnHome,
          next.showInNav,
          next.registrationOpen,
          next.submissionsOpen,
          next.rankingsVisible,
          JSON.stringify(next.features),
          JSON.stringify(next.config),
          actorLabel || "system",
        ],
      );
    },
    async listSeasons(programId) {
      return query(
        `SELECT ${SEASON_COLS} FROM sahwa_program_seasons s WHERE s.program_id=$1 ORDER BY s.is_current DESC, s.created_at DESC`,
        [programId],
      );
    },
    async currentSeason(programId) {
      return one(
        `SELECT ${SEASON_COLS} FROM sahwa_program_seasons s WHERE s.program_id=$1 ORDER BY s.is_current DESC, s.created_at DESC LIMIT 1`,
        [programId],
      );
    },
    async createSeason(programId, data) {
      const id = randomUUID();
      if (data.isCurrent) {
        await query(`UPDATE sahwa_program_seasons SET is_current=false WHERE program_id=$1`, [programId]);
      }
      return one(
        `INSERT INTO sahwa_program_seasons AS s(id, program_id, slug, title, start_date, end_date, is_current, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${SEASON_COLS}`,
        [id, programId, data.slug, data.title, data.startDate || null, data.endDate || null, Boolean(data.isCurrent), data.status || "active"],
      );
    },

    // Participants
    async getParticipant(seasonId, accountId) {
      return one(
        `SELECT ${PARTICIPANT_COLS} FROM sahwa_program_participants pt WHERE pt.season_id=$1 AND pt.account_id=$2`,
        [seasonId, accountId],
      );
    },
    async getParticipantById(id) {
      return one(`SELECT ${PARTICIPANT_COLS} FROM sahwa_program_participants pt WHERE pt.id=$1`, [id]);
    },
    async upsertParticipant({ programId, seasonId, accountId, university, isDemo = false }) {
      const existing = await this.getParticipant(seasonId, accountId);
      if (existing) {
        if (university && university !== existing.university) {
          return one(
            `UPDATE sahwa_program_participants AS pt SET university=$2, updated_at=now() WHERE pt.id=$1 RETURNING ${PARTICIPANT_COLS}`,
            [existing.id, university],
          );
        }
        return existing;
      }
      return one(
        `INSERT INTO sahwa_program_participants AS pt(id, program_id, season_id, account_id, university, is_demo)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (season_id, account_id) DO UPDATE SET updated_at=now()
         RETURNING ${PARTICIPANT_COLS}`,
        [randomUUID(), programId, seasonId, accountId, university, Boolean(isDemo)],
      );
    },
    async updateParticipantSharePrefs(participantId, prefs) {
      return one(
        `UPDATE sahwa_program_participants AS pt SET share_preferences=$2::jsonb, updated_at=now() WHERE pt.id=$1 RETURNING ${PARTICIPANT_COLS}`,
        [participantId, JSON.stringify(prefs)],
      );
    },
    async listAccountParticipations(accountId) {
      return query(
        `SELECT pt.id, pt.university, pt.total_points AS "totalPoints",
           pt.completed_tasks_count AS "completedTasksCount", pt.completed_puzzles_count AS "completedPuzzlesCount",
           pt.current_streak AS "currentStreak", pt.longest_streak AS "longestStreak",
           pt.active_days AS "activeDays", pt.joined_at AS "joinedAt",
           p.slug AS "programSlug", p.name AS "programName", p.status AS "programStatus",
           s.title AS "seasonTitle"
         FROM sahwa_program_participants pt
         JOIN sahwa_programs p ON p.id=pt.program_id
         JOIN sahwa_program_seasons s ON s.id=pt.season_id
         WHERE pt.account_id=$1
         ORDER BY pt.joined_at DESC`,
        [accountId],
      );
    },
    async listParticipants(seasonId, { university = "", search = "" } = {}) {
      return query(
        `SELECT ${PARTICIPANT_COLS},
           COALESCE(v.full_name, c.display_name, c.username) AS "fullName",
           c.email, c.phone_e164 AS "phone", c.account_type AS "accountType", c.status AS "accountStatus"
         FROM sahwa_program_participants pt
         JOIN sahwa_accounts c ON c.id=pt.account_id
         LEFT JOIN sahwa_volunteers v ON v.id=c.volunteer_id
         WHERE pt.season_id=$1
           AND ($2::text = '' OR pt.university = $2)
           AND ($3::text = '' OR lower(COALESCE(v.full_name, c.display_name, '')) LIKE '%' || lower($3) || '%' OR lower(COALESCE(c.email, '')) LIKE '%' || lower($3) || '%')
         ORDER BY pt.total_points DESC, pt.joined_at ASC`,
        [seasonId, university || "", search || ""],
      );
    },

    // Categories & Tasks
    async listCategories(programId) {
      return query(
        `SELECT id, program_id AS "programId", slug, title, description, sort_order AS "sortOrder"
         FROM sahwa_program_task_categories WHERE program_id=$1 ORDER BY sort_order ASC, title ASC`,
        [programId],
      );
    },
    async saveCategory(programId, data) {
      if (data.id) {
        return one(
          `UPDATE sahwa_program_task_categories SET slug=$2, title=$3, description=$4, sort_order=$5
           WHERE id=$1 AND program_id=$6
           RETURNING id, program_id AS "programId", slug, title, description, sort_order AS "sortOrder"`,
          [data.id, data.slug, data.title, data.description || "", Number(data.sortOrder) || 10, programId],
        );
      }
      return one(
        `INSERT INTO sahwa_program_task_categories(id, program_id, slug, title, description, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING id, program_id AS "programId", slug, title, description, sort_order AS "sortOrder"`,
        [randomUUID(), programId, data.slug, data.title, data.description || "", Number(data.sortOrder) || 10],
      );
    },
    async listTasks(seasonId, { publishedOnly = false } = {}) {
      const where = publishedOnly ? "AND t.status = 'published'" : "";
      return query(
        `SELECT t.id, t.program_id AS "programId", t.season_id AS "seasonId",
           t.category_id AS "categoryId", c.slug AS "categorySlug", c.title AS "categoryTitle",
           t.title, t.description, t.points, COALESCE(t.available_from::text,'') AS "availableFrom",
           COALESCE(t.available_to::text,'') AS "availableTo", t.is_daily AS "isDaily",
           t.status, t.sort_order AS "sortOrder", t.puzzle_weight AS "puzzleWeight"
         FROM sahwa_program_tasks t
         LEFT JOIN sahwa_program_task_categories c ON c.id=t.category_id
         WHERE t.season_id=$1 ${where}
         ORDER BY COALESCE(c.sort_order, 999) ASC, t.sort_order ASC, t.created_at ASC`,
        [seasonId],
      );
    },
    async getTask(taskId) {
      return one(
        `SELECT id, program_id AS "programId", season_id AS "seasonId", category_id AS "categoryId",
           title, description, points, COALESCE(available_from::text,'') AS "availableFrom",
           COALESCE(available_to::text,'') AS "availableTo", is_daily AS "isDaily",
           status, sort_order AS "sortOrder", puzzle_weight AS "puzzleWeight"
         FROM sahwa_program_tasks WHERE id=$1`,
        [taskId],
      );
    },
    async saveTask(programId, seasonId, data) {
      if (data.id) {
        return one(
          `UPDATE sahwa_program_tasks
           SET category_id=$2, title=$3, description=$4, points=$5, available_from=$6, available_to=$7,
               is_daily=$8, status=$9, sort_order=$10, puzzle_weight=$11, updated_at=now()
           WHERE id=$1 AND season_id=$12
           RETURNING id, title, points, status`,
          [
            data.id,
            data.categoryId || null,
            data.title,
            data.description || "",
            Number(data.points ?? 1),
            data.availableFrom || null,
            data.availableTo || null,
            data.isDaily !== false,
            data.status || "published",
            Number(data.sortOrder ?? 100),
            Number(data.puzzleWeight ?? 1),
            seasonId,
          ],
        );
      }
      return one(
        `INSERT INTO sahwa_program_tasks(id, program_id, season_id, category_id, title, description, points, available_from, available_to, is_daily, status, sort_order, puzzle_weight)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING id, title, points, status`,
        [
          randomUUID(),
          programId,
          seasonId,
          data.categoryId || null,
          data.title,
          data.description || "",
          Number(data.points ?? 1),
          data.availableFrom || null,
          data.availableTo || null,
          data.isDaily !== false,
          data.status || "published",
          Number(data.sortOrder ?? 100),
          Number(data.puzzleWeight ?? 1),
        ],
      );
    },
    async deleteTask(taskId, seasonId) {
      await query(`DELETE FROM sahwa_program_tasks WHERE id=$1 AND season_id=$2`, [taskId, seasonId]);
    },
    async listParticipantCompletions(participantId, { date = null } = {}) {
      if (date) {
        return query(
          `SELECT id, task_id AS "taskId", completion_date::text AS "completionDate", points_awarded AS "pointsAwarded", created_at AS "createdAt"
           FROM sahwa_program_task_completions
           WHERE participant_id=$1 AND (completion_date=$2 OR completion_date='1970-01-01')`,
          [participantId, date],
        );
      }
      return query(
        `SELECT id, task_id AS "taskId", completion_date::text AS "completionDate", points_awarded AS "pointsAwarded", created_at AS "createdAt"
         FROM sahwa_program_task_completions WHERE participant_id=$1 ORDER BY created_at DESC LIMIT 200`,
        [participantId],
      );
    },

    // Puzzles
    async listPuzzles(seasonId, { activeOnly = false } = {}) {
      const where = activeOnly ? "AND is_active = true" : "";
      return query(
        `SELECT id, program_id AS "programId", season_id AS "seasonId", title, image_url AS "imageUrl",
           piece_count AS "pieceCount", sort_order AS "sortOrder", is_active AS "isActive",
           completion_behavior AS "completionBehavior", created_at AS "createdAt"
         FROM sahwa_program_puzzles WHERE season_id=$1 ${where} ORDER BY sort_order ASC, created_at ASC`,
        [seasonId],
      );
    },
    async savePuzzle(programId, seasonId, data) {
      if (data.id) {
        return one(
          `UPDATE sahwa_program_puzzles
           SET title=$2, image_url=$3, piece_count=$4, sort_order=$5, is_active=$6, completion_behavior=$7
           WHERE id=$1 AND season_id=$8 RETURNING id, title`,
          [
            data.id,
            data.title,
            data.imageUrl || "",
            Number(data.pieceCount ?? 9),
            Number(data.sortOrder ?? 1),
            data.isActive !== false,
            data.completionBehavior === "stop" ? "stop" : "loop",
            seasonId,
          ],
        );
      }
      return one(
        `INSERT INTO sahwa_program_puzzles(id, program_id, season_id, title, image_url, piece_count, sort_order, is_active, completion_behavior)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, title`,
        [
          randomUUID(),
          programId,
          seasonId,
          data.title,
          data.imageUrl || "",
          Number(data.pieceCount ?? 9),
          Number(data.sortOrder ?? 1),
          data.isActive !== false,
          data.completionBehavior === "stop" ? "stop" : "loop",
        ],
      );
    },
    async listPuzzleProgress(participantId) {
      return query(
        `SELECT pp.id, pp.puzzle_id AS "puzzleId", pp.sequence_no AS "sequenceNo",
           pp.pieces_unlocked AS "piecesUnlocked", pp.completed_at AS "completedAt",
           pz.title, pz.image_url AS "imageUrl", pz.piece_count AS "pieceCount"
         FROM sahwa_program_puzzle_progress pp
         JOIN sahwa_program_puzzles pz ON pz.id=pp.puzzle_id
         WHERE pp.participant_id=$1
         ORDER BY pp.sequence_no DESC`,
        [participantId],
      );
    },

    // Challenges
    async listChallenges(seasonId, { publishedOnly = false } = {}) {
      const where = publishedOnly ? "AND status = 'published'" : "";
      return query(
        `SELECT id, program_id AS "programId", season_id AS "seasonId", challenge_type AS "challengeType",
           title, description, COALESCE(start_date::text,'') AS "startDate",
           COALESCE(end_date::text,'') AS "endDate", metric_type AS "metricType",
           target_count AS "targetCount", bonus_points AS "bonusPoints", status, created_at AS "createdAt"
         FROM sahwa_program_challenges WHERE season_id=$1 ${where} ORDER BY challenge_type ASC, created_at ASC`,
        [seasonId],
      );
    },
    async saveChallenge(programId, seasonId, data) {
      if (data.id) {
        return one(
          `UPDATE sahwa_program_challenges
           SET challenge_type=$2, title=$3, description=$4, start_date=$5, end_date=$6,
               metric_type=$7, target_count=$8, bonus_points=$9, status=$10
           WHERE id=$1 AND season_id=$11 RETURNING id, title`,
          [
            data.id,
            data.challengeType || "extended",
            data.title,
            data.description || "",
            data.startDate || null,
            data.endDate || null,
            data.metricType || "tasks_count",
            Number(data.targetCount ?? 5),
            Number(data.bonusPoints ?? 5),
            data.status || "published",
            seasonId,
          ],
        );
      }
      return one(
        `INSERT INTO sahwa_program_challenges(id, program_id, season_id, challenge_type, title, description, start_date, end_date, metric_type, target_count, bonus_points, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id, title`,
        [
          randomUUID(),
          programId,
          seasonId,
          data.challengeType || "extended",
          data.title,
          data.description || "",
          data.startDate || null,
          data.endDate || null,
          data.metricType || "tasks_count",
          Number(data.targetCount ?? 5),
          Number(data.bonusPoints ?? 5),
          data.status || "published",
        ],
      );
    },
    async listChallengeCompletions(participantId) {
      return query(
        `SELECT id, challenge_id AS "challengeId", period_key AS "periodKey",
           points_awarded AS "pointsAwarded", completed_at AS "completedAt"
         FROM sahwa_program_challenge_completions WHERE participant_id=$1`,
        [participantId],
      );
    },

    // Quizzes
    async listQuizzes(seasonId, { publishedOnly = false, includeAnswer = false } = {}) {
      const where = publishedOnly ? "AND status = 'published'" : "";
      const answerCols = includeAnswer ? `, correct_index AS "correctIndex", explanation` : "";
      return query(
        `SELECT id, program_id AS "programId", season_id AS "seasonId", category, question, options,
           publish_date::text AS "publishDate", closes_at AS "closesAt", points,
           max_attempts AS "maxAttempts", status, created_at AS "createdAt"${answerCols}
         FROM sahwa_program_quizzes WHERE season_id=$1 ${where} ORDER BY publish_date DESC, created_at DESC`,
        [seasonId],
      );
    },
    async getQuizWithAnswer(quizId) {
      return one(
        `SELECT id, program_id AS "programId", season_id AS "seasonId", category, question, options,
           correct_index AS "correctIndex", explanation, publish_date::text AS "publishDate",
           closes_at AS "closesAt", points, max_attempts AS "maxAttempts", status
         FROM sahwa_program_quizzes WHERE id=$1`,
        [quizId],
      );
    },
    async saveQuiz(programId, seasonId, data) {
      const options = Array.isArray(data.options) ? data.options.map((o) => String(o).trim()).filter(Boolean) : [];
      if (options.length < 2) throw new TeamError("أضف خيارين على الأقل للسؤال.");
      const correctIndex = Number(data.correctIndex ?? 0);
      if (correctIndex < 0 || correctIndex >= options.length) throw new TeamError("فهرس الإجابة الصحيحة غير صالح.");
      if (data.id) {
        return one(
          `UPDATE sahwa_program_quizzes
           SET category=$2, question=$3, options=$4::jsonb, correct_index=$5, explanation=$6,
               publish_date=$7, closes_at=$8, points=$9, max_attempts=$10, status=$11
           WHERE id=$1 AND season_id=$12 RETURNING id, question`,
          [
            data.id,
            data.category || "معرفة عامة",
            data.question,
            JSON.stringify(options),
            correctIndex,
            data.explanation || "",
            data.publishDate,
            data.closesAt || null,
            Number(data.points ?? 2),
            Number(data.maxAttempts ?? 1),
            data.status || "published",
            seasonId,
          ],
        );
      }
      return one(
        `INSERT INTO sahwa_program_quizzes(id, program_id, season_id, category, question, options, correct_index, explanation, publish_date, closes_at, points, max_attempts, status)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13) RETURNING id, question`,
        [
          randomUUID(),
          programId,
          seasonId,
          data.category || "معرفة عامة",
          data.question,
          JSON.stringify(options),
          correctIndex,
          data.explanation || "",
          data.publishDate,
          data.closesAt || null,
          Number(data.points ?? 2),
          Number(data.maxAttempts ?? 1),
          data.status || "published",
        ],
      );
    },
    async listQuizAttempts(participantId) {
      return query(
        `SELECT a.id, a.quiz_id AS "quizId", a.selected_index AS "selectedIndex",
           a.is_correct AS "isCorrect", a.points_awarded AS "pointsAwarded", a.created_at AS "createdAt",
           q.correct_index AS "correctIndex", q.explanation
         FROM sahwa_program_quiz_attempts a
         JOIN sahwa_program_quizzes q ON q.id=a.quiz_id
         WHERE a.participant_id=$1
         ORDER BY a.created_at DESC`,
        [participantId],
      );
    },

    // Educational Series & Episodes
    async listSeries(seasonId, { publishedOnly = false } = {}) {
      const where = publishedOnly ? "AND status = 'published'" : "";
      const series = await query(
        `SELECT id, program_id AS "programId", season_id AS "seasonId", title, description,
           cover_url AS "coverUrl", completion_bonus_points AS "completionBonusPoints",
           status, sort_order AS "sortOrder", created_at AS "createdAt"
         FROM sahwa_program_series WHERE season_id=$1 ${where} ORDER BY sort_order ASC, created_at ASC`,
        [seasonId],
      );
      if (!series.length) return [];
      const ids = series.map((s) => s.id);
      const episodes = await query(
        `SELECT id, series_id AS "seriesId", title, episode_order AS "episodeOrder",
           media_url AS "mediaUrl", content, question, points, created_at AS "createdAt"
         FROM sahwa_program_episodes WHERE series_id = ANY($1::uuid[]) ORDER BY episode_order ASC, created_at ASC`,
        [ids],
      );
      return series.map((s) => ({
        ...s,
        episodes: episodes.filter((e) => e.seriesId === s.id),
      }));
    },
    async saveSeries(programId, seasonId, data) {
      if (data.id) {
        return one(
          `UPDATE sahwa_program_series
           SET title=$2, description=$3, cover_url=$4, completion_bonus_points=$5, status=$6, sort_order=$7
           WHERE id=$1 AND season_id=$8 RETURNING id, title`,
          [
            data.id,
            data.title,
            data.description || "",
            data.coverUrl || "",
            Number(data.completionBonusPoints ?? 10),
            data.status || "published",
            Number(data.sortOrder ?? 10),
            seasonId,
          ],
        );
      }
      return one(
        `INSERT INTO sahwa_program_series(id, program_id, season_id, title, description, cover_url, completion_bonus_points, status, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, title`,
        [
          randomUUID(),
          programId,
          seasonId,
          data.title,
          data.description || "",
          data.coverUrl || "",
          Number(data.completionBonusPoints ?? 10),
          data.status || "published",
          Number(data.sortOrder ?? 10),
        ],
      );
    },
    async saveEpisode(seriesId, data) {
      if (data.id) {
        return one(
          `UPDATE sahwa_program_episodes
           SET title=$2, episode_order=$3, media_url=$4, content=$5, question=$6, points=$7
           WHERE id=$1 AND series_id=$8 RETURNING id, title`,
          [
            data.id,
            data.title,
            Number(data.episodeOrder ?? 1),
            data.mediaUrl || "",
            data.content || "",
            data.question || "",
            Number(data.points ?? 2),
            seriesId,
          ],
        );
      }
      return one(
        `INSERT INTO sahwa_program_episodes(id, series_id, title, episode_order, media_url, content, question, points)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, title`,
        [
          randomUUID(),
          seriesId,
          data.title,
          Number(data.episodeOrder ?? 1),
          data.mediaUrl || "",
          data.content || "",
          data.question || "",
          Number(data.points ?? 2),
        ],
      );
    },
    async listEpisodeCompletions(participantId) {
      return query(
        `SELECT id, episode_id AS "episodeId", series_id AS "seriesId",
           points_awarded AS "pointsAwarded", completed_at AS "completedAt"
         FROM sahwa_program_episode_completions WHERE participant_id=$1`,
        [participantId],
      );
    },

    // Announcements
    async listAnnouncements(seasonId, { publicOnly = false } = {}) {
      const where = publicOnly ? "AND is_public = true" : "";
      return query(
        `SELECT id, title, body, is_public AS "isPublic", published_at AS "publishedAt", created_by AS "createdBy"
         FROM sahwa_program_announcements WHERE season_id=$1 ${where} ORDER BY published_at DESC LIMIT 30`,
        [seasonId],
      );
    },
    async createAnnouncement(programId, seasonId, data, actorLabel) {
      return one(
        `INSERT INTO sahwa_program_announcements(id, program_id, season_id, title, body, is_public, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, title`,
        [randomUUID(), programId, seasonId, data.title, data.body || "", data.isPublic !== false, actorLabel || ""],
      );
    },
    async deleteAnnouncement(id, seasonId) {
      await query(`DELETE FROM sahwa_program_announcements WHERE id=$1 AND season_id=$2`, [id, seasonId]);
    },

    // Football Tournament
    async listTournaments(seasonId, { publicOnly = false } = {}) {
      const where = publicOnly ? "AND status <> 'hidden' AND status <> 'draft'" : "";
      const tournaments = await query(
        `SELECT id, title, sport, division, format, status, created_at AS "createdAt"
         FROM sahwa_program_tournaments WHERE season_id=$1 ${where} ORDER BY created_at ASC`,
        [seasonId],
      );
      if (!tournaments.length) return [];
      const ids = tournaments.map((t) => t.id);
      const [teams, matches] = await Promise.all([
        query(
          `SELECT id, tournament_id AS "tournamentId", university, team_name AS "teamName",
             representative_name AS "representativeName", players, status, created_at AS "createdAt"
           FROM sahwa_program_teams WHERE tournament_id = ANY($1::uuid[]) ORDER BY created_at ASC`,
          [ids],
        ),
        query(
          `SELECT m.id, m.tournament_id AS "tournamentId", m.round_label AS "roundLabel",
             m.home_team_id AS "homeTeamId", ht.team_name AS "homeTeamName", ht.university AS "homeUniversity",
             m.away_team_id AS "awayTeamId", at.team_name AS "awayTeamName", at.university AS "awayUniversity",
             m.match_at AS "matchAt", m.location, m.home_score AS "homeScore", m.away_score AS "awayScore",
             m.status, m.winner_bonus_points AS "winnerBonusPoints",
             m.approved_by AS "approvedBy", m.approved_at AS "approvedAt"
           FROM sahwa_program_matches m
           LEFT JOIN sahwa_program_teams ht ON ht.id=m.home_team_id
           LEFT JOIN sahwa_program_teams at ON at.id=m.away_team_id
           WHERE m.tournament_id = ANY($1::uuid[])
           ORDER BY COALESCE(m.match_at, m.created_at) ASC`,
          [ids],
        ),
      ]);
      return tournaments.map((t) => ({
        ...t,
        teams: teams.filter((tm) => tm.tournamentId === t.id),
        matches: matches.filter((mt) => mt.tournamentId === t.id),
      }));
    },
    async saveTournament(programId, seasonId, data) {
      if (data.id) {
        return one(
          `UPDATE sahwa_program_tournaments SET title=$2, sport=$3, division=$4, format=$5, status=$6
           WHERE id=$1 AND season_id=$7 RETURNING id, title`,
          [data.id, data.title, data.sport || "football", data.division || "youth", data.format || "league", data.status || "open", seasonId],
        );
      }
      return one(
        `INSERT INTO sahwa_program_tournaments(id, program_id, season_id, title, sport, division, format, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, title`,
        [randomUUID(), programId, seasonId, data.title, data.sport || "football", data.division || "youth", data.format || "league", data.status || "open"],
      );
    },
    async registerTeam(tournamentId, data) {
      const players = Array.isArray(data.players)
        ? data.players.map((p) => String(p).trim()).filter(Boolean).slice(0, 25)
        : [];
      return one(
        `INSERT INTO sahwa_program_teams(id, tournament_id, university, team_name, representative_name, representative_account_id, players, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)
         RETURNING id, team_name AS "teamName", university, status`,
        [
          randomUUID(),
          tournamentId,
          data.university,
          data.teamName,
          data.representativeName || "",
          data.representativeAccountId || null,
          JSON.stringify(players),
          data.status || "registered",
        ],
      );
    },
    async saveMatch(tournamentId, data) {
      if (data.id) {
        return one(
          `UPDATE sahwa_program_matches
           SET round_label=$2, home_team_id=$3, away_team_id=$4, match_at=$5, location=$6,
               home_score=$7, away_score=$8, status=$9, winner_bonus_points=$10
           WHERE id=$1 AND tournament_id=$11 RETURNING id`,
          [
            data.id,
            data.roundLabel || "الجولة الأولى",
            data.homeTeamId || null,
            data.awayTeamId || null,
            data.matchAt || null,
            data.location || "",
            data.homeScore ?? null,
            data.awayScore ?? null,
            data.status || "scheduled",
            Number(data.winnerBonusPoints ?? 0),
            tournamentId,
          ],
        );
      }
      return one(
        `INSERT INTO sahwa_program_matches(id, tournament_id, round_label, home_team_id, away_team_id, match_at, location, home_score, away_score, status, winner_bonus_points)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [
          randomUUID(),
          tournamentId,
          data.roundLabel || "الجولة الأولى",
          data.homeTeamId || null,
          data.awayTeamId || null,
          data.matchAt || null,
          data.location || "",
          data.homeScore ?? null,
          data.awayScore ?? null,
          data.status || "scheduled",
          Number(data.winnerBonusPoints ?? 0),
        ],
      );
    },

    // Community Impact Projects
    async listCommunityProjects(seasonId, { publicOnly = false } = {}) {
      const where = publicOnly ? "AND is_public = true AND status = 'approved'" : "";
      return query(
        `SELECT id, university, title, problem_description AS "problemDescription",
           proposed_solution AS "proposedSolution", objectives, progress_notes AS "progressNotes",
           evidence_url AS "evidenceUrl", status, approved_points AS "approvedPoints",
           is_public AS "isPublic", reviewed_by AS "reviewedBy", created_at AS "createdAt", updated_at AS "updatedAt"
         FROM sahwa_program_community_projects
         WHERE season_id=$1 ${where}
         ORDER BY created_at DESC`,
        [seasonId],
      );
    },
    async createCommunityProject(programId, seasonId, data) {
      return one(
        `INSERT INTO sahwa_program_community_projects(
           id, program_id, season_id, university, title, problem_description,
           proposed_solution, objectives, progress_notes, evidence_url, submitted_by_account_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING id, title, university, status`,
        [
          randomUUID(),
          programId,
          seasonId,
          data.university,
          data.title,
          data.problemDescription || "",
          data.proposedSolution || "",
          data.objectives || "",
          data.progressNotes || "",
          data.evidenceUrl || "",
          data.submittedByAccountId || null,
        ],
      );
    },

    // Points Ledger & Aggregate Stats
    async listPointsLedger(seasonId, { university = "", sourceType = "", participantId = "", limit = 150 } = {}) {
      return query(
        `SELECT l.id, l.participant_id AS "participantId",
           COALESCE(v.full_name, c.display_name, '') AS "participantName",
           l.university, l.scope, l.source_type AS "sourceType", l.source_id AS "sourceId",
           l.points, l.activity_date::text AS "activityDate", l.reason, l.created_by AS "createdBy",
           l.reversed_of_id AS "reversedOfId", l.reversed_at AS "reversedAt", l.created_at AS "createdAt"
         FROM sahwa_program_points_ledger l
         LEFT JOIN sahwa_program_participants pt ON pt.id=l.participant_id
         LEFT JOIN sahwa_accounts c ON c.id=pt.account_id
         LEFT JOIN sahwa_volunteers v ON v.id=c.volunteer_id
         WHERE l.season_id=$1
           AND ($2::text = '' OR l.university = $2)
           AND ($3::text = '' OR l.source_type = $3)
           AND ($4::uuid IS NULL OR l.participant_id = $4)
         ORDER BY l.created_at DESC
         LIMIT $5`,
        [seasonId, university || "", sourceType || "", participantId || null, Math.min(Number(limit) || 150, 500)],
      );
    },
    async seasonOverviewStats(seasonId, today) {
      const [participants, ledger, challenges, quizzes] = await Promise.all([
        one(
          `SELECT COUNT(*)::int AS "totalParticipants",
             COUNT(*) FILTER (WHERE active_days > 0)::int AS "activeParticipants",
             COUNT(*) FILTER (WHERE last_active_date = $2)::int AS "todayActiveParticipants",
             COUNT(DISTINCT university)::int AS "participatingUniversities",
             COALESCE(SUM(completed_tasks_count), 0)::int AS "completedTasks",
             COALESCE(SUM(completed_puzzles_count), 0)::int AS "completedPuzzles"
           FROM sahwa_program_participants WHERE season_id=$1`,
          [seasonId, today],
        ),
        one(
          `SELECT COALESCE(SUM(points), 0)::int AS "totalPoints",
             COALESCE(SUM(CASE WHEN scope='participant' THEN points ELSE 0 END), 0)::int AS "participantPoints",
             COALESCE(SUM(CASE WHEN scope='university' THEN points ELSE 0 END), 0)::int AS "universityDirectPoints"
           FROM sahwa_program_points_ledger WHERE season_id=$1`,
          [seasonId],
        ),
        one(
          `SELECT COUNT(*)::int AS "completedChallenges"
           FROM sahwa_program_challenge_completions cc
           JOIN sahwa_program_challenges ch ON ch.id=cc.challenge_id
           WHERE ch.season_id=$1`,
          [seasonId],
        ),
        one(
          `SELECT COUNT(*)::int AS "quizAttempts"
           FROM sahwa_program_quiz_attempts qa
           JOIN sahwa_program_quizzes q ON q.id=qa.quiz_id
           WHERE q.season_id=$1`,
          [seasonId],
        ),
      ]);
      return {
        totalParticipants: participants?.totalParticipants || 0,
        activeParticipants: participants?.activeParticipants || 0,
        todayActiveParticipants: participants?.todayActiveParticipants || 0,
        participatingUniversities: participants?.participatingUniversities || 0,
        completedTasks: participants?.completedTasks || 0,
        completedPuzzles: participants?.completedPuzzles || 0,
        totalPoints: ledger?.totalPoints || 0,
        participantPoints: ledger?.participantPoints || 0,
        universityDirectPoints: ledger?.universityDirectPoints || 0,
        completedChallenges: challenges?.completedChallenges || 0,
        quizAttempts: quizzes?.quizAttempts || 0,
      };
    },
  };
}

export const programStore = createProgramStore();
