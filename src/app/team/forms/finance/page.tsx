import {redirect} from "next/navigation";
import {requirePageActor} from "../../../../../server/page-auth";
import {financeMode} from "../../../../../server/platform/finance-policy.js";
import FinanceWorkspace from "../../../../views/platform/FinanceWorkspace";
export const metadata={title:"طلب مالي"};
export default async function Page(){const actor=await requirePageActor();const mode=financeMode(actor);if(!["account","owner"].includes(actor.kind))redirect("/team/forms");return <FinanceWorkspace view="mine"/>;}
