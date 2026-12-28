# Sahwa Platform — Public Accounts, Ramadan Program & Administration MVP

## 1. Technical Architecture Overview

This expansion extends the existing Next.js + PostgreSQL (`sahwa`) platform without replacing its visual identity, volunteer database, session infrastructure, or internal workspace.

### Unified Identity Model (`db/migrations/024-public-accounts.sql`)
- All users (public students, volunteers, and platform owners) share a single permanent UUID identity in `sahwa_accounts.id`.
- `account_type` distinguishes `'student'`, `'volunteer'`, and `'owner'`.
- Public student accounts hold `volunteer_id = NULL`, `account_type = 'student'`, and receive **zero** internal team/admin permissions (`buildPermissions()` explicitly returns `{ allow: [], deny: [] }`).
- Existing volunteer records (`sahwa_volunteers`) remain untouched. Administrators can link a public student account to an unlinked volunteer record via `POST /api/admin/programs { action: "link-student-volunteer" }` without changing the user's permanent ID, credentials, or program history.
- Authentication tokens for email verification, secure email change, and verified-email password reset are stored as SHA-256 hashes in `sahwa_auth_tokens` with single-use `used_at` enforcement and expiration timestamps.
- International phone numbers are normalized to E.164 (`server/programs/phone.js`) with a unique partial index (`sahwa_accounts_phone_e164_unique`).

### Modular Program & Competition Architecture (`db/migrations/025-programs-ramadan-mvp.sql`)
- Every program (`sahwa_programs`) has configurable `slug`, `name`, `status` (`draft | coming_soon | active | completed | archived | hidden`), dates, timezone (`Europe/Istanbul` default), independent backend-enforced visibility flags (`is_public`, `show_on_home`, `show_in_nav`, `registration_open`, `submissions_open`, `rankings_visible`), and feature flags (`tasks`, `puzzles`, `streaks`, `challenges`, `quizzes`, `series`, `football`, `communityProjects`).
- All participation, content, and scoring entities are scoped to `program_id` + `season_id` (`sahwa_program_seasons`).
- Hiding or archiving a program blocks public visibility while preserving 100% of participant accounts, task completions, puzzles, and ledger history.

### Auditable Points & Concurrency-Safe Competition Engine (`server/programs/engine.js`)
- **Double-entry immutable ledger (`sahwa_program_points_ledger`)**:
  - Client-submitted point values are never trusted; all points are derived from server records.
  - Task completions enforce `UNIQUE (participant_id, task_id, completion_date)` using `ON CONFLICT DO NOTHING` so concurrent duplicate requests never generate duplicate points.
  - Clear separation between `scope = 'participant'` (individual + university points) and `scope = 'university'` (direct university awards such as football match wins or community impact projects, which never inflate individual student scores).
  - Administrative adjustments and reversals require a mandatory reason, append immutable adjustment/reversal entries, and log to `sahwa_audit_log`.
- **University Rankings**: Derived directly from `SUM(points)` on `sahwa_program_points_ledger` across `today`, `week` (last 7 Istanbul calendar days), and `season`.

---

## 2. Reusable API Reference (Web & Future React Native / Expo Mobile Apps)

All API endpoints live under `/api/*` and accept **either** HttpOnly session cookies (web) **or** `Authorization: Bearer <accessToken>` headers (native iOS/Android apps). Passing `clientMode: "token"` to login or registration returns `{ accessToken, expiresIn }` alongside the session user object.

| Endpoint | Methods | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/auth` | `GET`, `POST`, `DELETE` | Public / Any | Check session, unified sign-in (email, E.164 phone, or username), sign out |
| `/api/auth/register` | `GET`, `POST` | Public | Fetch available universities/genders; create public student account (+ optional university request) |
| `/api/auth/verify` | `POST` | Public / Any | Confirm email verification or email change token; resend verification (`action: "resend"`) |
| `/api/auth/password-reset` | `POST` | Public | Anti-enumeration password reset request (`action: "request"`) and confirmation (`action: "confirm"`) |
| `/api/student/account` | `GET`, `PUT`, `POST` | Any Signed-In | Fetch account + program participations; update profile; change password; request email change; request account deletion |
| `/api/programs` | `GET` | Public | List public/nav/homepage-visible programs (`?nav=1`, `?home=1`) |
| `/api/programs/[slug]` | `GET`, `POST` | Public (GET) / Signed-In (POST) | Fetch public landing page, real stats, rankings, and (if authenticated) participant state; POST actions: `join`, `complete-task`, `submit-quiz`, `complete-episode`, `update-share-prefs`, `register-team`, `submit-community-project` |
| `/api/admin/programs` | `GET`, `POST` | Program Admins (`programs.*`) | Overview metrics, student management & volunteer linking, visibility settings, content CRUD, football & community competitions, audited points ledger & reversals |

### Mobile App Readiness Notes
- All business logic resides in `server/programs/engine.js` and `server/programs/store.js`, completely independent of Next.js UI components.
- `server/auth.js` supports stateless `Authorization: Bearer <token>` headers backed by the same `sahwa_account_sessions` table and `session_version` revocation checks (so password resets or account suspensions immediately revoke mobile tokens too).
- Program availability, visibility, and feature flags are server-controlled via `/api/programs` and `/api/programs/[slug]`.

---

## 3. Documented Development Defaults & Unresolved Product Decisions

The following defaults are implemented as **configurable** settings in the database/admin UI and should be reviewed by Sahwa leadership before production launch:

1. **Final Program Branding & Slug**: Defaults to `slug = "ramadan"`, title `"برنامج صحوة الرمضاني"`. Both can be edited in `/team/programs` -> *إعدادات الظهور*.
2. **Final Task List & Point Values**: Migration `025` seeds the 4 category shells only (no hardcoded production tasks). Sample tasks exist only in `scripts/seed-ramadan-demo.mjs` and are clearly labeled `[تجريبي]`. Default task point value is `1`.
3. **Puzzle Artwork & Completion Behavior**: Uses neutral Sahwa geometric pattern placeholders (`image_url = ""`) and defaults to `completion_behavior = "loop"` when a student finishes all active puzzles. Admins can upload artwork URLs and adjust piece counts (`4..36`) or switch to `"stop"`.
4. **Leaderboard Tie-Breaking**: Currently defaults to `totalPoints DESC`, then `participantCount DESC`, then alphabetical Arabic university name.
5. **Streak Milestones**: Defaults to a single example milestone (`7 days -> +10 bonus points`) stored in `sahwa_programs.config.streakMilestones`.
6. **Transactional Email Delivery (SMTP / Resend)**: Token generation, hashing, expiration, and consumption are fully implemented in `sahwa_auth_tokens`. Connecting a production email provider (Resend / Postmark / SES) to send verification and password-reset links is the remaining infrastructure step before enabling public production registration.
7. **Football & Community Project Scoring Rules**: Match winner bonus points and community project points are configurable per match/project during administrative approval; final tournament brackets, female sports division schedule, and evaluation rubrics await Sahwa committee approval.
