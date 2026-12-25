import Image from "next/image";
import WavingFlag from "@/components/flags/WavingFlag";
import TransitionLink from "@/components/motion/TransitionLink";
import Unfurl from "@/components/motion/Unfurl";
import { flagFor } from "@/lib/flags";
import { parseTechnologies } from "@/lib/skills";
import type { IProject } from "@/types";
import styles from "./ProjectRows.module.css";

/**
 * Full-bleed rows on the same six columns as the name wall: the project's
 * flag, then its text, then the screenshot.
 */
export default function ProjectRows({ projects }: { projects: IProject[] }) {
  return (
    <section aria-labelledby="projects-title">
      <div className="wrap flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 pb-8 lg:pb-12">
        <h2 id="projects-title" className="hull text-title">
          Projects
        </h2>
        <p className="text-soft">Each one flies the flag of its first letter.</p>
      </div>

      <ul className="mx-auto max-w-[120rem]">
        {projects.map((project) => {
          const flag = flagFor(project.title);
          return (
            <li key={project._id}>
              <TransitionLink
                href={`/project/${project._id}`}
                flag={flag}
                className={`${styles.row} grid grid-cols-3 pb-14 sm:grid-cols-6 sm:pb-0`}
              >
                <div className="aspect-square">
                  <WavingFlag letter={flag} />
                </div>
                <div className="col-span-2 self-center px-5 sm:self-start sm:px-6 sm:py-2 lg:px-8 lg:py-6">
                  <h3
                    className={`${styles.title} hull text-heading [overflow-wrap:anywhere] lg:text-title`}
                  >
                    {project.title}
                  </h3>
                  <p className="mt-2 hidden max-w-text sm:line-clamp-3 lg:mt-4 lg:text-lead">
                    {project.info}
                  </p>
                  <p className="mt-3 hidden max-w-text text-small text-soft lg:block">
                    {parseTechnologies(project.technology).join(", ")}
                  </p>
                </div>
                <div className="col-span-3">
                  <Unfurl className="relative aspect-[16/10]">
                    <Image
                      src={project.image?.link || "/code.png"}
                      alt=""
                      fill
                      sizes="(min-width: 640px) 50vw, 100vw"
                      className="object-cover object-top"
                    />
                  </Unfurl>
                  <p className="px-5 pt-4 sm:hidden">{project.info}</p>
                </div>
              </TransitionLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
