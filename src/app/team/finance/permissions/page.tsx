import {redirect} from "next/navigation";
import {requirePageActor} from "../../../../../server/page-auth";
import {financeMode} from "../../../../../server/platform/finance-policy.js";
import FinanceWorkspace from "../../../../views/platform/FinanceWorkspace";
export const metadata={title:"المالية"};
export default async function Page(){const actor=await requirePageActor();const mode=financeMode(actor);if(mode!=="operator")redirect(mode==="oversight"?"/team/finance":"/team");return <FinanceWorkspace view="permissions"/>;}
