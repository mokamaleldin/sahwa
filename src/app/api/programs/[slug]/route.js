import { createProgramDetailHandler } from "../../../../../server/programs-api.js";
import { teamStore } from "../../../../../server/team-store.js";
import { platformStore } from "../../../../../server/platform/store.js";
import { programStore } from "../../../../../server/programs/store.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handle = createProgramDetailHandler(teamStore, platformStore, programStore);
export async function GET(request, context) {
  const { slug } = await context.params;
  return handle(request, slug);
}
export async function POST(request, context) {
  const { slug } = await context.params;
  return handle(request, slug);
}
