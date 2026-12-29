import { requirePageActor } from "../../../../server/page-auth";
import { canAny } from "../../../../server/platform/access.js";
import AdminPanel from "../../../views/platform/AdminPanel";

export const metadata = { title: "إدارة المنصة" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const actor = await requirePageActor({ permission: ["audit.view", "settings.manage"] });
  const abilities = {
    audit: canAny(actor, "audit.view"),
    settings: canAny(actor, "settings.manage"),
  };
  const tab = (await searchParams).tab;
  return <AdminPanel key={tab} initial={tab} abilities={abilities} />;
}
