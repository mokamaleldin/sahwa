import type { Metadata } from "next";
import Register from "../../views/Register";
import { pageMetadata } from "../../lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "إنشاء حساب طلابي",
  description: "أنشئ حسابك الطلابي في منصة صحوة للمشاركة في برنامج رمضان والبرامج الطلابية.",
  path: "/register",
});

export default function Page() {
  return <Register />;
}
