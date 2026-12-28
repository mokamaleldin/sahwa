import type { Metadata } from "next";
import RamadanProgram from "../../../views/RamadanProgram";
import { pageMetadata } from "../../../lib/seo";
import { programStore } from "../../../../server/programs/store.js";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const program = await programStore.getProgramBySlug(slug);
    if (program) {
      return pageMetadata({
        title: program.name,
        description: program.subtitle || program.description || "برامج صحوة الطلابية.",
        path: `/programs/${program.slug}`,
      });
    }
  } catch {
    /* fallback */
  }
  return pageMetadata({
    title: "برامج صحوة",
    description: "البرامج الطلابية التفاعلية في منصة صحوة.",
    path: `/programs/${slug}`,
  });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <RamadanProgram slug={slug} />;
}
