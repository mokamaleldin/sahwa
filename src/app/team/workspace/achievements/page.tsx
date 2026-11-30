import {requirePageActor} from "../../../../../server/page-auth";
import AchievementManager from "../../../../views/platform/AchievementManager";
export const metadata={title:"التقدير والإنجازات"};
export default async function Page(){await requirePageActor({permission:"achievements.manage"});return <AchievementManager/>;}
