import { randomUUID } from "node:crypto";
import { getSql } from "../db.js";
import { TeamError } from "../team-data.js";

const PERSON = `v.id, v.full_name AS "fullName", v.university, v.major, v.study_year AS "studyYear", COALESCE(v.birth_date::text,'') AS "birthDate", COALESCE(v.joined_on::text,'') AS "joinedOn", v.gender, v.team, v.responsibility, v.role_id AS "roleId", v.phone, v.status, v.revision, v.membership_level AS "membershipLevel", v.is_test AS "isTest", v.archived_at AS "archivedAt"`;
const ASSIGNMENT = `a.id, a.volunteer_id AS "volunteerId", a.role_id AS "roleId", a.university, a.sector, COALESCE(a.starts_on::text,'') AS "startsOn", COALESCE(a.ends_on::text,'') AS "endsOn", a.status, a.source, a.assigned_by AS "assignedBy", a.ended_by AS "endedBy", a.notes, a.end_reason AS "endReason", a.created_at AS "createdAt"`;
const ACCOUNT = `c.id AS "accountId", c.username, c.email AS "accountEmail", c.status AS "accountStatus", c.must_change_password AS "mustChangePassword", c.temporary_expires_at AS "temporaryExpiresAt", c.last_login_at AS "lastLoginAt", c.last_reset_at AS "lastResetAt", c.created_at AS "accountCreatedAt", c.is_super_admin AS "isSuperAdmin"`;
const POST = `p.id, p.kind, p.title, p.body, p.skills, p.link, COALESCE(p.happens_on::text,'') AS "happensOn", p.audience_university AS "audienceUniversity", p.audience_sector AS "audienceSector", p.audience_team AS "audienceTeam", p.author_label AS "authorLabel", p.author_volunteer AS "authorVolunteer", p.revision, p.created_at AS "createdAt"`;
const FORM = `f.id, f.slug, f.title, f.description, f.fields, f.routing, f.audience, f.active, f.confidential, f.sort_order AS "sortOrder", f.revision, f.form_type AS "formType", f.status, f.logo_url AS "logoUrl", f.success_message AS "successMessage", f.opens_at AS "opensAt", f.closes_at AS "closesAt", f.is_template AS "isTemplate", f.template_category AS "templateCategory", f.response_viewers AS "responseViewers", f.privacy_notice AS "privacyNotice", f.created_at AS "createdAt"`;
const SUBMISSION = `s.id, s.form_id AS "formId", s.form_snapshot AS "form", s.answers, s.route_targets AS "routeTargets", s.route_role AS "routeRole", s.route_university AS "routeUniversity", s.route_sector AS "routeSector", s.status, s.application_status AS "applicationStatus", s.is_public AS "isPublic", s.response, s.responded_by AS "respondedBy", s.revision, s.created_at AS "createdAt", s.submitter_volunteer AS "submitterId"`;
const PROFILE = `pr.volunteer_id AS "volunteerId", pr.handle, pr.display_name AS "displayName", pr.bio, pr.work, pr.skills, pr.participation, pr.links, pr.directory_fields AS "directoryFields", pr.public_fields AS "publicFields", pr.is_public AS "isPublic"`;

const conflict = () => new TeamError("تم تعديل السجل من جهاز آخر، أو لم يعد موجودًا. حدّث الصفحة وحاول مجددًا.", 409, "CONFLICT");

export function createPlatformStore(getClient = getSql) {
  const query = (statement, params = []) => getClient().query(statement, params);
  const one = async (statement, params) => (await query(statement, params))[0];

  return {
    // Sessions and accounts
    async sessionAccount(hash) {
      return one(
        `SELECT c.id AS "accountId", c.username, c.email, c.is_owner AS "isOwner", c.is_super_admin AS "isSuperAdmin",
           c.account_type AS "accountType", c.phone_e164 AS "phoneE164", c.email_verified_at AS "emailVerifiedAt",
           c.pending_email AS "pendingEmail", c.university AS "studentUniversity", c.gender AS "studentGender",
           c.marketing_consent AS "marketingConsent", c.deletion_requested_at AS "deletionRequestedAt", c.is_demo AS "isDemo",
           c.display_name AS "displayName", c.status AS "accountStatus", c.must_change_password AS "mustChangePassword",
           s.preview_volunteer_id AS "previewVolunteerId", s.preview_expires_at AS "previewExpiresAt", (s.preview_expires_at > now()) AS "previewValid", ${PERSON}
         FROM sahwa_account_sessions s JOIN sahwa_accounts c ON c.id=s.account_id LEFT JOIN sahwa_volunteers v ON v.id=c.volunteer_id
         WHERE s.token_hash=$1 AND s.expires_at>now() AND s.session_version=c.session_version`,
        [hash],
      );
    },
    async previewAccounts() {
      return query(`SELECT v.id, v.full_name AS "fullName", v.university, v.status, c.username
        FROM sahwa_accounts c JOIN sahwa_volunteers v ON v.id=c.volunteer_id
        WHERE c.status='active' AND NOT c.is_owner AND NOT c.must_change_password AND v.archived_at IS NULL AND NOT v.is_test
        ORDER BY v.full_name,v.id`);
    },
    async previewAccount(volunteerId) {
      return one(`SELECT c.id AS "accountId", c.username, c.email, c.status AS "accountStatus", c.must_change_password AS "mustChangePassword", ${PERSON}
        FROM sahwa_accounts c JOIN sahwa_volunteers v ON v.id=c.volunteer_id
        WHERE v.id=$1 AND c.status='active' AND NOT c.is_owner AND NOT c.must_change_password AND v.archived_at IS NULL AND NOT v.is_test`,[volunteerId]);
    },
    async startPreview(hash, volunteerId) {
      const result = await query(`WITH changed AS (
        UPDATE sahwa_account_sessions s SET preview_volunteer_id=$2, preview_expires_at=now()+interval '30 minutes'
        FROM sahwa_accounts owner WHERE s.token_hash=$1 AND owner.id=s.account_id AND owner.is_owner
          AND owner.status='active' AND NOT owner.must_change_password AND s.session_version=owner.session_version AND s.expires_at>now()
          AND s.preview_volunteer_id IS NULL
          AND EXISTS(SELECT 1 FROM sahwa_accounts c JOIN sahwa_volunteers v ON v.id=c.volunteer_id
            WHERE v.id=$2 AND c.status='active' AND NOT c.is_owner AND NOT c.must_change_password AND v.archived_at IS NULL AND NOT v.is_test)
        RETURNING owner.display_name, owner.username, s.preview_volunteer_id
      ), logged AS (
        INSERT INTO sahwa_audit_log(id,actor,action,target_volunteer,details,is_test)
        SELECT $3,LEFT(display_name||' ('||username||')',160),'account.preview-start',preview_volunteer_id,'{"mode":"read-only","minutes":30}'::jsonb,false FROM changed RETURNING id
      ) SELECT preview_volunteer_id FROM changed`,[hash,volunteerId,randomUUID()]);
      return result.length>0;
    },
    async endPreview(hash) {
      const result = await query(`WITH previous AS (
        SELECT s.token_hash,s.preview_volunteer_id,c.display_name,c.username FROM sahwa_account_sessions s JOIN sahwa_accounts c ON c.id=s.account_id
        WHERE s.token_hash=$1 AND c.is_owner AND c.status='active' AND NOT c.must_change_password AND s.session_version=c.session_version
          AND s.expires_at>now() AND s.preview_volunteer_id IS NOT NULL FOR UPDATE OF s
      ), changed AS (
        UPDATE sahwa_account_sessions s SET preview_volunteer_id=NULL,preview_expires_at=NULL FROM previous p
        WHERE s.token_hash=p.token_hash RETURNING p.preview_volunteer_id,p.display_name,p.username
      ), logged AS (
        INSERT INTO sahwa_audit_log(id,actor,action,target_volunteer,details,is_test)
        SELECT $2,LEFT(display_name||' ('||username||')',160),'account.preview-end',preview_volunteer_id,'{}'::jsonb,false FROM changed RETURNING id
      ) SELECT preview_volunteer_id FROM changed`,[hash,randomUUID()]);
      return result.length>0;
    },
    async saveAccountSession(hash, accountId, expires) {
      const sql = getClient();
      await sql.transaction([
        sql.query("DELETE FROM sahwa_account_sessions WHERE expires_at<=now()"),
        sql.query("INSERT INTO sahwa_account_sessions(token_hash,account_id,session_version,expires_at) SELECT $1,id,session_version,$3 FROM sahwa_accounts WHERE id=$2", [hash, accountId, expires]),
        sql.query("UPDATE sahwa_accounts SET last_login_at=now() WHERE id=$1", [accountId]),
      ]);
    },
    async deleteAccountSession(hash) {
      await query("DELETE FROM sahwa_account_sessions WHERE token_hash=$1", [hash]);
    },
    // Login by e-mail, normalized E.164 phone number, or username.
    async accountForLogin(identifier) {
      return one(
        `SELECT c.id AS "accountId", c.password_hash AS "passwordHash", c.status AS "accountStatus",
           c.temporary_expires_at AS "temporaryExpiresAt", c.must_change_password AS "mustChangePassword",
           c.is_owner AS "isOwner", c.account_type AS "accountType", c.email, c.email_verified_at AS "emailVerifiedAt",
           v.archived_at AS "archivedAt"
         FROM sahwa_accounts c LEFT JOIN sahwa_volunteers v ON v.id=c.volunteer_id
         WHERE (c.username=$1 OR c.email=$1 OR c.phone_e164=$1)
           AND (c.is_owner OR c.account_type='student' OR v.id IS NOT NULL)`,
        [identifier],
      );
    },
    async accountByEmail(email) {
      return one(
        `SELECT c.id AS "accountId", c.email, c.email_verified_at AS "emailVerifiedAt", c.status AS "accountStatus",
           c.account_type AS "accountType", c.display_name AS "displayName"
         FROM sahwa_accounts c WHERE c.email=$1`,
        [email],
      );
    },
    async emailTaken(email, excludeAccountId = null) {
      return Boolean(
        await one(
          "SELECT 1 AS x FROM sahwa_accounts WHERE email=$1 AND ($2::uuid IS NULL OR id<>$2)",
          [email, excludeAccountId],
        ),
      );
    },
    async phoneTaken(phoneE164, excludeAccountId = null) {
      return Boolean(
        await one(
          "SELECT 1 AS x FROM sahwa_accounts WHERE phone_e164=$1 AND ($2::uuid IS NULL OR id<>$2)",
          [phoneE164, excludeAccountId],
        ),
      );
    },
    async accountPasswordHash(accountId) {
      return (await one("SELECT password_hash AS hash FROM sahwa_accounts WHERE id=$1", [accountId]))?.hash;
    },
    async usernameTaken(username) {
      return Boolean(await one("SELECT 1 AS x FROM sahwa_accounts WHERE username=$1", [username]));
    },
    async accountForVolunteer(volunteerId) {
      return one(`SELECT ${ACCOUNT}, c.volunteer_id AS "volunteerId" FROM sahwa_accounts c WHERE c.volunteer_id=$1`, [volunteerId]);
    },
    async createAccount({ volunteerId, username, email = null, passwordHash, mustChange, expiresAt, createdBy }) {
      return one(
        `INSERT INTO sahwa_accounts(id,volunteer_id,username,email,password_hash,must_change_password,temporary_expires_at,created_by,last_reset_at,account_type,email_verified_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),'volunteer',$9) ON CONFLICT DO NOTHING RETURNING id`,
        [randomUUID(), volunteerId, username, email, passwordHash, mustChange, expiresAt, createdBy, email ? new Date().toISOString() : null],
      );
    },
    async createStudentAccount({ fullName, username, email, phoneE164, university, gender, passwordHash, marketingConsent = false, emailVerified = false, isDemo = false }) {
      return one(
        `INSERT INTO sahwa_accounts(
           id, volunteer_id, username, email, phone_e164, display_name, university, gender,
           password_hash, must_change_password, status, account_type, marketing_consent,
           email_verified_at, created_by, is_demo
         ) VALUES ($1,NULL,$2,$3,$4,$5,$6,$7,$8,false,'active','student',$9,$10,'self-register',$11)
         RETURNING id`,
        [randomUUID(), username, email, phoneE164, fullName, university, gender, passwordHash, Boolean(marketingConsent), emailVerified ? new Date().toISOString() : null, Boolean(isDemo)],
      );
    },
    async updateStudentAccount(accountId, { fullName, phoneE164, university, gender, marketingConsent }) {
      const rows = await query(
        `UPDATE sahwa_accounts
         SET display_name=$2, phone_e164=$3, university=$4, gender=$5, marketing_consent=$6, updated_at=now()
         WHERE id=$1 RETURNING id, display_name AS "fullName", phone_e164 AS "phoneE164", university, gender, marketing_consent AS "marketingConsent"`,
        [accountId, fullName, phoneE164, university, gender, Boolean(marketingConsent)],
      );
      if (!rows.length) throw conflict();
      return rows[0];
    },
    async setPendingEmail(accountId, pendingEmail) {
      await query("UPDATE sahwa_accounts SET pending_email=$2, updated_at=now() WHERE id=$1", [accountId, pendingEmail]);
    },
    async markEmailVerified(accountId) {
      await query("UPDATE sahwa_accounts SET email_verified_at=COALESCE(email_verified_at, now()), updated_at=now() WHERE id=$1", [accountId]);
    },
    async applyEmailChange(accountId, newEmail) {
      await query("UPDATE sahwa_accounts SET email=$2, pending_email=NULL, email_verified_at=now(), updated_at=now() WHERE id=$1", [accountId, newEmail]);
    },
    async requestAccountDeletion(accountId) {
      await query("UPDATE sahwa_accounts SET deletion_requested_at=COALESCE(deletion_requested_at, now()), updated_at=now() WHERE id=$1", [accountId]);
    },
    async linkAccountToVolunteer(accountId, volunteerId) {
      const rows = await query(
        `UPDATE sahwa_accounts SET volunteer_id=$2, account_type='volunteer', updated_at=now()
         WHERE id=$1 AND volunteer_id IS NULL AND NOT is_owner RETURNING id`,
        [accountId, volunteerId],
      );
      if (!rows.length) throw new TeamError("تعذر ربط الحساب. ربما مرتبط بالفعل بمتطوع آخر.", 409);
    },
    async createAuthToken({ tokenHash: hash, accountId, purpose, targetEmail = null, expiresAt }) {
      await query(
        `INSERT INTO sahwa_auth_tokens(token_hash, account_id, purpose, target_email, expires_at)
         VALUES ($1,$2,$3,$4,$5)`,
        [hash, accountId, purpose, targetEmail, expiresAt],
      );
    },
    async consumeAuthToken(hash, purpose) {
      return one(
        `UPDATE sahwa_auth_tokens SET used_at=now()
         WHERE token_hash=$1 AND purpose=$2 AND used_at IS NULL AND expires_at>now()
         RETURNING account_id AS "accountId", target_email AS "targetEmail"`,
        [hash, purpose],
      );
    },
    async createUniversityRequest({ universityName, city = "", accountId = null, requesterEmail = "" }) {
      return (
        await one(
          `INSERT INTO sahwa_university_requests(id, university_name, city, requester_account_id, requester_email)
           VALUES ($1,$2,$3,$4,$5) RETURNING id`,
          [randomUUID(), universityName, city, accountId, requesterEmail],
        )
      ).id;
    },
    async listUniversityRequests() {
      return query(
        `SELECT id, university_name AS "universityName", city, requester_email AS "requesterEmail", status, reviewed_by AS "reviewedBy", created_at AS "createdAt"
         FROM sahwa_university_requests ORDER BY created_at DESC LIMIT 100`,
      );
    },
    async listStudentAccounts({ includeDemo = false } = {}) {
      return query(
        `SELECT c.id AS "accountId", c.username, c.email, c.phone_e164 AS "phoneE164",
           COALESCE(v.full_name, c.display_name) AS "fullName",
           CASE WHEN c.volunteer_id IS NOT NULL THEN v.university ELSE c.university END AS university,
           CASE WHEN c.volunteer_id IS NOT NULL THEN v.gender ELSE c.gender END AS gender,
           c.account_type AS "accountType", c.volunteer_id AS "volunteerId",
           c.status AS "accountStatus", c.email_verified_at AS "emailVerifiedAt",
           c.deletion_requested_at AS "deletionRequestedAt", c.created_at AS "createdAt", c.last_login_at AS "lastLoginAt",
           c.is_demo AS "isDemo"
         FROM sahwa_accounts c LEFT JOIN sahwa_volunteers v ON v.id=c.volunteer_id
         WHERE NOT c.is_owner AND ($1::boolean OR NOT c.is_demo)
         ORDER BY c.created_at DESC`,
        [includeDemo],
      );
    },
    async resetAccount(accountId, passwordHash, expiresAt, mustChange = true) {
      await query(
        `UPDATE sahwa_accounts SET password_hash=$2, must_change_password=$4, temporary_expires_at=$3, last_reset_at=now(), session_version=session_version+1, updated_at=now() WHERE id=$1`,
        [accountId, passwordHash, expiresAt, mustChange],
      );
    },
    async setAccountStatus(accountId, status) {
      await query(`UPDATE sahwa_accounts SET status=$2, session_version=session_version+1, updated_at=now() WHERE id=$1`, [accountId, status]);
    },
    async changePassword(accountId, passwordHash) {
      const sql = getClient();
      await sql.transaction([
        sql.query(
          `UPDATE sahwa_accounts SET password_hash=$2, must_change_password=false, temporary_expires_at=NULL, password_changed_at=now(), session_version=session_version+1, updated_at=now() WHERE id=$1`,
          [accountId, passwordHash],
        ),
      ]);
    },
    async updateOwnerDisplayName(accountId, displayName) {
      await query(`UPDATE sahwa_accounts SET display_name=$2, updated_at=now() WHERE id=$1 AND is_owner=true`, [accountId, displayName]);
    },

    // People and assignments
    async person(id) {
      return one(`SELECT ${PERSON} FROM sahwa_volunteers v WHERE v.id=$1`, [id]);
    },
    async people(isTest, { includeArchived = false } = {}) {
      return query(
        `SELECT ${PERSON}, ${ACCOUNT} FROM sahwa_volunteers v LEFT JOIN sahwa_accounts c ON c.volunteer_id=v.id
         WHERE v.is_test=$1 ${includeArchived ? "" : "AND v.archived_at IS NULL"} ORDER BY v.full_name, v.id`,
        [isTest],
      );
    },
    async assignments(isTest, { includeEnded = false, includeScheduled = false } = {}) {
      return query(
        `SELECT ${ASSIGNMENT} FROM sahwa_role_assignments a JOIN sahwa_volunteers v ON v.id=a.volunteer_id
         WHERE v.is_test=$1 AND v.archived_at IS NULL ${includeEnded ? "" : `AND a.status='active' ${includeScheduled ? "" : "AND (a.starts_on IS NULL OR a.starts_on<=CURRENT_DATE)"} AND (a.ends_on IS NULL OR a.ends_on>=CURRENT_DATE)`} ORDER BY a.created_at`,
        [isTest],
      );
    },
    async assignmentsOf(volunteerId, { includeEnded = false, includeScheduled = false } = {}) {
      return query(
        `SELECT ${ASSIGNMENT} FROM sahwa_role_assignments a WHERE a.volunteer_id=$1 ${includeEnded ? "" : "AND a.status='active' AND ($2::boolean OR a.starts_on IS NULL OR a.starts_on<=CURRENT_DATE) AND (a.ends_on IS NULL OR a.ends_on>=CURRENT_DATE)"} ORDER BY a.status, a.created_at`,
        includeEnded ? [volunteerId] : [volunteerId, includeScheduled],
      );
    },
    async assignment(id) {
      return one(`SELECT ${ASSIGNMENT} FROM sahwa_role_assignments a WHERE a.id=$1`, [id]);
    },
    async addAssignment({ volunteerId, roleId, university, sector, startsOn, assignedBy, source = "manual" }) {
      const rows = await query(
        `INSERT INTO sahwa_role_assignments(id,volunteer_id,role_id,university,sector,starts_on,assigned_by,source) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id`,
        [randomUUID(), volunteerId, roleId, university, sector, startsOn || null, assignedBy, source],
      );
      if (!rows.length) throw new TeamError("هذا الدور مسند بالفعل لهذا الشخص في النطاق نفسه.", 409, "DUPLICATE_ASSIGNMENT");
      return rows[0].id;
    },
    async replaceAssignment(oldId, next) {
      const id = randomUUID();
      const rows = await query(`WITH ended AS (
        UPDATE sahwa_role_assignments SET status='ended',ends_on=CURRENT_DATE,ended_at=now(),ended_by=$7
        WHERE id=$1 AND volunteer_id=$3 AND status='active' RETURNING volunteer_id)
        INSERT INTO sahwa_role_assignments(id,volunteer_id,role_id,university,sector,assigned_by,starts_on,source)
        SELECT $2,volunteer_id,$4,$5,$6,$7,$8,$9 FROM ended RETURNING id`,
        [oldId,id,next.volunteerId,next.roleId,next.university,next.sector,next.assignedBy,next.startsOn || null,next.source]);
      if (!rows.length) throw conflict();
      return id;
    },
    async endAssignment(id, endedBy, endReason = "") {
      const rows = await query(
        `UPDATE sahwa_role_assignments SET status='ended', ended_at=now(), ends_on=COALESCE(ends_on, CURRENT_DATE), ended_by=$2, end_reason=CASE WHEN $3<>'' THEN $3 ELSE end_reason END WHERE id=$1 AND status='active' RETURNING id`,
        [id, endedBy, endReason],
      );
      if (!rows.length) throw conflict();
    },
    async updateAssignmentHistory(id, { startsOn, endsOn, notes, endReason }) {
      const rows = await query(
        `UPDATE sahwa_role_assignments SET starts_on=$2, ends_on=$3, notes=$4, end_reason=$5 WHERE id=$1 RETURNING id`,
        [id, startsOn || null, endsOn || null, notes || "", endReason || ""],
      );
      if (!rows.length) throw conflict();
    },
    async addHistoricalAssignment({ volunteerId, roleId, university, sector, startsOn, endsOn, notes, assignedBy, source = "manual" }) {
      const rows = await query(
        `INSERT INTO sahwa_role_assignments(id,volunteer_id,role_id,university,sector,starts_on,ends_on,status,notes,assigned_by,ended_by,ended_at,source)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'ended',$8,$9,$9,now(),$10) RETURNING id`,
        [randomUUID(), volunteerId, roleId, university || null, sector || null, startsOn || null, endsOn || null, notes || "", assignedBy, source],
      );
      return rows[0].id;
    },
    async setJoinedOn(volunteerId, joinedOn) {
      await query("UPDATE sahwa_volunteers SET joined_on=$2, revision=revision+1, updated_at=now() WHERE id=$1", [volunteerId, joinedOn || null]);
    },
    async setMembershipLevel(volunteerId, level) {
      await query("UPDATE sahwa_volunteers SET membership_level=$2, revision=revision+1, updated_at=now() WHERE id=$1", [volunteerId, level]);
    },
    async updateOwnPersonalInfo(volunteerId, data) {
      const rows = await query(
        `UPDATE sahwa_volunteers SET full_name=$2, birth_date=$3, phone=$4, major=$5, study_year=$6, revision=revision+1, updated_at=now()
         WHERE id=$1 AND archived_at IS NULL RETURNING ${PERSON.replace(/v\./g, "")}`,
        [volunteerId, data.fullName, data.birthDate || null, data.phone, data.major, data.studyYear],
      );
      if (!rows.length) throw conflict();
      return rows[0];
    },
    async archivePerson(id, revision) {
      const rows = await query("UPDATE sahwa_volunteers SET archived_at=now(), revision=revision+1, updated_at=now() WHERE id=$1 AND revision=$2 AND archived_at IS NULL RETURNING id", [id, revision]);
      if (!rows.length) throw conflict();
      await query("DELETE FROM sahwa_account_sessions WHERE account_id IN (SELECT id FROM sahwa_accounts WHERE volunteer_id=$1)", [id]);
    },
    async restorePerson(id) {
      const rows = await query("UPDATE sahwa_volunteers SET archived_at=NULL, revision=revision+1, updated_at=now() WHERE id=$1 AND archived_at IS NOT NULL RETURNING id", [id]);
      if (!rows.length) throw conflict();
    },
    async sameNamePeople(isTest, fullName) {
      return query(`SELECT ${PERSON} FROM sahwa_volunteers v WHERE v.is_test=$1 AND v.archived_at IS NULL AND lower(trim(v.full_name))=lower(trim($2))`, [isTest, fullName]);
    },

    // Grants
    async grantsOf(volunteerId) {
      return query(
        `SELECT id, permission, effect, scope_university AS university, scope_sector AS sector, scope_team AS team, reason, expires_at AS "expiresAt", granted_by AS "grantedBy", created_at AS "createdAt"
         FROM sahwa_permission_grants WHERE volunteer_id=$1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now()) ORDER BY created_at`,
        [volunteerId],
      );
    },
    async allGrants(isTest) {
      return query(
        `SELECT g.id, g.volunteer_id AS "volunteerId", v.full_name AS "fullName", g.permission, g.effect, g.scope_university AS university, g.scope_sector AS sector, g.scope_team AS team, g.reason, g.expires_at AS "expiresAt", g.granted_by AS "grantedBy", g.created_at AS "createdAt"
         FROM sahwa_permission_grants g JOIN sahwa_volunteers v ON v.id=g.volunteer_id
         WHERE v.is_test=$1 AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now()) ORDER BY g.created_at DESC`,
        [isTest],
      );
    },
    async grant(id) {
      return one(`SELECT id, volunteer_id AS "volunteerId", permission, effect, scope_university AS university, scope_sector AS sector, scope_team AS team, granted_by_volunteer AS "grantedByVolunteer" FROM sahwa_permission_grants WHERE id=$1 AND revoked_at IS NULL`, [id]);
    },
    async addGrant(g) {
      return (await one(
        `INSERT INTO sahwa_permission_grants(id,volunteer_id,permission,effect,scope_university,scope_sector,scope_team,reason,expires_at,granted_by,granted_by_volunteer) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [randomUUID(), g.volunteerId, g.permission, g.effect, g.university, g.sector, g.team, g.reason, g.expiresAt, g.grantedBy, g.grantedByVolunteer],
      )).id;
    },
    async revokeGrant(id, revokedBy) {
      const rows = await query("UPDATE sahwa_permission_grants SET revoked_at=now(), revoked_by=$2 WHERE id=$1 AND revoked_at IS NULL RETURNING id", [id, revokedBy]);
      if (!rows.length) throw conflict();
    },
    async revokeAllGrantsForVolunteer(volunteerId, revokedBy) {
      const rows = await query("UPDATE sahwa_permission_grants SET revoked_at=now(), revoked_by=$2 WHERE volunteer_id=$1 AND revoked_at IS NULL RETURNING id", [volunteerId, revokedBy]);
      return rows.length;
    },
    async setSuperAdmin(accountId, isSuperAdmin) {
      const rows = await query("UPDATE sahwa_accounts SET is_super_admin=$2, session_version=session_version+1, updated_at=now() WHERE id=$1 AND NOT is_owner RETURNING id", [accountId, Boolean(isSuperAdmin)]);
      if (!rows.length) throw conflict();
    },

    // Audit and settings
    async audit(entry) {
      await query(
        "INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,target_volunteer,details,is_test) VALUES ($1,$2,$3,$4,$5,$6,$7)",
        [randomUUID(), entry.actor, entry.actorVolunteer || null, entry.action, entry.target || null, JSON.stringify(entry.details || {}), Boolean(entry.isTest)],
      );
    },
    async auditLog(isTest, limit = 200) {
      return query(
        `SELECT l.id, l.actor, l.action, l.details, l.created_at AS "createdAt", v.full_name AS "targetName"
         FROM sahwa_audit_log l LEFT JOIN sahwa_volunteers v ON v.id=l.target_volunteer WHERE l.is_test=$1 ORDER BY l.created_at DESC LIMIT $2`,
        [isTest, limit],
      );
    },
    async setting(key, fallback) {
      const row = await one("SELECT value FROM sahwa_settings WHERE key=$1", [key]);
      return row ? row.value : fallback;
    },
    async setSetting(key, value, updatedBy) {
      await query(
        "INSERT INTO sahwa_settings(key,value,updated_by) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by, updated_at=now()",
        [key, JSON.stringify(value), updatedBy],
      );
    },

    // Community
    async posts(isTest) {
      return query(`SELECT ${POST} FROM sahwa_posts p WHERE p.is_test=$1 AND p.archived_at IS NULL ORDER BY p.created_at DESC`, [isTest]);
    },
    async post(id) {
      return one(`SELECT ${POST}, p.is_test AS "isTest" FROM sahwa_posts p WHERE p.id=$1 AND p.archived_at IS NULL`, [id]);
    },
    async createPost(p) {
      return (await one(
        `INSERT INTO sahwa_posts(id,kind,title,body,skills,link,happens_on,audience_university,audience_sector,author_label,author_volunteer,is_test,audience_team) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [randomUUID(), p.kind, p.title, p.body, p.skills, p.link, p.happensOn || null, p.audienceUniversity, p.audienceSector, p.authorLabel, p.authorVolunteer, p.isTest, p.audienceTeam || null],
      )).id;
    },
    async updatePost(id, revision, p) {
      const rows = await query(
        `UPDATE sahwa_posts SET kind=$3, title=$4, body=$5, link=$6, happens_on=$7, revision=revision+1, updated_at=now()
         WHERE id=$1 AND revision=$2 AND archived_at IS NULL RETURNING id`,
        [id, revision, p.kind, p.title, p.body, p.link, p.happensOn || null],
      );
      if (!rows.length) throw conflict();
    },
    async archivePost(id, revision) {
      const rows = await query("UPDATE sahwa_posts SET archived_at=now(), revision=revision+1 WHERE id=$1 AND revision=$2 AND archived_at IS NULL RETURNING id", [id, revision]);
      if (!rows.length) throw conflict();
    },
    async internalEvents(isTest) {
      return query(
        `SELECT e.id, e.title, COALESCE(e.event_date::text,'') AS "eventDate", e.university, e.sector, e.team, e.progress, e.audience, COALESCE(v.full_name,'') AS responsible
         FROM sahwa_events e LEFT JOIN sahwa_volunteers v ON v.id=e.responsible_id
         WHERE e.is_test=$1 AND (e.audience='internal' OR e.progress='completed') ORDER BY e.event_date DESC NULLS LAST`,
        [isTest],
      );
    },
    async eventsThisYear(isTest, year) {
      return (await one(
        "SELECT count(*)::int AS count FROM sahwa_events WHERE is_test=$1 AND event_date >= make_date($2,1,1) AND event_date <= CURRENT_DATE",
        [isTest, year],
      )).count;
    },

    // Forms
    async forms() {
      return query(`SELECT ${FORM} FROM sahwa_form_definitions f WHERE f.archived_at IS NULL ORDER BY f.sort_order, f.title`);
    },
    async form(id) {
      return one(`SELECT ${FORM} FROM sahwa_form_definitions f WHERE f.id=$1 AND f.archived_at IS NULL`, [id]);
    },
    async formBySlug(slug) {
      return one(`SELECT ${FORM} FROM sahwa_form_definitions f WHERE f.slug=$1 AND f.archived_at IS NULL`, [slug]);
    },
    async formResponseCounts(isTest = false) {
      const rows = await query(
        `SELECT form_id AS "formId", count(*)::int AS count FROM sahwa_form_submissions WHERE is_test=$1 AND NOT direct_relation AND archived_from_inbox_at IS NULL GROUP BY form_id`,
        [isTest],
      );
      return Object.fromEntries(rows.map((r) => [r.formId, r.count]));
    },
    async updateForm(id, revision, f, updatedBy) {
      const status = f.status || (f.active ? "published" : "draft");
      const active = status === "published";
      const rows = await query(
        `UPDATE sahwa_form_definitions SET
          title=$3, description=$4, fields=$5, audience=$6, active=$7, status=$11,
          sort_order=$8, routing=COALESCE($10::jsonb,routing),
          form_type=COALESCE($12, form_type), logo_url=$13, success_message=$14,
          opens_at=$15, closes_at=$16, is_template=$17, template_category=$18,
          response_viewers=$19::jsonb, privacy_notice=$20,
          revision=revision+1, updated_by=$9, updated_at=now()
         WHERE id=$1 AND revision=$2 AND archived_at IS NULL RETURNING id`,
        [
          id, revision, f.title, f.description, JSON.stringify(f.fields), JSON.stringify(f.audience), active,
          f.sortOrder, updatedBy, f.routing ? JSON.stringify(f.routing) : null,
          status, f.formType || null, f.logoUrl || "", f.successMessage || "تم استلام ردك بنجاح، شكرًا لمشاركتك.",
          f.opensAt || null, f.closesAt || null, Boolean(f.isTemplate), f.templateCategory || "",
          JSON.stringify(f.responseViewers || []), f.privacyNotice || "",
        ],
      );
      if (!rows.length) throw conflict();
    },
    async createForm(f, updatedBy) {
      const status = f.status || (f.active ? "published" : "draft");
      const active = status === "published";
      return (await one(
        `INSERT INTO sahwa_form_definitions(
          id,slug,title,description,fields,routing,audience,active,status,confidential,sort_order,updated_by,
          form_type,logo_url,success_message,opens_at,closes_at,is_template,template_category,response_viewers,privacy_notice
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$11,false,$9,$10,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20) RETURNING id`,
        [
          randomUUID(), f.slug, f.title, f.description, JSON.stringify(f.fields), JSON.stringify(f.routing),
          JSON.stringify(f.audience), active, f.sortOrder, updatedBy,
          status, f.formType || "internal", f.logoUrl || "", f.successMessage || "تم استلام ردك بنجاح، شكرًا لمشاركتك.",
          f.opensAt || null, f.closesAt || null, Boolean(f.isTemplate), f.templateCategory || "",
          JSON.stringify(f.responseViewers || []), f.privacyNotice || "",
        ],
      )).id;
    },
    async setFormStatus(id, revision, status, updatedBy) {
      const active = status === "published";
      const rows = await query(
        `UPDATE sahwa_form_definitions SET status=$3, active=$4, revision=revision+1, updated_by=$5, updated_at=now()
         WHERE id=$1 AND revision=$2 AND archived_at IS NULL AND NOT confidential RETURNING id`,
        [id, revision, status, active, updatedBy],
      );
      if (!rows.length) throw conflict();
    },
    async archiveForm(id, revision, updatedBy) {
      const rows = await query(
        `UPDATE sahwa_form_definitions SET archived_at=now(), active=false, status='archived', revision=revision+1, updated_by=$3, updated_at=now()
         WHERE id=$1 AND revision=$2 AND archived_at IS NULL AND NOT confidential AND slug<>'relations-bank' RETURNING id`,
        [id, revision, updatedBy],
      );
      if (!rows.length) throw conflict();
    },
    async countRecentPublicSubmissions(formId, ipHash, minutes = 10) {
      if (!ipHash) return 0;
      const row = await one(
        `SELECT count(*)::int AS count FROM sahwa_form_submissions
         WHERE form_id=$1 AND is_public=true AND submitter_ip_hash=$2 AND created_at > now() - ($3::int * interval '1 minute')`,
        [formId, ipHash, minutes],
      );
      return row?.count || 0;
    },
    async createPublicSubmission(s) {
      return (await one(
        `INSERT INTO sahwa_form_submissions(id,form_id,form_snapshot,submitter_volunteer,answers,route_role,route_university,route_sector,is_test,route_targets,is_public,application_status,submitter_ip_hash)
         VALUES ($1,$2,$3,NULL,$4,$5,$6,$7,false,$8::jsonb,true,'new',$9) RETURNING id`,
        [randomUUID(), s.formId, JSON.stringify(s.form), JSON.stringify(s.answers), s.routeRole, s.routeUniversity || null, s.routeSector || null, s.routeTargets ? JSON.stringify(s.routeTargets) : null, s.ipHash || null],
      )).id;
    },
    async submissionsForForm(formId, isTest = false) {
      return query(
        `SELECT ${SUBMISSION}, v.full_name AS "submitterName", v.university AS "submitterUniversity"
         FROM sahwa_form_submissions s LEFT JOIN sahwa_volunteers v ON v.id=s.submitter_volunteer
         WHERE s.form_id=$1 AND s.is_test=$2 AND NOT s.direct_relation AND s.archived_from_inbox_at IS NULL
         ORDER BY s.created_at DESC`,
        [formId, isTest],
      );
    },
    async updateSubmissionApplicationStatus(id, revision, applicationStatus, status, response, by) {
      const rows = await query(
        `UPDATE sahwa_form_submissions SET application_status=$3, status=COALESCE($4,status), response=$5, responded_by=$6, revision=revision+1, updated_at=now()
         WHERE id=$1 AND revision=$2 RETURNING id`,
        [id, revision, applicationStatus, status || null, response, by],
      );
      if (!rows.length) throw conflict();
    },
    async createSubmission(s) {
      return (await one(
        `INSERT INTO sahwa_form_submissions(id,form_id,form_snapshot,submitter_volunteer,answers,route_role,route_university,route_sector,is_test,route_targets) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) RETURNING id`,
        [randomUUID(), s.formId, JSON.stringify(s.form), s.submitterId, JSON.stringify(s.answers), s.routeRole, s.routeUniversity, s.routeSector, s.isTest, s.routeTargets ? JSON.stringify(s.routeTargets) : null],
      )).id;
    },
    async submissionsBy(volunteerId) {
      return query(`SELECT ${SUBMISSION} FROM sahwa_form_submissions s WHERE s.submitter_volunteer=$1 AND NOT COALESCE((s.form_snapshot->>'confidential')::boolean,false) AND EXISTS(SELECT 1 FROM sahwa_form_definitions f WHERE f.id=s.form_id AND NOT f.confidential AND f.slug NOT IN ('general-suggestions','complaints','suggestion-to-lead','media-ideas')) AND NOT s.direct_relation AND s.hidden_by_submitter_at IS NULL ORDER BY s.created_at DESC`, [volunteerId]);
    },
    async hideOwnSubmission(id, volunteerId, isTest) {
      const rows = await query("UPDATE sahwa_form_submissions SET hidden_by_submitter_at=now() WHERE id=$1 AND submitter_volunteer=$2 AND is_test=$3 AND NOT direct_relation AND NOT COALESCE((form_snapshot->>'confidential')::boolean,false) AND EXISTS (SELECT 1 FROM sahwa_form_definitions f WHERE f.id=sahwa_form_submissions.form_id AND NOT f.confidential AND f.slug NOT IN ('general-suggestions','complaints','suggestion-to-lead','media-ideas')) RETURNING id", [id, volunteerId, isTest]);
      if (!rows.length) throw new TeamError("الطلب غير موجود.", 404);
    },
    async archiveSubmissionFromInbox(id, revision) {
      const rows = await query(
        "UPDATE sahwa_form_submissions SET archived_from_inbox_at=now(), revision=revision+1, updated_at=now() WHERE id=$1 AND revision=$2 AND archived_from_inbox_at IS NULL RETURNING id",
        [id, revision],
      );
      if (!rows.length) throw conflict();
    },
    async submissionsForRoles(isTest, roleIds, permissions) {
      if (!roleIds.length) return [];
      return query(
        `SELECT ${SUBMISSION}, v.full_name AS "submitterName", v.university AS "submitterUniversity" FROM sahwa_form_submissions s LEFT JOIN sahwa_volunteers v ON v.id=s.submitter_volunteer
         WHERE s.is_test=$1 AND s.media_issue IS NULL AND s.route_role = ANY($2) AND NOT s.direct_relation AND s.archived_from_inbox_at IS NULL
         AND COALESCE((s.form_snapshot->>'confidential')::boolean,false)=false
         AND sahwa_scope_allows($3::jsonb,'forms.review',COALESCE(s.route_university,'*central*'),s.route_sector,
           CASE s.route_role WHEN 'sahwa-lead' THEN 'leadership' WHEN 'media-lead' THEN 'media' WHEN 'university-youth-lead' THEN 'university-team' WHEN 'university-women-lead' THEN 'university-team' ELSE replace(s.route_role,'-lead','') END)
         ORDER BY s.created_at DESC`,
        [isTest, roleIds, JSON.stringify(permissions)],
      );
    },
    // Exact recipient selector matching in SQL; broad administration does not grant response access.
    async routedSubmissions(actor, existenceOnly=false) {
      return query(`SELECT ${SUBMISSION}, v.full_name AS "submitterName", v.university AS "submitterUniversity",
        CASE WHEN f.slug='student-needs' THEN s.research_notes END AS "researchNotes"
        FROM sahwa_form_submissions s JOIN sahwa_form_definitions f ON f.id=s.form_id
        LEFT JOIN sahwa_volunteers v ON v.id=s.submitter_volunteer
        WHERE s.is_test=$1 AND NOT s.direct_relation AND s.archived_from_inbox_at IS NULL
        AND NOT f.confidential AND NOT COALESCE((s.form_snapshot->>'confidential')::boolean,false)
        AND f.slug NOT IN ('general-suggestions','complaints','suggestion-to-lead','media-ideas')
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(s.route_targets,jsonb_build_array(jsonb_build_object('roleId',s.route_role,'university',s.route_university,'sector',s.route_sector)))) t
          WHERE ((t->>'personId'=$2::text AND (t->>'university' IS NULL OR t->>'university'=$4::text) AND (t->>'sector' IS NULL OR t->>'sector'=$5::text)) OR EXISTS (SELECT 1 FROM jsonb_array_elements($3::jsonb) a
            WHERE a->>'roleId'=t->>'roleId' AND (t->>'university' IS NULL OR COALESCE(a->>'university',$4::text)=t->>'university')
            AND (t->>'sector' IS NULL OR COALESCE(a->>'sector',$5::text)=t->>'sector')))
        ) ORDER BY s.created_at DESC${existenceOnly?" LIMIT 20":""}`,[actor.isTest,actor.status==="نشط"?actor.volunteerId:null,JSON.stringify(actor.status==="نشط"?actor.assignments:[]),actor.university||null,actor.sector||null]);
    },
    async submission(id) {
      return one(`SELECT ${SUBMISSION}, s.is_test AS "isTest", s.archived_from_inbox_at AS "archivedFromInboxAt", s.direct_relation AS "directRelation", s.relation_record AS "relationRecord", s.relation_owner AS "relationOwner", s.relation_access AS "relationAccess", s.relation_archived_at AS "relationArchivedAt", f.slug AS "formSlug", f.confidential AS "formConfidential" FROM sahwa_form_submissions s JOIN sahwa_form_definitions f ON f.id=s.form_id WHERE s.id=$1`, [id]);
    },
    async respond(id, revision, status, response, by, audit = null, researchNotes = null) {
      const update = "UPDATE sahwa_form_submissions SET status=$3, response=$4, responded_by=$5, research_notes=COALESCE($6,research_notes), revision=revision+1, updated_at=now() WHERE id=$1 AND revision=$2 RETURNING id";
      const params=[id,revision,status,response,by,researchNotes];
      const rows = audit ? await query(`WITH changed AS (${update}), logged AS (INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,details,is_test) SELECT $7,$5,$8,$9,$10::jsonb,$11 FROM changed RETURNING id) SELECT id FROM changed`, [...params,randomUUID(),audit.actorVolunteer,audit.action,JSON.stringify(audit.details),audit.isTest]) : await query(update,params);
      if (!rows.length) throw conflict();
    },

    // Approved proposals keep their original answers and submission history.
    // Direct entries use the same bank and are excluded from the forms inbox.
    async relations(isTest, permissions) {
      return query(`SELECT s.id, COALESCE(s.relation_record,s.answers) AS details, s.route_university AS university,
        s.relation_owner AS "ownerId", v.full_name AS "ownerName", s.submitter_volunteer AS "contributorId", s.relation_access AS access, s.revision
        FROM sahwa_form_submissions s JOIN sahwa_form_definitions f ON f.id=s.form_id
        LEFT JOIN sahwa_volunteers v ON v.id=s.relation_owner
        WHERE s.is_test=$1 AND f.slug='relations-bank' AND NOT f.confidential
          AND s.status='accepted' AND s.relation_archived_at IS NULL
          AND COALESCE((s.form_snapshot->>'confidential')::boolean,false)=false
          AND sahwa_scope_allows($2::jsonb,'relations.view',COALESCE(s.route_university,'*central*'),NULL,
            CASE WHEN s.route_university IS NULL THEN 'central-relations' ELSE 'university-relations' END)
        ORDER BY s.updated_at DESC`, [isTest, JSON.stringify(permissions)]);
    },
    async registerRelation(actor, university, details, ownerId) {
      const id = randomUUID();
      const rows = await query(`WITH changed AS (INSERT INTO sahwa_form_submissions
          (id,form_id,form_snapshot,answers,relation_record,route_role,route_university,relation_owner,direct_relation,status,is_test,submitter_volunteer)
        SELECT $1,f.id,jsonb_build_object('id',f.id,'title',f.title,'confidential',false),'{}'::jsonb,$2::jsonb,
          CASE WHEN $3::text IS NULL THEN 'central-relations-lead' ELSE 'university-relations-lead' END,$3,$4,true,'accepted',$5,$7
        FROM sahwa_form_definitions f WHERE f.slug='relations-bank' AND NOT f.confidential
          AND sahwa_scope_allows($6::jsonb,'relations.create',COALESCE($3,'*central*'),NULL,
            CASE WHEN $3::text IS NULL THEN 'central-relations' ELSE 'university-relations' END)
        RETURNING id), logged AS (INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,details,is_test)
          SELECT $8,$9,$7,'relation.create',$10::jsonb,$5 FROM changed RETURNING id) SELECT id FROM changed`, [id, JSON.stringify(details), university, ownerId, actor.isTest, JSON.stringify(actor.permissions), actor.volunteerId, randomUUID(), actor.fullName, JSON.stringify({recordId:id,name:details.name,scope:{university:university||"*central*",sector:null,team:university?"university-relations":"central-relations"},before:null,after:{details,ownerId,access:{}}})]);
      if (!rows.length) throw conflict();
      return id;
    },
    // Authorization is checked by the handler against the revisioned row.
    // The mutation and its before/after audit entry commit in one statement.
    async changeRelation(actor, record, revision, next, action) {
      const archive = action === "relation.delete";
      const before = { details: record.details, ownerId: record.ownerId, access: record.access || {} };
      const audit = { recordId: record.id, name: record.details?.name || "", scope: { university: record.university || "*central*", sector: null, team: record.university ? "university-relations" : "central-relations" }, before, after: archive ? null : next };
      const rows = await query(`WITH changed AS (
        UPDATE sahwa_form_submissions s SET relation_record=$3::jsonb, relation_owner=$4::uuid,
          relation_access=$5::jsonb, relation_archived_at=CASE WHEN $6::boolean THEN now() ELSE s.relation_archived_at END,
          revision=s.revision+1,updated_at=now() FROM sahwa_form_definitions f
        WHERE s.form_id=f.id AND f.slug='relations-bank' AND NOT f.confidential AND s.status='accepted' AND s.relation_archived_at IS NULL
          AND COALESCE((s.form_snapshot->>'confidential')::boolean,false)=false AND s.id=$1 AND s.revision=$2 AND s.is_test=$7 RETURNING s.id
      ), logged AS (
        INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,details,is_test)
        SELECT $8,$9,$10,$11,$12::jsonb,$7 FROM changed RETURNING id
      ) SELECT id FROM changed`, [record.id,revision,JSON.stringify(next?.details || record.details),next ? next.ownerId : record.ownerId,JSON.stringify(next?.access || record.access || {}),archive,actor.isTest,randomUUID(),actor.fullName,actor.volunteerId,action,JSON.stringify(audit)]);
      if (!rows.length) throw conflict();
    },

    async domainHistory(isTest, prefix) {
      return query(`SELECT id,actor,action,details,created_at AS "createdAt" FROM sahwa_audit_log WHERE is_test=$1 AND action LIKE $2 ORDER BY created_at DESC`, [isTest,prefix+".%"]);
    },

    // Profiles
    async profile(volunteerId) {
      return one(`SELECT ${PROFILE} FROM sahwa_profiles pr WHERE pr.volunteer_id=$1`, [volunteerId]);
    },
    async profiles(isTest) {
      return query(`SELECT ${PROFILE} FROM sahwa_profiles pr JOIN sahwa_volunteers v ON v.id=pr.volunteer_id WHERE v.is_test=$1`, [isTest]);
    },
    async handleOwner(handle) {
      return (await one("SELECT volunteer_id AS id FROM sahwa_profiles WHERE handle=$1", [handle]))?.id;
    },
    async saveProfile(volunteerId, p) {
      await query(
        `INSERT INTO sahwa_profiles(volunteer_id,handle,display_name,bio,work,skills,participation,links,directory_fields,public_fields,is_public,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
         ON CONFLICT (volunteer_id) DO UPDATE SET handle=EXCLUDED.handle, display_name=EXCLUDED.display_name, bio=EXCLUDED.bio, work=EXCLUDED.work, skills=EXCLUDED.skills,
           participation=EXCLUDED.participation, links=EXCLUDED.links, directory_fields=EXCLUDED.directory_fields, public_fields=EXCLUDED.public_fields, is_public=EXCLUDED.is_public, updated_at=now()`,
        [volunteerId, p.handle, p.displayName, p.bio, p.work, p.skills, p.participation, JSON.stringify(p.links), JSON.stringify(p.directoryFields), JSON.stringify(p.publicFields), p.isPublic],
      );
    },
    // The public page reads a limited projection only. Test, archived and
    // suspended people are never public.
    async publicProfile(handle) {
      return one(
        `SELECT ${PROFILE}, v.full_name AS "fullName", v.university, v.major, COALESCE(v.birth_date::text,'') AS "birthDate", v.gender
         FROM sahwa_profiles pr JOIN sahwa_volunteers v ON v.id=pr.volunteer_id LEFT JOIN sahwa_accounts c ON c.volunteer_id=v.id
         WHERE pr.handle=$1 AND pr.is_public=true AND v.is_test=false AND v.archived_at IS NULL AND (c.id IS NULL OR c.status='active')`,
        [handle],
      );
    },
  };
}

export const platformStore = createPlatformStore();
