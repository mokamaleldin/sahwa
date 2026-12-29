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


const Home: React.FC<{
  volunteerConfig?: HomeVolunteerConfig;
}> = ({
  volunteerConfig = DEFAULT_HOME_VOLUNTEER_CONFIG,
}) => {
  const placement = volunteerConfig.placement || "bottom";
  return (
    <main className="app-shell">
      <HeroSection />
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
