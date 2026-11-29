import {redirect} from "next/navigation";
import {requirePageActor} from "../../../../../server/page-auth";
import {mediaIssueAccess} from "../../../../../server/platform/access.js";
import MediaIssues from "../../../../views/platform/MediaIssues";
export const metadata={title:"بنك القضايا والأفكار الإعلامية"};
export default async function Page(){const actor=await requirePageActor();if(!mediaIssueAccess(actor).view)redirect("/team");return <MediaIssues/>;}
