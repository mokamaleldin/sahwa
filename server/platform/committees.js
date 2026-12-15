import { randomUUID } from "node:crypto";
import { getSql } from "../db.js";
import { date, text, recordVersion, TeamError } from "../team-data.js";

// Each workflow has its own milestones. None of these stages creates an
// event, changes a campus appointment or grants official branch status.
export const workflows = {
  programs: {
    programs: {
      label: "بنك البرامج", add: "إضافة برنامج", title: "اسم البرنامج",
      context: "الفئة المستهدفة والجهة المنفذة", details: "الهدف والمحاور والمتحدثون المقترحون",
      outcome: "ملاحظات المراجعة وتقييم الأثر",
      stages: ["فكرة", "إعداد المحتوى", "مراجعة مختص", "جاهز للتنسيق", "أُحيل للأنشطة", "تم التقييم"],
    },
  },
  expansion: {
    campuses: {
      label: "الجامعات المستهدفة", add: "إضافة جامعة", title: "اسم الجامعة",
      context: "المدينة", details: "فرص التأسيس والفريق المتاح واحتياجات الدعم",
      outcome: "نتائج التواصل أو التجربة والتوصية",
      stages: ["دراسة الجامعة", "تواصل أولي", "تكوين النواة", "نشاط تجريبي", "رُفعت للتقييم", "تم التسليم"],
    },
  },
};
export const tracks = ["الشباب", "الطالبات", "مشترك"];

function paragraph(input, key) {
  const value = input[key] ?? "";
  if (typeof value !== "string" || value.length > 2500 || value.includes("\0"))
    throw new TeamError("راجع الملاحظات، الحد الأقصى ٢٥٠٠ حرف لكل حقل.");
  return value.trim();
}

export function validateRecord(team, input, people) {
  const kind = text(input, "kind", "السجل", 24, true);
  if (!Object.hasOwn(workflows[team], kind)) throw new TeamError("اختر سجلًا تابعًا للجنة.");
  const flow = workflows[team][kind];
  if (!flow.stages.includes(input.stage)) throw new TeamError("اختر مرحلة صحيحة.");
  if (!tracks.includes(input.track)) throw new TeamError("اختر المسار.");
  const assigneeId = text(input, "assigneeId", "المكلّف", 36);
  if (assigneeId && !people.some(p => p.id === assigneeId)) throw new TeamError("اختر عضوًا نشطًا من اللجنة.");
  const data = {
    title: text(input, "title", flow.title, 160, true),
    context: text(input, "context", flow.context, 160),
    track: input.track, stage: input.stage, assigneeId,
    details: paragraph(input, "details"), outcome: paragraph(input, "outcome"),
    nextStep: text(input, "nextStep", "الخطوة التالية", 300),
    due: date(text(input, "due", "الموعد", 10), "موعدًا"),
    archived: input.archived === true,
  };
  if (input.id !== undefined) recordVersion(input);
  return { id: input.id, revision: input.id ? input.revision : 1, kind, data };
}

export function createCommitteeStore(getClient = getSql) {
  return {
    async list(actor, team) {
      return getClient().query(
        "SELECT id,kind,revision,data FROM sahwa_committee_records WHERE is_test=$1 AND team=$2 AND kind = ANY($3::text[]) ORDER BY updated_at DESC",
        [actor.isTest, team, Object.keys(workflows[team])],
      );
    },
    async save(actor, team, { id, kind, data, revision }) {
      const change = id
        ? `UPDATE sahwa_committee_records SET data=$5,revision=revision+1,updated_at=now()
           WHERE id=$1 AND is_test=$2 AND team=$3 AND kind=$4 AND revision=$6`
        : `INSERT INTO sahwa_committee_records(id,is_test,team,kind,data,revision) VALUES ($1,$2,$3,$4,$5,$6)`;
      const [row] = await getClient().query(
        `WITH changed AS (${change} RETURNING id,kind,revision,data),
         logged AS (
           INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,details,is_test)
           SELECT $7,$8,$9,$10,jsonb_build_object('recordId',id,'team',$3::text,'kind',kind,'revision',revision),$2 FROM changed
         ) SELECT * FROM changed`,
        [id || randomUUID(), actor.isTest, team, kind, JSON.stringify(data), revision || 1,
          randomUUID(), actor.fullName, actor.volunteerId, id ? "committee.update" : "committee.create"],
      );
      if (!row) throw new TeamError("تغيّر السجل أو لم يعد متاحًا. حدّث الصفحة قبل التعديل.", 409, "CONFLICT");
      return row;
    },
  };
}
