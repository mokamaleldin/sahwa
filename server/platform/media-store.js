import {randomUUID} from "node:crypto";
import {getSql} from "../db.js";
import {TeamError} from "../team-data.js";
import {MEDIA_FIELDS,MEDIA_TITLE} from "./media-issues.js";
const select=`s.id,s.revision,s.answers,s.media_issue AS data,s.created_at AS "createdAt",s.submitter_volunteer AS "submitterId",v.full_name AS "submitterName"`;
const scope=`sahwa_scope_allows($2::jsonb,'media.issues.view','*central*',NULL,'media')`;
const visible=`NOT COALESCE((s.media_issue->>'archived')::boolean,false) AND (NOT COALESCE((s.media_issue->>'legacy')::boolean,false) OR s.submitter_volunteer=$3::uuid OR sahwa_scope_allows($2::jsonb,'media.issues.manage','*central*',NULL,'media'))`;
const conflict=()=>new TeamError("حدث تعديل آخر على القضية. حدّث الصفحة وحاول مجددًا.",409,"CONFLICT");
export function createMediaStore(getClient=getSql){
 const query=(...args)=>getClient().query(...args);
 const params=a=>[a.isTest,JSON.stringify(a.permissions),a.volunteerId||null];
 return {
  async list(actor){
   return query(`SELECT ${select} FROM sahwa_form_submissions s JOIN sahwa_form_definitions f ON f.id=s.form_id LEFT JOIN sahwa_volunteers v ON v.id=s.submitter_volunteer WHERE s.is_test=$1 AND f.slug='media-ideas' AND NOT f.confidential AND NOT COALESCE((s.form_snapshot->>'confidential')::boolean,false) AND s.media_issue IS NOT NULL AND ${scope} AND ${visible} ORDER BY s.created_at DESC`,params(actor));
  },
  async history(actor){
   return query(`SELECT id,actor,action,details,created_at AS "createdAt" FROM sahwa_audit_log WHERE is_test=$1 AND action LIKE 'media.issue.%' AND sahwa_scope_allows($2::jsonb,'media.issues.manage','*central*',NULL,'media') AND ${scope} ORDER BY created_at DESC LIMIT 200`,[actor.isTest,JSON.stringify(actor.permissions)]);
  },
  async supporterNames(actor,ids){
   if(!ids.length)return {};
   const rows=await query("SELECT a.id,COALESCE(v.full_name,a.display_name,'عضو سابق') AS name FROM sahwa_accounts a LEFT JOIN sahwa_volunteers v ON v.id=a.volunteer_id WHERE a.id=ANY($1::uuid[]) AND ((v.is_test=$2) OR (a.is_owner AND NOT $2))",[ids,actor.isTest]);
   return Object.fromEntries(rows.map(r=>[r.id,r.name]));
  },
  async one(actor,id){
   return (await query(`SELECT ${select} FROM sahwa_form_submissions s JOIN sahwa_form_definitions f ON f.id=s.form_id LEFT JOIN sahwa_volunteers v ON v.id=s.submitter_volunteer WHERE s.is_test=$1 AND f.slug='media-ideas' AND NOT f.confidential AND NOT COALESCE((s.form_snapshot->>'confidential')::boolean,false) AND s.media_issue IS NOT NULL AND ${scope} AND ${visible} AND s.id=$4`,[...params(actor),id]))[0]||null;
  },
  async create(actor,id,answers,data){
   const rows=await query(`WITH changed AS (
      INSERT INTO sahwa_form_submissions(id,form_id,form_snapshot,submitter_volunteer,answers,route_role,is_test,media_issue)
      SELECT $4,f.id,$5::jsonb,$3,$6::jsonb,'media-lead',$1,$7::jsonb FROM sahwa_form_definitions f
      WHERE f.slug='media-ideas' AND NOT f.confidential AND ${scope} AND sahwa_scope_allows($2::jsonb,'media.issues.participate','*central*',NULL,'media') ON CONFLICT(id) DO NOTHING RETURNING id
    ), logged AS (INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,details,is_test)
      SELECT $8,$9,$3,'media.issue.create',$10::jsonb,$1 FROM changed RETURNING id)
    SELECT id FROM changed`,[...params(actor),id,JSON.stringify({title:MEDIA_TITLE,fields:MEDIA_FIELDS,confidential:false}),JSON.stringify(answers),JSON.stringify(data),randomUUID(),actor.fullName,JSON.stringify({issueId:id,title:answers.title})]);
   if(!rows.length)throw conflict();
   return id;
  },
  async update(actor,id,revision,{data,permission,details},action){
   const rows=await query(`WITH changed AS (
      UPDATE sahwa_form_submissions s SET media_issue=$6::jsonb,revision=s.revision+1,updated_at=now()
      FROM sahwa_form_definitions f WHERE s.form_id=f.id AND f.slug='media-ideas' AND NOT f.confidential AND NOT COALESCE((s.form_snapshot->>'confidential')::boolean,false) AND s.is_test=$1 AND ${scope} AND ${visible}
       AND s.id=$4 AND s.revision=$5 AND ($10<>'media.issue.delete-own' OR ((s.media_issue->>'stage') IN ('new','reviewing','postponed','rejected') AND (s.media_issue->'author'->>'accountId'=$12::text OR (s.media_issue->'author'->>'accountId' IS NULL AND s.submitter_volunteer=$3::uuid)))) AND sahwa_scope_allows($2::jsonb,$7,'*central*',NULL,'media') AND sahwa_scope_allows($2::jsonb,'media.issues.participate','*central*',NULL,'media') RETURNING s.id
    ), logged AS (INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,details,is_test)
      SELECT $8,$9,$3,$10,$11::jsonb,$1 FROM changed RETURNING id)
    SELECT id FROM changed`,[...params(actor),id,revision,JSON.stringify(data),permission,randomUUID(),actor.fullName,"media.issue."+action,JSON.stringify(details),actor.accountId]);
   if(!rows.length)throw conflict();
  }
 };
}
export const mediaStore=createMediaStore();
