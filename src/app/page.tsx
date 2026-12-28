import type { Metadata } from "next";
import View from "../views/Home";
import StructuredData from "../components/StructuredData";
import { HOME_DESCRIPTION, SITE_URL, pageMetadata } from "../lib/seo";
import { platformStore } from "../../server/platform/store.js";
import { DEFAULT_HOME_VOLUNTEER_CONFIG, type HomeVolunteerConfig } from "../components/Home/VolunteerSection";

import { programStore } from "../../server/programs/store.js";
import type { HomeProgramSpotlight } from "../views/Home";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "أنشطة طلابية ومجتمع طلابي في إسطنبول",
    description: HOME_DESCRIPTION,
    path: "/",
  }),
  title: { absolute: "صحوة | أنشطة طلابية ومجتمع طلابي في إسطنبول" },
};

export default async function Page() {
  let volunteerConfig: HomeVolunteerConfig = DEFAULT_HOME_VOLUNTEER_CONFIG;
  let featuredPrograms: HomeProgramSpotlight[] = [];
  try {
    const [saved, programs] = await Promise.all([
      platformStore.setting("public.homeVolunteerForm", DEFAULT_HOME_VOLUNTEER_CONFIG),
      programStore.listPrograms({ publicOnly: true }),
    ]);
    if (saved && typeof saved === "object") {
      volunteerConfig = { ...DEFAULT_HOME_VOLUNTEER_CONFIG, ...saved };
    }
    featuredPrograms = (programs as Array<HomeProgramSpotlight & { showOnHome?: boolean }>)
      .filter((p) => p.showOnHome)
      .map((p) => ({
        slug: p.slug,
        name: p.name,
        subtitle: p.subtitle,
        description: p.description,
        status: p.status,
      }));
  } catch {
    // Fallback to default config if DB is unavailable
  }

  return (
    <>
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          "@id": SITE_URL + "/#webpage",
          url: SITE_URL + "/",
          name: "صحوة | أنشطة طلابية ومجتمع طلابي في إسطنبول",
          description: HOME_DESCRIPTION,
          inLanguage: "ar",
          isPartOf: { "@id": SITE_URL + "/#website" },
          about: { "@id": SITE_URL + "/#organization" },
        }}
      />
      <View volunteerConfig={volunteerConfig} featuredPrograms={featuredPrograms} />
    </>
  );
}
