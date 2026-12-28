import { createPasswordResetHandler } from "../../../../../server/public-auth-api.js";
import { teamStore } from "../../../../../server/team-store.js";
import { platformStore } from "../../../../../server/platform/store.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handle = createPasswordResetHandler(teamStore, platformStore);
export const POST = handle;
