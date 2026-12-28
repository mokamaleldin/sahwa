import React from "react";
import Link from "next/link";
import { ArrowUpLeft, HeartHandshake } from "lucide-react";

export interface HomeVolunteerConfig {
  enabled: boolean;
  formSlug: string;
  eyebrow: string;
  title: string;
  description: string;
  buttonText: string;
  placement: string;
}

export const DEFAULT_HOME_VOLUNTEER_CONFIG: HomeVolunteerConfig = {
  enabled: true,
  formSlug: "volunteer",
  eyebrow: "كُنْ جُزْءًا مِنَ الأَثَرِ",
  title: "فرصة للتطوع في صحوة",
  description: "انضم إلى فريق صحوة الطلابي وكن شريكًا في صناعة الأثر.",
  buttonText: "فرصة للتطوع في صحوة",
  placement: "bottom",
};

const VolunteerSection: React.FC<{ config?: HomeVolunteerConfig }> = ({ config = DEFAULT_HOME_VOLUNTEER_CONFIG }) => {
  if (!config.enabled) return null;
  const href = `/forms/${encodeURIComponent(config.formSlug || "volunteer")}`;
  return (
    <section id="volunteer" className="py-14 sm:py-20 bg-transparent">
      <div className="page-container max-w-xl text-center">
        <div className="section-card p-8 sm:p-10 border border-[#752026]/15 flex flex-col items-center">
          <div className="w-12 h-12 rounded-full bg-[#D6AD63]/15 text-[#752026] flex items-center justify-center mb-5">
            <HeartHandshake size={24} aria-hidden="true" />
          </div>

          <span className="section-divider mb-4"></span>

          <h2 className="text-2xl sm:text-3xl font-heading font-bold text-[#752026] mb-3">
            {config.eyebrow || DEFAULT_HOME_VOLUNTEER_CONFIG.eyebrow}
          </h2>

          <p className="text-base sm:text-lg text-[#350E15]/90 mb-2 font-medium">
            {config.title || DEFAULT_HOME_VOLUNTEER_CONFIG.title}
          </p>

          {config.description && (
            <p className="text-sm text-[#350E15]/75 mb-7 max-w-md leading-relaxed">
              {config.description}
            </p>
          )}

          <Link
            href={href}
            className="tap-target inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#752026] text-[#F2E9E2] font-medium text-sm sm:text-base shadow-sm hover:bg-[#350E15] transition-all duration-200"
          >
            <span>{config.buttonText || DEFAULT_HOME_VOLUNTEER_CONFIG.buttonText}</span>
            <ArrowUpLeft size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
};

export default VolunteerSection;
