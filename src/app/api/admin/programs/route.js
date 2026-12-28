import { createProgramsAdminHandler } from "../../../../../server/programs-admin-api.js";
import { teamStore } from "../../../../../server/team-store.js";
import { platformStore } from "../../../../../server/platform/store.js";
import { programStore } from "../../../../../server/programs/store.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handle = createProgramsAdminHandler(teamStore, platformStore, programStore);
export const GET = handle;
export const POST = handle;
