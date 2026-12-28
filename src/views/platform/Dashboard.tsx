import { ChevronDown } from "lucide-react";
import type { GovernanceBlock } from "../../data/sahwaGovernance";
import Link from "next/link";
import type { StructureEntry } from "../../lib/structureParser";
import type { ReactNode } from "react";
import { GuideGovernanceBlocks } from "../../components/Team/GuideGovernance";
import type { RoleText } from "../../lib/roleTexts";

interface ContactPerson {
  id: string;
  name: string;
  role: string;
  scope: string;
}
interface ContactLink {
  relation: string;
  label: string;
  phrase: string;
  targetTitle: string;
  deferred?: boolean;
  people: ContactPerson[];
  vacant: boolean;
}
export interface DashboardRole {
  id: string;
  roleId: string;
  title: string;
  number: number | null;
  scope: string;
  teamTitle: string;
  deferred: boolean;
  contacts: { links: ContactLink[]; followers: ContactPerson[] };
  text: RoleText;
}

const COMPACT_LIMIT = 4;

function PeopleList({ people }: { people: ContactPerson[] }) {
  return (
    <span className="dashboard-contact-pills">
      {people.map((p, i) => (
        <span key={`${p.id}-${p.role}-${i}`} className="dashboard-contact-pill">
          <strong className="platform-contact-name">{p.name}</strong>
          <small>
            {p.role} ({p.scope})
          </small>
        </span>
      ))}
    </span>
  );
}

function CollapsiblePeople({ people }: { people: ContactPerson[] }) {
  if (people.length <= COMPACT_LIMIT) return <PeopleList people={people} />;
  const head = people.slice(0, COMPACT_LIMIT);
  const rest = people.slice(COMPACT_LIMIT);
  return (
    <div>
      <PeopleList people={head} />
      <details className="dashboard-more-contacts">
        <summary>
          عرض البقية (+{rest.length.toLocaleString("ar-EG")})
          <ChevronDown size={14} aria-hidden="true" />
        </summary>
        <div className="mt-2">
          <PeopleList people={rest} />
        </div>
      </details>
    </div>
  );
}

// Split only on top-level role topics; numbered responsibility subheadings stay inside.
function topicSections(blocks: GovernanceBlock[]) {
  const sections: { title: string; blocks: GovernanceBlock[] }[] = [];
  for (const block of blocks) {
    if (block.kind === "heading" && !/^\d+\./.test(block.text)) {
      sections.push({ title: block.text, blocks: [] });
    } else {
      if (!sections.length) sections.push({ title: "التعريف والدور الأساسي", blocks: [] });
      sections[sections.length - 1].blocks.push(block);
    }
  }
  return sections;
}

function Topic({ title, blocks, wide = false }: { title: string; blocks: GovernanceBlock[]; wide?: boolean }) {
  return (
    <details className={`platform-details dashboard-topic${wide ? " dashboard-topic-wide" : ""}`}>
      <summary>
        {title}
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div>
        <GuideGovernanceBlocks blocks={blocks} />
      </div>
    </details>
  );
}

function RoleCard({ role }: { role: DashboardRole }) {
  const sections = role.text.entries.flatMap((entry) => topicSections(entry.blocks));
  const first = sections[0];
  const definition = first && /التعريف|الدور الأساسي|^الدور$/.test(first.title) ? first : null;
  const remaining = definition ? sections.slice(1) : sections;

  const directLinks = role.contacts.links.filter((l) => l.relation === "reports" || l.relation === "team");
  const coordLinks = role.contacts.links.filter((l) => l.relation === "coordinates");

  // Deduplicate coordination contacts across links while keeping order.
  const coordSeen = new Set<string>();
  const coordPeople: ContactPerson[] = [];
  for (const link of coordLinks) {
    for (const p of link.people) {
      const key = `${p.id}|${p.role}|${p.scope}`;
      if (coordSeen.has(key)) continue;
      coordSeen.add(key);
      coordPeople.push(p);
    }
  }
  // Show non-deferred vacant coordination roles subtly so the user knows which roles exist even if unfilled.
  const coordVacant = [
    ...new Set(coordLinks.filter((l) => l.vacant && !l.deferred).map((l) => l.targetTitle)),
  ];

  // Deduplicate followers as well.
  const followerSeen = new Set<string>();
  const followers = role.contacts.followers.filter((p) => {
    const key = `${p.id}|${p.role}|${p.scope}`;
    if (followerSeen.has(key)) return false;
    followerSeen.add(key);
    return true;
  });

  const hasAnyContact =
    directLinks.length > 0 || coordPeople.length > 0 || coordVacant.length > 0 || followers.length > 0;

  return (
    <article className="platform-card platform-role-card" aria-labelledby={`role-${role.id}`}>
      <div className="platform-role-head">
        <div>
          <h3 id={`role-${role.id}`} className="font-heading">
            {role.title}
          </h3>
          <div className="platform-chips">
            <span className="platform-chip">{role.scope}</span>
            {role.teamTitle && <span className="platform-chip platform-chip-muted">{role.teamTitle}</span>}
          </div>
        </div>
      </div>
      <div className="dashboard-role-columns">
        <section className="platform-definition">
          <h4 className="font-heading">{definition?.title || "التعريف والدور الأساسي"}</h4>
          {definition ? (
            <GuideGovernanceBlocks blocks={definition.blocks} />
          ) : role.text.definition ? (
            <GuideGovernanceBlocks blocks={[role.text.definition]} />
          ) : (
            <p className="platform-muted">لا يوجد تعريف مستقل معتمد لهذا الدور.</p>
          )}
        </section>
        <section className="dashboard-contact-panel">
          <h4 className="font-heading">مع من أتواصل؟</h4>
          <div className="platform-contacts">
            {directLinks.map((link, i) => (
              <div className="platform-contact" key={i}>
                <span className="platform-contact-label">
                  {link.relation === "reports" ? "مسؤولي المباشر" : "ضمن الفريق"}
                </span>
                <div>
                  {link.vacant ? (
                    <span className="platform-contact-vacant">{link.targetTitle}: غير معيّن حاليًا</span>
                  ) : (
                    <CollapsiblePeople people={link.people} />
                  )}
                </div>
              </div>
            ))}

            {(coordPeople.length > 0 || coordVacant.length > 0) && (
              <div className="platform-contact">
                <span className="platform-contact-label">التنسيق والتواصل</span>
                <div>
                  {coordPeople.length > 0 && <CollapsiblePeople people={coordPeople} />}
                  {coordVacant.length > 0 && (
                    <p className="platform-contact-vacant mt-1">
                      غير معيّن حاليًا: {coordVacant.join("، ")}
                    </p>
                  )}
                </div>
              </div>
            )}

            {followers.length > 0 && (
              <div className="platform-contact">
                <span className="platform-contact-label">
                  التابعون لك ({followers.length.toLocaleString("ar-EG")})
                </span>
                <div>
                  <CollapsiblePeople people={followers} />
                </div>
              </div>
            )}

            {!hasAnyContact && (
              <p className="platform-muted">لا توجد جهات تواصل مسجلة لهذا التكليف.</p>
            )}
          </div>
          <div className="platform-row mt-3">
            <p className="platform-muted m-0">التنسيق والتواصل لا يعنيان التبعية، ولا يخوّلان التكليف.</p>
            <Link href="/team/people" className="team-text-button">
              عرض دليل الفريق
            </Link>
          </div>
        </section>
      </div>
      <details className="platform-details dashboard-topic">
        <summary>
          تفاصيل دوري ومسؤولياتي وصلاحياتي
          <ChevronDown size={18} />
        </summary>
        <div>
          {remaining.map((section, i) => (
            <section key={i} className="mb-5">
              <h4 className="font-heading text-brand-primary">{section.title}</h4>
              <GuideGovernanceBlocks blocks={section.blocks} />
            </section>
          ))}
          <Link href="/team/guide" className="team-text-button">
            الرجوع إلى لائحة صحوة
          </Link>
        </div>
      </details>
      {role.text.needsApproval && (
        <p className="platform-notice">
          لا يوجد نص مستقل لهذا الدور في الباب الثاني؛ يُعرض تعريف المتطوع العام إلى أن يُعتمد الربط.
        </p>
      )}
      {role.text.pendingTitles.length > 0 && (
        <p className="platform-notice">
          نص «{role.text.pendingTitles.join("، ")}» محفوظ في لائحة صحوة، ويُربط بهذه البطاقة بعد اعتماد الربط.
        </p>
      )}
    </article>
  );
}

interface Props {
  name: string;
  women?: boolean;
  roles: DashboardRole[];
  owner: boolean;
  reviewActivity: boolean;
  boardMember: boolean;
  general: StructureEntry | null;
  sections?: string[];
  children: ReactNode;
}

const DEFAULT_SECTION_ORDER = ["welcome", "role", "community", "achievements"];

export default function Dashboard({
  name,
  women = false,
  roles,
  owner,
  reviewActivity,
  boardMember,
  general,
  sections = DEFAULT_SECTION_ORDER,
  children,
}: Props) {
  const firstName = name.trim().split(/\s+/)[0];

  const renderSection = (id: string) => {
    if (id === "welcome") {
      return (
        <section key="welcome" className="platform-welcome-hero dashboard-welcome" style={{ padding: "20px 24px" }}>
          <div className="platform-welcome-main">
            <h1 className="font-heading text-xl sm:text-2xl m-0 mb-1">
              {women ? `أهلًا بكِ يا ${firstName} في صحوتكِ` : `أهلًا بك يا ${firstName} في صحوتك`}
            </h1>
            <p className="text-sm m-0">
              {women
                ? "جزاكِ الله خيرًا على ما تبذلينه من وقتكِ وجهدكِ في صحوة"
                : "جزاك الله خيرًا على ما تبذله من وقتك وجهدك في صحوة"}
            </p>
            <div className="dashboard-daily-message" style={{ marginTop: 12, paddingTop: 10 }}>
              <p className="text-xs sm:text-sm m-0 mb-1">
                <strong>قال رسول الله ﷺ:</strong>
              </p>
              <p className="dashboard-verse text-base sm:text-lg m-0 mb-1.5">
                «فوالله لأن يهدي الله بك رجلًا واحدًا خير لك من حمر النعم» — متفق عليه.
              </p>
              <p className="text-xs sm:text-sm m-0 leading-relaxed">
                {women
                  ? "لعل لقاءً ساهمتِ في إقامته، أو كلمةً ساعدتِ في إيصالها، أو جهدًا بذلتِه ولم يلتفت إليه أحد، يكون سببًا في صلاح إنسان، وأثرًا يمتد إلى ما بعد عمركِ. بارك الله في وقتكِ وعملكِ، وتقبّل منكِ."
                  : "لعل لقاءً ساهمت في إقامته، أو كلمةً ساعدت في إيصالها، أو جهدًا بذلته ولم يلتفت إليه أحد، يكون سببًا في صلاح إنسان، وأثرًا يمتد إلى ما بعد عمرك. بارك الله في وقتك وعملك، وتقبّل منك."}
              </p>
            </div>
          </div>
        </section>
      );
    }

    if (id === "role") {
      return (
        <section key="role" aria-labelledby="my-role">
          <h2 id="my-role" className="platform-section-title font-heading mt-0">
            دوري في صحوة
          </h2>
          {reviewActivity && (
            <p className="platform-notice">
              صلاحيات العمل معلّقة بسبب حالة النشاط. يُرجى مراجعة تكليفك مع مسؤولك.
            </p>
          )}
          {roles.length ? (
            <div className="dashboard-roles">
              {roles.map((role) => (
                <RoleCard key={role.id} role={role} />
              ))}
            </div>
          ) : (
            <>
              <p className="platform-muted">
                {owner ? "حساب إدارة المنصة" : "لم يُسند إليك دور تنظيمي بعد."}
              </p>
              {!owner && general && <Topic title={general.title} blocks={general.blocks} wide />}
            </>
          )}
          <div className="platform-row mt-4">
            <Link className="team-text-button" href="/team/guide">
              {boardMember
                ? "مجلس الإدارة المركزي واتخاذ القرار — لائحة صحوة"
                : "الهيكل وقواعد اتخاذ القرار — لائحة صحوة"}
            </Link>
          </div>
        </section>
      );
    }

    if (id === "community") {
      return <div key="community">{children}</div>;
    }

    if (id === "achievements" && !owner) {
      return (
        <section key="achievements" aria-label="مسيرة عطائك في صحوة">
          <Link
            href="/team/account?tab=achievements"
            className="platform-card flex flex-wrap items-center justify-between gap-3 py-4 px-5 hover:border-[#D6AD63] transition-colors"
          >
            <div>
              <strong className="font-heading text-base text-brand-primary block">مسيرة عطائك في صحوة</strong>
              <p className="platform-muted text-xs sm:text-sm m-0 mt-0.5">
                عرض مساهماتك وأوسمتك وشهادات المشاركة.
              </p>
            </div>
            <span className="team-text-button">إنجازاتي ←</span>
          </Link>
        </section>
      );
    }

    if (id === "forms") {
      return (
        <section key="forms" aria-label="النماذج">
          <Link
            href="/team/forms"
            className="platform-card flex flex-wrap items-center justify-between gap-3 py-4 px-5 hover:border-[#D6AD63] transition-colors"
          >
            <div>
              <strong className="font-heading text-base text-brand-primary block">النماذج والطلبات</strong>
              <p className="platform-muted text-xs sm:text-sm m-0 mt-0.5">
                شارك أفكارك ومبادراتك وتابع حالة طلباتك.
              </p>
            </div>
            <span className="team-text-button">فتح النماذج ←</span>
          </Link>
        </section>
      );
    }

    return null;
  };

  return <div className="space-y-7">{sections.map(renderSection)}</div>;
}
