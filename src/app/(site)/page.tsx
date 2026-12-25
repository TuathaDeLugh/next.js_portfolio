import Background from "@/components/home/Background";
import Hero from "@/components/home/Hero";
import Services from "@/components/home/Services";
import Showcase from "@/components/home/Showcase";
import Standards from "@/components/home/Standards";
import ContactBand from "@/components/layout/ContactBand";
import PageFade from "@/components/layout/PageFade";
import { getExperience } from "@/server/queries/experience";
import { getProjects } from "@/server/queries/projects";
import { getServices } from "@/server/queries/services";
import { getSkills } from "@/server/queries/skills";
import { getStandards } from "@/server/queries/standards";

export const revalidate = 60;

export default async function HomePage() {
  const [projects, services, standards, experience, skills] = await Promise.all([
    getProjects(),
    getServices(),
    getStandards(),
    getExperience(),
    getSkills(),
  ]);

  return (
    <PageFade>
      <Hero />
      <Showcase projects={projects} />
      <Services services={services} />
      <Background experience={experience} skills={skills} />
      <Standards standards={standards} />
      <ContactBand />
    </PageFade>
  );
}
