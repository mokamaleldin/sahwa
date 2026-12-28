import { requirePageActor } from "../../../../server/page-auth";
import { canAny, isSuperAdmin } from "../../../../server/platform/access.js";
import AdminPanel from "../../../views/platform/AdminPanel";

export const metadata = { title: "إدارة المنصة والصلاحيات" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const actor = await requirePageActor({ permission: ["audit.view", "settings.manage", "permissions.manage", "permissions.delegate"] });
  const abilities = {
    overview: isSuperAdmin(actor) || canAny(actor, "permissions.manage") || canAny(actor, "settings.manage"),
    permissions: canAny(actor, "permissions.manage") || canAny(actor, "permissions.delegate"),
    customize: canAny(actor, "settings.manage"),
    audit: canAny(actor, "audit.view"),
    settings: canAny(actor, "settings.manage"),
    superAdmin: isSuperAdmin(actor),
  };
  const tab = (await searchParams).tab;
  return <AdminPanel key={tab} initial={tab} abilities={abilities} />;
}
