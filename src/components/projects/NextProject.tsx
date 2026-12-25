import TransitionLink from "@/components/motion/TransitionLink";
import { flagFor } from "@/lib/flags";
import { IProject } from "@/types";
import ProjectFlag from "./ProjectFlag";

export default function NextProject({ project }: { project: IProject }) {
  return (
    <TransitionLink
      href={`/project/${project._id}`}
      flag={flagFor(project.title)}
      className="group block bg-flag-yellow text-flag-navy -outline-offset-8 outline-flag-navy"
    >
      <div className="wrap flex flex-col gap-6 py-12 sm:flex-row sm:items-center sm:gap-10 lg:gap-16 lg:py-20">
        <ProjectFlag
          title={project.title}
          className="size-24 sm:size-36 lg:size-52"
        />
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="hull text-title">
            Next project:{" "}
            <span className="block decoration-[0.09em] underline-offset-[0.14em] group-hover:underline group-focus-visible:underline">
              {project.title}
            </span>
          </h2>
          {project.info && (
            <p className="mt-4 max-w-text text-lead">{project.info}</p>
          )}
        </div>
      </div>
    </TransitionLink>
  );
}
