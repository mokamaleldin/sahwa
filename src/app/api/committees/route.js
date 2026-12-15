import { createCommitteeHandler } from "../../../../server/committees-api.js";
import { createCommitteeStore } from "../../../../server/platform/committees.js";
import { stores } from "../../../../server/platform/stores.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handler = createCommitteeHandler(stores, createCommitteeStore());
export const GET = handler;
export const POST = handler;
