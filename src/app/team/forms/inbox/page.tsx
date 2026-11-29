import { redirect } from "next/navigation";
import FormsInbox from "../../../../views/platform/FormsInbox";
import { requirePageActor } from "../../../../../server/page-auth";
export const metadata = { title: "الطلبات الواردة" };
export default async function Page() {
  const actor=await requirePageActor();
  if (!actor.formInbox) redirect("/team");
  return <FormsInbox />;
}
