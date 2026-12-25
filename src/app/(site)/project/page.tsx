import type { Metadata } from "next";
import ProjectList from "@/components/projects/ProjectList";
import { getProjects } from "@/server/queries/projects";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Projects",
  description: "Web apps and tools built by Umang Sailor, newest first.",
};

export default async function ProjectsPage() {
  const projects = await getProjects();
  return (
    <div className="wrap pb-20 pt-10 lg:pb-32 lg:pt-16">
      <h1 className="hull text-title">Projects</h1>
      <p className="mb-10 mt-4 max-w-text text-lead text-soft lg:mb-16">
        Things I have built, newest first, each flying the signal flag for its
        first letter.
      </p>
      <ProjectList projects={projects} />
    </div>
  );
}
