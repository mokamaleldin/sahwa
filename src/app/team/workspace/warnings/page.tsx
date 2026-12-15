import { redirect } from "next/navigation";
import { requirePageActor } from "../../../../../server/page-auth";
import { reviewAccess } from "../../../../../server/platform/access.js";
import { Warnings } from "../../../../views/platform/ReviewWorkspace";

export const metadata = { title: "متابعة المتطوعين" };
export default async function Page() {
  const actor = await requirePageActor();
  if (!reviewAccess(actor).warnings) redirect("/team/workspace");
  return <Warnings />;
}
