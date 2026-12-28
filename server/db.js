import { readFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
let sql;
let local;
let schema;

// SAHWA_LOCAL_DB points at a PGlite data folder for local development only.
// One instance per process: Next dev loads route handlers and pages as
// separate module graphs, and two PGlite instances on one folder diverge.
async function localClient() {
  if (!local) local = globalThis.__sahwaLocalDb;
  if (!local) {
    local = globalThis.__sahwaLocalDb = (async () => {
      const { PGlite } = await import("@electric-sql/pglite");
      const { pgliteClient, migrate } = await import("./pglite.js");
      const db = new PGlite(process.env.SAHWA_LOCAL_DB);
      await migrate(db, process.env.SAHWA_ACCOUNT_EMAIL?.trim().toLowerCase() || "");
      return pgliteClient(db);
    })();
  }
  return local;
}

// Platform migrations (004, 005) are additive and idempotent. When a
// deployment reaches a database that does not have them yet, they run once
// per server instance before the first query.
const PLATFORM_MIGRATIONS = ["004-platform.sql", "005-owner-email-login.sql", "006-platform-simplification.sql", "007-team-workspace.sql", "008-hide-own-submissions.sql", "009-platform-improvements.sql", "010-relation-access.sql", "011-owner-preview.sql", "012-dynamic-forms.sql", "013-finance.sql", "014-media-issues.sql", "015-simple-finance.sql", "016-finance-try.sql", "017-achievements.sql", "018-committees.sql", "019-student-needs.sql", "020-review.sql", "021-super-admin-and-sections.sql", "022-sahwa-forms-v2.sql", "023-organizational-history.sql", "024-public-accounts.sql", "025-programs-ramadan-mvp.sql"];

async function applied(client) {
  const [state] = await client.query(
    `SELECT to_regclass('public.sahwa_form_submissions') IS NOT NULL AS "m004",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_accounts' AND column_name='is_owner') AS "m005",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_events' AND column_name='created_by_volunteer') AS "m006",
       to_regprocedure('sahwa_scope_allows(jsonb,text,text,text,text)') IS NOT NULL AS "m007",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_form_submissions' AND column_name='hidden_by_submitter_at') AS "m008",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_form_submissions' AND column_name='relation_archived_at') AS "m009",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_form_submissions' AND column_name='relation_access') AS "m010",
       (SELECT count(*)=2 FROM information_schema.columns WHERE table_name='sahwa_account_sessions' AND column_name IN ('preview_volunteer_id','preview_expires_at')) AS "m011",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_form_submissions' AND column_name='route_targets') AS "m012",
       to_regclass('public.sahwa_finance_state') IS NOT NULL AS "m013",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_form_submissions' AND column_name='media_issue') AS "m014",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_finance_state' AND column_name='simplified_at') AS "m015",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_finance_state' AND column_name='try_only_at') AS "m016",
       to_regclass('public.sahwa_contributions') IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_events' AND column_name='contribution_team') AS "m017",
       to_regclass('public.sahwa_committee_records') IS NOT NULL AS "m018",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_form_submissions' AND column_name='research_notes') AS "m019",
       to_regclass('public.sahwa_complaints') IS NOT NULL AND to_regclass('public.sahwa_warning_changes') IS NOT NULL AS "m020",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_accounts' AND column_name='is_super_admin') AS "m021",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_form_definitions' AND column_name='form_type') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_form_submissions' AND column_name='application_status') AS "m022",
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_role_assignments' AND column_name='notes') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_volunteers' AND column_name='joined_on') AS "m023",
       to_regclass('public.sahwa_auth_tokens') IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sahwa_accounts' AND column_name='phone_e164') AS "m024",
       to_regclass('public.sahwa_programs') IS NOT NULL AND to_regclass('public.sahwa_program_points_ledger') IS NOT NULL AS "m025"`,
  );
  return state || {};
}

function migrationStatements(name) {
  return readFileSync(join(process.cwd(), "db", "migrations", name), "utf8")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

// The general administrator comes from server variables (never from the
// repository). It is created once; later password changes made inside the
// platform are kept.
export async function ensureOwner(client, env = process.env) {
  const email = env.SAHWA_OWNER_EMAIL?.trim().toLowerCase();
  const hash = env.SAHWA_OWNER_PASSWORD_HASH?.trim();
  if (!email || !/^scrypt\$16384\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(hash || "")) return;
  const username = email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40).padEnd(3, "0");
  await client.query(
    `INSERT INTO sahwa_accounts(id, volunteer_id, username, email, display_name, password_hash, must_change_password, is_owner, created_by)
     SELECT '5a4f0000-0000-4000-8000-000000000001'::uuid, NULL::uuid, $1::varchar, $2::varchar, 'المسؤول العام', $3::text, false, true, 'إعداد المنصة'
     WHERE NOT EXISTS (SELECT 1 FROM sahwa_accounts WHERE is_owner OR email = $2::varchar OR username = $1::varchar)`,
    [username, email, hash],
  );
}

export function ensurePlatformSchema(client) {
  if (!schema) {
    schema = (async () => {
      const before = await applied(client);
      for (const name of PLATFORM_MIGRATIONS) {
        const key = `m${name.slice(0, 3)}`;
        if (before[key]) continue;
        try {
          await client.transaction(migrationStatements(name).map((s) => client.query(s)));
        } catch (error) {
          // Another instance may have applied the same migration at the same moment.
          if (!(await applied(client))[key]) throw error;
        }
      }
      await ensureOwner(client);
    })().catch((error) => {
      schema = undefined;
      throw error;
    });
  }
  return schema;
}

function deferred(ready, client) {
  return {
    query(text, params = []) {
      return { text, params, then: (resolve, reject) => ready().then(() => client().query(text, params)).then(resolve, reject) };
    },
    transaction: (queries) => ready().then(() => client().transaction(queries.map((q) => client().query(q.text, q.params)))),
  };
}

export function usingLocalDatabase() {
  return Boolean(process.env.SAHWA_LOCAL_DB) && process.env.VERCEL_ENV !== "production" && process.env.VERCEL !== "1";
}

export function getSql() {
  if (!sql) {
    if (usingLocalDatabase()) {
      sql = {
        query(text, params = []) {
          return { text, params, then: (resolve, reject) => localClient().then((c) => c.query(text, params)).then(resolve, reject) };
        },
        transaction: (queries) => localClient().then((c) => c.transaction(queries)),
      };
    } else {
      if (!process.env.DATABASE_URL) throw new Error("Database is not configured");
      const client = neon(process.env.DATABASE_URL);
      sql = deferred(() => ensurePlatformSchema(client), () => client);
    }
  }
  return sql;
}
