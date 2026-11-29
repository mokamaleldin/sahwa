import { redirect } from "next/navigation";
import { requirePageActor } from "../../../../../server/page-auth";
import { mayOpenRelationsHistory } from "../../../../../server/platform/service.js";
import PageHeading from "../../../../components/shared/PageIdentity";
import DomainHistory from "../../../../components/Team/DomainHistory";

export const metadata = { title: "سجل تغييرات العلاقات" };
export default async function Page() {
  const actor = await requirePageActor({ permission: "relations.manage" });
  if (!mayOpenRelationsHistory(actor)) redirect("/team/workspace");
  return <>
    <PageHeading title="سجل تغييرات العلاقات" description="متابعة عمليات الإضافة والتعديل والحذف وتوزيع الصلاحيات، ضمن نطاق مسؤوليتك." />
    <DomainHistory domain="relations" showHeading={false} />
  </>;
}
