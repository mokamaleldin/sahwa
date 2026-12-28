import type { Metadata } from "next";
import RamadanProgram from "../../views/RamadanProgram";
import { pageMetadata } from "../../lib/seo";
import { programStore } from "../../../server/programs/store.js";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const program = await programStore.getProgramBySlug("ramadan");
    if (program) {
      return pageMetadata({
        title: program.name,
        description: program.subtitle || program.description || "برنامج صحوة الرمضاني للجامعات في تركيا.",
        path: "/ramadan",
      });
    }
  } catch {
    /* fallback metadata */
  }
  return pageMetadata({
    title: "برنامج صحوة الرمضاني",
    description: "منافسة طلابية يومية تجمع جامعات تركيا في رمضان.",
    path: "/ramadan",
  });
}

export default function Page() {
  return <RamadanProgram slug="ramadan" />;
}
