import { redirect } from "next/navigation";
import { requirePageActor } from "../../../../../server/page-auth";
import { platformStore } from "../../../../../server/platform/store.js";
import { describeAssignment } from "../../../../../server/platform/service.js";
import AccountPreview from "../../../../views/platform/AccountPreview";

export const metadata = { title: "معاينة حساب عضو" };
export default async function Page() {
  const actor = await requirePageActor();
  if (actor.kind !== "owner") redirect("/team");
  const [people, assignments] = await Promise.all([platformStore.previewAccounts(),platformStore.assignments(false)]);
  const roles = new Map<string,string[]>();
  for (const assignment of assignments) {
    const entry=describeAssignment(assignment);
    roles.set(assignment.volunteerId,[...(roles.get(assignment.volunteerId)||[]),entry.title+" — "+entry.scope]);
  }
  return <AccountPreview accounts={people.map((person:{id:string;fullName:string;university:string;status:string;username:string})=>({...person,roles:roles.get(person.id)||[]}))}/>;
}
