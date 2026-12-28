import { requirePageActor } from "../../../../../server/page-auth";
import { canAny } from "../../../../../server/platform/access.js";
import { mayViewFormResponses } from "../../../../../server/platform/form-policy.js";
import { platformStore } from "../../../../../server/platform/store.js";
import { redirect } from "next/navigation";
import FormsManager from "../../../../views/platform/FormsManager";

export const metadata = { title: "إدارة النماذج" };

export default async function Page() {
  const actor = await requirePageActor();
  if (!canAny(actor, "forms.manage")) {
    const forms = await platformStore.forms();
    if (!forms.some((f: Record<string, unknown>) => mayViewFormResponses(actor, f))) {
      redirect("/team");
    }
  }
  return <FormsManager />;
}
