import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicFormView, { type PublicFormData } from "../../../views/PublicFormView";
import { platformStore } from "../../../../server/platform/store.js";
import { formOpenNow, retired } from "../../../../server/platform/form-policy.js";
import { hydrateFields, resolveDynamicOptions } from "../../../../server/forms-api.js";
import { pageMetadata } from "../../../lib/seo";

export const dynamic = "force-dynamic";

async function loadPublicForm(slug: string): Promise<PublicFormData | null> {
  try {
    const form = await platformStore.formBySlug(slug.trim().toLowerCase());
    if (!form || retired(form) || form.formType !== "public" || form.isTemplate) return null;
    const dynamicOptions = await resolveDynamicOptions(platformStore);
    return {
      id: form.id,
      slug: form.slug,
      title: form.title,
      description: form.description || "",
      logoUrl: form.logoUrl || "",
      privacyNotice: form.privacyNotice || "",
      successMessage: form.successMessage || "تم استلام ردك بنجاح، شكرًا لمشاركتك.",
      status: form.status || "published",
      open: formOpenNow(form),
      fields: hydrateFields(form.fields, dynamicOptions),
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const form = await loadPublicForm(slug);
  if (!form) return { title: "نموذج غير موجود" };
  return pageMetadata({
    title: form.title,
    description: form.description || "نموذج إلكتروني عبر منصة صحوة",
    path: `/forms/${form.slug}`,
  });
}

export default async function PublicFormPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const form = await loadPublicForm(slug);
  if (!form) notFound();
  return <PublicFormView form={form} />;
}
