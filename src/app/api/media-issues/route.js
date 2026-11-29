import {createMediaHandler} from "../../../../server/media-api.js";
import {teamStore} from "../../../../server/team-store.js";
import {platformStore} from "../../../../server/platform/store.js";
import {mediaStore} from "../../../../server/platform/media-store.js";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const handler=createMediaHandler(teamStore,platformStore,mediaStore);
export const GET=handler;
export const POST=handler;
