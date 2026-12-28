import { requirePageActor } from "../../../../server/page-auth";
import ProgramsAdmin from "../../../views/platform/ProgramsAdmin";

export const metadata = { title: "إدارة البرامج التفاعلية" };

export default async function Page() {
  await requirePageActor({
    permission: [
      "programs.manage",
      "programs.content",
      "programs.participants",
      "programs.competitions",
      "programs.points",
      "programs.settings",
    ],
  });
  return <ProgramsAdmin />;
}
