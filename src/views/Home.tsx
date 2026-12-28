"use client";

import React from "react";
import HeroSection from "../components/Home/HeroSection";
import DefinitionSection from "../components/Home/DefinitionSection";
import VisionSection from "../components/Home/VisionSection";
import PillarsSection from "../components/Home/PillarsSection";
import VolunteerSection, {
  DEFAULT_HOME_VOLUNTEER_CONFIG,
  type HomeVolunteerConfig,
} from "../components/Home/VolunteerSection";

import { Link } from "../lib/navigation";
import { Sparkles, ArrowLeft } from "lucide-react";

export interface HomeProgramSpotlight {
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  status: string;
}

const Home: React.FC<{
  volunteerConfig?: HomeVolunteerConfig;
  featuredPrograms?: HomeProgramSpotlight[];
}> = ({
  volunteerConfig = DEFAULT_HOME_VOLUNTEER_CONFIG,
  featuredPrograms = [],
}) => {
  const placement = volunteerConfig.placement || "bottom";
  return (
    <main className="app-shell">
      <HeroSection />
      {featuredPrograms.length > 0 && (
        <section className="page-container py-8 sm:py-12" aria-label="البرامج التفاعلية">
          <div className="grid gap-4">
            {featuredPrograms.map((prog) => {
              const href = prog.slug === "ramadan" ? "/ramadan" : `/programs/${prog.slug}`;
              return (
                <div
                  key={prog.slug}
                  className="section-card p-6 sm:p-8 border border-[#D6AD63]/35 bg-gradient-to-l from-[#752026] to-[#4A1219] text-[#F2E9E2] shadow-lg"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="space-y-2 max-w-2xl">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D6AD63]/20 text-[#F4D99F] px-3 py-1 text-xs font-semibold">
                        <Sparkles size={14} aria-hidden="true" />
                        {prog.status === "coming_soon" ? "قريبًا في صحوة" : "برنامج تفاعلي متاح الآن"}
                      </span>
                      <h2 className="text-2xl sm:text-3xl font-bold text-[#F2E9E2]">{prog.name}</h2>
                      {prog.subtitle && <p className="text-sm sm:text-base text-[#F2E9E2]/90">{prog.subtitle}</p>}
                    </div>
                    <div className="flex flex-wrap gap-3 shrink-0">
                      <Link
                        to={href}
                        className="tap-target inline-flex items-center gap-2 rounded-xl bg-[#D6AD63] px-5 py-3 text-sm font-bold text-[#350E15] hover:bg-[#e5c17d] transition-colors"
                      >
                        اكتشف البرنامج وشارك الآن
                        <ArrowLeft size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {placement === "after-hero" && <VolunteerSection config={volunteerConfig} />}
      <DefinitionSection />
      <VisionSection />
      {placement === "after-vision" && <VolunteerSection config={volunteerConfig} />}
      <PillarsSection />
      {placement !== "after-hero" && placement !== "after-vision" && (
        <VolunteerSection config={volunteerConfig} />
      )}
    </main>
  );
};

export default Home;
