import Background from "@/components/home/Background";
import ContactFlag from "@/components/home/ContactFlag";
import Intro from "@/components/home/Intro";
import NameWall from "@/components/home/NameWall";
import ProjectRows from "@/components/home/ProjectRows";
import Services from "@/components/home/Services";
import Standards from "@/components/home/Standards";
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
    <>
      <NameWall />
      <Intro />
      <ProjectRows projects={projects} />
      <Services services={services} />
      <Standards standards={standards} />
      <Background experience={experience} skills={skills} />
      <ContactFlag />
    </>
  );
}
