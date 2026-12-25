import Link from "next/link";
import ProjectImage from "@/components/projects/ProjectImage";
import ProjectPicture from "@/components/projects/ProjectPicture";
import { parseTechnologies } from "@/lib/skills";
import type { IProject } from "@/types";
import styles from "./Showcase.module.css";

/**
 * On wide screens every picture sticks to the same spot, and the next one
 * slides up over it as its text scrolls past. Elsewhere it is a plain list.
 */
export default function Showcase({ projects }: { projects: IProject[] }) {
  return (
    <section aria-labelledby="projects-title" className="wrap py-20 lg:py-32">
      <div className="mb-10 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 lg:mb-14">
        <h2 id="projects-title" className="heading text-title">
          Projects
        </h2>
        <Link href="/project" className="link py-2">
          All projects
        </Link>
      </div>
      <ul className={styles.list}>
        {projects.map((project, i) => {
          const href = `/project/${project._id}`;
          return (
            <li key={project._id} className="lg:contents">
              <div
                className={styles.picture}
                style={{ gridRow: `${i + 1} / ${projects.length + 1}` }}
              >
                <Link
                  href={href}
                  aria-hidden
                  tabIndex={-1}
                  className={styles.frame}
                >
                  <ProjectPicture id={project._id}>
                    <ProjectImage
                      project={project}
                      crop="aspect-[16/10] lg:aspect-auto lg:h-full"
                      sizes="(min-width: 1440px) 800px, (min-width: 1024px) 58vw, 100vw"
                    />
                  </ProjectPicture>
                </Link>
              </div>
              <div className={styles.cell} style={{ gridRow: i + 1 }}>
                <div className={styles.text}>
                  <h3 className="heading text-heading [overflow-wrap:anywhere] lg:text-title">
                    <Link
                      href={href}
                      className="decoration-2 underline-offset-[0.16em] hover:underline"
                    >
                      {project.title}
                    </Link>
                  </h3>
                  <p className="mt-3 max-w-text lg:text-lead">{project.info}</p>
                  <p className="mt-3 max-w-text text-small text-soft lg:mt-5">
                    {parseTechnologies(project.technology).join(", ")}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
