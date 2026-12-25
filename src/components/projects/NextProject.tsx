import Link from "next/link";
import { IProject } from "@/types";
import ProjectImage from "./ProjectImage";
import ProjectPicture from "./ProjectPicture";

export default function NextProject({ project }: { project: IProject }) {
  return (
    <Link
      href={`/project/${project._id}`}
      className="group block bg-brand text-white -outline-offset-8 focus-visible:outline-white"
    >
      <div className="wrap grid gap-8 py-14 md:grid-cols-12 md:items-center lg:gap-12 lg:py-24">
        <div className="min-w-0 [overflow-wrap:anywhere] md:col-span-6">
          <h2 className="heading text-title">
            <span className="block text-lead font-normal tracking-normal text-brand-soft">
              Next project
            </span>{" "}
            <span className="mt-2 block decoration-2 underline-offset-[0.16em] group-hover:underline group-focus-visible:underline">
              {project.title}
            </span>
          </h2>
          {project.info && (
            <p className="mt-4 max-w-text text-lead text-brand-soft">
              {project.info}
            </p>
          )}
        </div>
        <div className="md:col-span-6 lg:col-span-5 lg:col-start-8">
          <ProjectPicture id={project._id}>
            <ProjectImage
              project={project}
              crop="aspect-[16/10]"
              sizes="(min-width: 1440px) 530px, (min-width: 768px) 45vw, 100vw"
            />
          </ProjectPicture>
        </div>
      </div>
    </Link>
  );
}
