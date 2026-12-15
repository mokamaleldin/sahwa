import { notFound, redirect } from "next/navigation";
import { requirePageActor } from "../../../../../server/page-auth";
import { COMMITTEES, committeeAccess } from "../../../../../server/platform/access.js";
import CommitteeWorkspace from "../../../../views/platform/CommitteeWorkspace";

export default async function Page({ params }: { params: Promise<{ committee: string }> }) {
  const { committee } = await params;
  if (!COMMITTEES.includes(committee)) notFound();
  const actor = await requirePageActor();
  if (!committeeAccess(actor, committee).view) redirect("/team/workspace");
  return <CommitteeWorkspace key={committee} team={committee} />;
}
