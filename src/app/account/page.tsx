import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { optionalPageActor } from "../../../server/page-auth";
import { platformStore } from "../../../server/platform/store.js";
import { describeAssignment } from "../../../server/platform/service.js";
import StudentAccount from "../../views/StudentAccount";
import AccountHub from "../../views/platform/AccountHub";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "حسابي",
  description: "إدارة حسابك الشخصي في منصة صحوة.",
};

export default async function Page({ searchParams }: { searchParams?: Promise<{ tab?: string }> }) {
  const actor = await optionalPageActor();
  if (!actor) redirect("/login?next=/account");
  if (actor.kind === "student") return <StudentAccount />;

  const params = searchParams ? await searchParams : {};
  const initialTab = typeof params?.tab === "string" ? params.tab : undefined;

  if (actor.kind !== "account") {
    return (
      <main className="app-shell pt-28 pb-16">
        <div className="page-container">
          <AccountHub
            key={initialTab || "default"}
            kind="owner"
            fullName={actor.fullName}
            email={actor.email || ""}
            username={actor.username}
            forced={actor.mustChangePassword}
            initialTab={initialTab}
            showTeamLink
          />
        </div>
      </main>
    );
  }

  const [person, profile, history] = actor.mustChangePassword
    ? [null, null, []]
    : await Promise.all([
        platformStore.person(actor.volunteerId),
        platformStore.profile(actor.volunteerId),
        platformStore.assignmentsOf(actor.volunteerId, { includeEnded: true }),
      ]);

  const roles = actor.assignments
    .map((a: { roleId: string; university: string | null; sector: string | null; id: string }) => describeAssignment(a))
    .map((r: { title: string; scope: string }) => `${r.title} — ${r.scope}`);

  const roleHistory = (history || []).map(
    (a: { id: string; roleId: string; university: string | null; sector: string | null; status: string; startsOn: string; endsOn: string; notes?: string }) => ({
      ...describeAssignment(a),
      status: a.status,
      startsOn: a.startsOn || "",
      endsOn: a.endsOn || "",
      notes: a.notes || "",
    }),
  );

  return (
    <main className="app-shell pt-28 pb-16">
      <div className="page-container">
        <AccountHub
          key={initialTab || "default"}
          kind="account"
          fullName={actor.fullName}
          email={actor.email || ""}
          username={actor.username}
          forced={actor.mustChangePassword}
          initialTab={initialTab}
          showTeamLink
          profile={profile || null}
          person={
            person
              ? {
                  fullName: person.fullName,
                  university: person.university,
                  major: person.major,
                  studyYear: person.studyYear || "",
                  birthDate: person.birthDate || "",
                  joinedOn: person.joinedOn || "",
                  phone: person.phone || "",
                  gender: person.gender || "",
                  status: person.status || "",
                }
              : null
          }
          roles={roles}
          roleHistory={roleHistory}
        />
      </div>
    </main>
  );
}
