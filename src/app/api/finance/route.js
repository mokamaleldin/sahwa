import { createFinanceHandler } from "../../../../server/finance-api.js";
import { teamStore } from "../../../../server/team-store.js";
import { platformStore } from "../../../../server/platform/store.js";
import { financeStore } from "../../../../server/platform/finance-store.js";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const handle=createFinanceHandler(teamStore,platformStore,financeStore);
export const GET=handle;
export const POST=handle;
