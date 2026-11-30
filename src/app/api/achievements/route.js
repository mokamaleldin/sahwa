import {createAchievementsHandler} from "../../../../server/achievements-api.js";
import {teamStore} from "../../../../server/team-store.js";
import {platformStore} from "../../../../server/platform/store.js";
import {achievementStore} from "../../../../server/platform/achievements.js";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const handler=createAchievementsHandler(teamStore,platformStore,achievementStore);
export const GET=handler;
export const POST=handler;
