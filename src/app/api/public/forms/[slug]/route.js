import { createPublicFormHandler } from "../../../../../../server/forms-api.js";
import { platformStore } from "../../../../../../server/platform/store.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handle = createPublicFormHandler(platformStore);

export async function GET(request, context) {
  const { slug } = await context.params;
  return handle(request, slug);
}

export async function POST(request, context) {
  const { slug } = await context.params;
  return handle(request, slug);
}
