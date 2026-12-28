import type { Metadata } from "next";
import StudentAccount from "../../views/StudentAccount";
import { pageMetadata } from "../../lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "حسابي",
  description: "إدارة حسابك الشخصي ومشاركاتك في برامج صحوة.",
  path: "/account",
});

export default function Page() {
  return <StudentAccount />;
}
