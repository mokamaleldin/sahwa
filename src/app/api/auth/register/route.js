import { createRegisterHandler } from "../../../../../server/public-auth-api.js";
import { teamStore } from "../../../../../server/team-store.js";
import { platformStore } from "../../../../../server/platform/store.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handle = createRegisterHandler(teamStore, platformStore);
export const GET = handle;
export const POST = handle;
