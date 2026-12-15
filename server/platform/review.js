import { randomUUID } from "node:crypto";
import { getSql } from "../db.js";
import { TeamError } from "../team-data.js";
import { TEAM_TITLES } from "../../shared/platform-roles.js";
import { UNIVERSITIES } from "../../shared/team-options.js";
import { reviewAccess } from "./access.js";

// The owner account has no volunteer ID. Treat the leadership entity and
// every named Sahwa lead as protected, both when filed and when read.
const isLead = `(v.role_id='sahwa-lead' OR EXISTS (
  SELECT 1 FROM sahwa_role_assignments a WHERE a.volunteer_id=v.id AND a.role_id='sahwa-lead'
    AND a.status='active' AND (a.starts_on IS NULL OR a.starts_on<=CURRENT_DATE)
    AND (a.ends_on IS NULL OR a.ends_on>=CURRENT_DATE))) IS TRUE`;

const entities = new Map([
  ...Object.entries(TEAM_TITLES),
  ["leadership", "المسؤول العام عن صحوة / القيادة العامة"],
  ["technology", "التقنية والمنصة"],
  ...UNIVERSITIES.map(u => ["campus:" + u, "فريق جامعة " + u]),
]);

export function createReviewStore(getClient = getSql) {
  const query = (sql, args) => getClient().query(sql, args);
  return {
    async targets(actor) {
      const people = await query(`SELECT v.id,v.full_name AS name,v.university,${isLead} AS general
        FROM sahwa_volunteers v WHERE v.is_test=$1 AND v.archived_at IS NULL ORDER BY v.full_name,v.id`, [actor.isTest]);
      return { people, entities: Array.from(entities, ([id, name]) => ({ id, name })) };
    },
    async file(actor, target, details) {
      const id = randomUUID();
      if (target.type === "person") {
        const rows = await query(`INSERT INTO sahwa_complaints(id,is_test,submitted_by,subject_id,subject_label,about_general,details)
          SELECT $1,$2,$3,v.id,concat_ws(' · ',v.full_name,nullif(v.university,'')),${isLead},$5
          FROM sahwa_volunteers v WHERE v.id=$4 AND v.is_test=$2 AND v.archived_at IS NULL RETURNING id`,
          [id,actor.isTest,actor.volunteerId,target.id,details]);
        if (!rows.length) throw new TeamError("اختر شخصًا من القائمة.");
      } else {
        if (!entities.has(target.id)) throw new TeamError("اختر جهة من القائمة.");
        await query(`INSERT INTO sahwa_complaints(id,is_test,submitted_by,entity,subject_label,about_general,details)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [id,actor.isTest,actor.volunteerId,target.id,entities.get(target.id),target.id==="leadership",details]);
      }
    },
    async complaints(actor) {
      const {general} = reviewAccess(actor);
      return query(`SELECT c.id,c.subject_label AS subject,c.details,c.created_at AS "createdAt",
          CASE WHEN $2 THEN NULL ELSE sender.full_name END AS sender
        FROM sahwa_complaints c
        JOIN sahwa_volunteers sender ON sender.id=c.submitted_by AND sender.is_test=c.is_test
        LEFT JOIN sahwa_volunteers v ON v.id=c.subject_id
        WHERE c.is_test=$1 AND (NOT $2 OR (
          NOT c.about_general AND c.entity IS DISTINCT FROM 'leadership'
          AND ($3::uuid IS NULL OR c.subject_id IS DISTINCT FROM $3)
          AND NOT ${isLead}))
        ORDER BY c.created_at DESC,c.id`, [actor.isTest, general, actor.volunteerId]);
    },
    async warnings(actor) {
      const {general} = reviewAccess(actor);
      const people = await query(`SELECT v.id,v.full_name AS name,v.university,
          (v.id IS DISTINCT FROM $2::uuid AND NOT ($3 AND ${isLead})) AS editable
        FROM sahwa_volunteers v WHERE v.is_test=$1 AND v.archived_at IS NULL ORDER BY v.full_name,v.id`,
        [actor.isTest, actor.volunteerId, general]);
      const changes = await query(`SELECT volunteer_id AS id,revision,operation,actor_label AS actor,created_at AS "createdAt",reason
        FROM sahwa_warning_changes WHERE is_test=$1 AND volunteer_id=ANY($2::uuid[]) ORDER BY revision`,
        [actor.isTest,people.filter(p=>p.editable).map(p=>p.id)]);
      const byId = new Map(people.map(p => [p.id, {...p,revision:0,warnings:[]}]));
      for (const {id, revision, operation, ...entry} of changes) {
        const person = byId.get(id);
        person.revision = revision;
        if (operation === "issue") person.warnings.push(entry);
        else person.warnings.pop();
      }
      return Array.from(byId.values());
    },
    async change(actor, {id, revision, operation, reason}) {
      const rows = await query(`WITH last_change AS (
          SELECT revision,active_count FROM sahwa_warning_changes
          WHERE volunteer_id=$1 AND is_test=$2 ORDER BY revision DESC LIMIT 1
        )
        INSERT INTO sahwa_warning_changes(volunteer_id,is_test,revision,active_count,operation,reason,actor_id,actor_label)
        SELECT v.id,v.is_test,$3::int+1,COALESCE(l.active_count,0)+$4::int,$5,$6,$7,$8
        FROM sahwa_volunteers v LEFT JOIN last_change l ON true
        WHERE v.id=$1 AND v.is_test=$2 AND v.archived_at IS NULL
          AND v.id IS DISTINCT FROM $9::uuid AND NOT ($10 AND ${isLead})
          AND COALESCE(l.revision,0)=$3 AND COALESCE(l.active_count,0)+$4 BETWEEN 0 AND 3
        ON CONFLICT DO NOTHING RETURNING revision`,
        [id,actor.isTest,revision,operation==="issue"?1:-1,operation,reason,actor.accountId,actor.fullName,actor.volunteerId,reviewAccess(actor).general]);
      if (!rows.length) throw new TeamError("تعذّر تطبيق التغيير. حدّث القائمة وراجع عدد الإنذارات.",409,"CONFLICT");
    },
  };
}
