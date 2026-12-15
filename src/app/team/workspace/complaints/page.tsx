import { redirect } from "next/navigation";
import { requirePageActor } from "../../../../../server/page-auth";
import { reviewAccess } from "../../../../../server/platform/access.js";
import { Complaints } from "../../../../views/platform/ReviewWorkspace";

export const metadata = { title: "الشكاوى والتظلمات" };
export default async function Page() {
  const actor = await requirePageActor();
  if (!reviewAccess(actor).complaints) redirect("/team/workspace");
  return <Complaints />;
}
