import { requirePageActor } from "../../../server/page-auth";
import { platformStore } from "../../../server/platform/store.js";
import { canAny } from "../../../server/platform/access.js";
import { loadRealm, dashboardData, communityData } from "../../../server/platform/service.js";
import { todayInIstanbul } from "../../../shared/team-options.js";
import { roleById } from "../../../shared/platform-roles.js";
import { roleText, generalVolunteerText } from "../../lib/roleTexts";
import Dashboard from "../../views/platform/Dashboard";
import Community from "../../views/platform/Community";

export const metadata = { title: "لوحتي" };

interface SectionConfig {
  id: string;
  title: string;
  visible: boolean;
  order: number;
  audience: string;
}

const DEFAULT_SECTIONS: SectionConfig[] = [
  { id: "welcome", title: "رسالة الترحيب", visible: true, order: 1, audience: "all" },
  { id: "role", title: "دوري في صحوة", visible: true, order: 2, audience: "all" },
  { id: "community", title: "ما يجري في صحوة", visible: true, order: 3, audience: "all" },
  { id: "achievements", title: "مسيرة عطائك في صحوة", visible: true, order: 4, audience: "all" },
];

function audienceMatches(audience: string, actor: { kind: string; assignments: { roleId: string }[] }) {
  if (!audience || audience === "all" || actor.kind === "owner") return true;
  const roles = (actor.assignments || []).map((a) => roleById(a.roleId)).filter(Boolean);
  if (audience === "leads") return roles.some((r) => r?.level === "lead");
  if (audience === "volunteers") return roles.length === 0 || roles.every((r) => r?.level === "volunteer");
  if (audience === "university") return roles.some((r) => r?.scope === "university");
  if (audience === "central") return roles.some((r) => r?.scope === "central");
  return true;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ publish?: string }> }) {
  const actor = await requirePageActor();
  const feed = canAny(actor, "community.view");
  const [realm, posts, events, params, savedSections] = await Promise.all([
    actor.kind === "owner" ? null : loadRealm(platformStore, actor.isTest),
    feed ? platformStore.posts(actor.isTest) : [],
    feed ? platformStore.internalEvents(actor.isTest) : [],
    searchParams,
    platformStore.setting("dashboard.sections", DEFAULT_SECTIONS).catch(() => DEFAULT_SECTIONS),
  ]);
  const roles = realm
    ? dashboardData(actor, realm).roles.map((r: { roleId: string; sector: string | null }) => ({
        ...r,
        text: roleText(r.roleId, r.sector),
      }))
    : [];
  const today = todayInIstanbul();
  const community = communityData(actor, posts, events, today);
  const boardMember = roles.some((r: { roleId: string }) =>
    ["sahwa-lead", "women-sector-lead", "central-activities-lead", "media-lead", "central-relations-lead"].includes(r.roleId),
  );
  const rawSections: SectionConfig[] = Array.isArray(savedSections) && savedSections.length ? savedSections : DEFAULT_SECTIONS;
  const visibleSections = rawSections
    .filter((s) => s.visible && audienceMatches(s.audience, actor))
    .sort((a, b) => a.order - b.order)
    .map((s) => s.id);

  return (
    <Dashboard
      name={actor.fullName}
      women={actor.sector === "women"}
      roles={roles}
      owner={actor.kind === "owner"}
      boardMember={boardMember}
      general={generalVolunteerText()}
      sections={visibleSections}
      reviewActivity={
        actor.kind === "account" &&
        actor.status !== "نشط" &&
        actor.assignments.some((a: { roleId: string }) => roleById(a.roleId)?.level === "lead")
      }
    >
      {(feed || community.canPublish) && (
        <Community key={params.publish || "read"} data={community} showFeed={feed} publish={params.publish === "1"} />
      )}
    </Dashboard>
  );
}
