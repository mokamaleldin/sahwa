import { randomUUID } from "node:crypto";
import { getSql } from "../db.js";
import { TeamError } from "../team-data.js";
import { initialFinance } from "./finance-model.js";
export function createFinanceStore(getClient=getSql){
 return {
  async load(isTest){
    const [row]=await getClient().query("SELECT revision,data FROM sahwa_finance_state WHERE is_test=$1",[isTest]);
    if(!row)throw new TeamError("النظام المالي غير مهيأ.",503);
    return {revision:row.revision,state:{...initialFinance(),...row.data,reserve:{...initialFinance().reserve,...row.data.reserve},limits:{...initialFinance().limits,...row.data.limits}}};
  },
  async commit(actor,revision,state,action,details){
    const rows=await getClient().query(`WITH changed AS (
      UPDATE sahwa_finance_state SET data=$3::jsonb,revision=revision+1,updated_at=now()
      WHERE is_test=$1 AND revision=$2 RETURNING revision
    ), logged AS (
      INSERT INTO sahwa_audit_log(id,actor,actor_volunteer,action,details,is_test)
      SELECT $4,$5,$6,$7,$8::jsonb,$1 FROM changed RETURNING id
    ) SELECT revision FROM changed`,[actor.isTest,revision,JSON.stringify(state),randomUUID(),actor.fullName,actor.volunteerId,"finance."+action,JSON.stringify(details)]);
    if(!rows.length)throw new TeamError("حدث تعديل مالي آخر. حدّث الصفحة وراجع العملية قبل إعادة المحاولة.",409,"CONFLICT");
    return rows[0].revision;
  }
 };
}
export const financeStore=createFinanceStore();
