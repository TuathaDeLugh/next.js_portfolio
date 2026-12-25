import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageFade from "@/components/layout/PageFade";
import NextProject from "@/components/projects/NextProject";
import ProjectFacts from "@/components/projects/ProjectFacts";
import ProjectImage from "@/components/projects/ProjectImage";
import ProjectPicture from "@/components/projects/ProjectPicture";
import ProjectWriteUp from "@/components/projects/ProjectWriteUp";
import { truncateText } from "@/lib/text";
import { getProjects } from "@/server/queries/projects";

export const revalidate = 60;

interface ProjectPageProps {
  params: Promise<{ id: string }>;
}

/** The project and the one after it. Archived projects are not in the list. */
const loadProject = cache(async (id: string) => {
  const projects = await getProjects();
  const index = projects.findIndex((project) => project._id === id);
  if (index < 0) return null;
  return {
    project: projects[index],
    next:
      projects.length > 1 ? projects[(index + 1) % projects.length] : undefined,
  };
});

export async function generateStaticParams() {
  return (await getProjects()).map(({ _id }) => ({ id: _id }));
}

export async function generateMetadata({
  params,
}: ProjectPageProps): Promise<Metadata> {
  const found = await loadProject((await params).id);
  if (!found) return { title: "Project not found" };
  const { title, info, summary } = found.project;
  return { title, description: truncateText(info || summary, 160) };
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const found = await loadProject((await params).id);
  if (!found) notFound();
  const { project, next } = found;
  const { title, info, summary, github } = project;
  const demo = project.livedemo === "/" ? "" : project.livedemo;

  return (
    <PageFade>
      <article className="wrap pb-20 pt-10 lg:pb-32 lg:pt-16">
        <header className="mb-10 flex flex-col gap-x-12 gap-y-8 lg:mb-14 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h1 className="heading text-title">{title}</h1>
            {info && <p className="mt-4 max-w-text text-lead">{info}</p>}
          </div>
          {(demo || github) && (
            <div className="flex shrink-0 flex-wrap gap-3">
              {demo && (
                <a
                  href={demo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                >
                  Visit site
                </a>
              )}
              {github && (
                <a
                  href={github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                >
                  View code
                </a>
              )}
            </div>
          )}
        </header>

        <ProjectPicture id={project._id}>
          <ProjectImage
            project={project}
            sizes="(min-width: 1440px) 1344px, 100vw"
            preload
          />
        </ProjectPicture>

        <div className="mt-12 grid gap-x-8 gap-y-12 md:grid-cols-12 lg:mt-20">
          <div className="min-w-0 md:col-span-7 xl:col-span-9">
            {summary && <ProjectWriteUp summary={summary} />}
          </div>
          <div className="min-w-0 md:col-span-4 md:col-start-9 lg:sticky lg:top-28 lg:self-start xl:col-span-3 xl:col-start-10">
            <ProjectFacts
              project={project}
              links={[demo, github].filter(Boolean)}
            />
          </div>
        </div>
      </article>
      {next && <NextProject project={next} />}
    </PageFade>
  );
}
