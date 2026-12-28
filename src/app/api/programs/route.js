import { createProgramsListHandler } from "../../../../server/programs-api.js";
import { programStore } from "../../../../server/programs/store.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = createProgramsListHandler(programStore);
