import { redirect } from "next/navigation";
import { canAny } from "../../../../../server/platform/access.js";
import FormsInbox from "../../../../views/platform/FormsInbox";
import { requirePageActor } from "../../../../../server/page-auth";
export const metadata = { title: "الطلبات الواردة" };
export default async function Page() {
  const actor = await requirePageActor({ permission: "inbox.open" });
  if (!canAny(actor, "forms.review")) redirect("/team/workspace");
  return <FormsInbox />;
}
