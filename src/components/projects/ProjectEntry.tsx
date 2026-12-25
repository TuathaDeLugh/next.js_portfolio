import Link from "next/link";
import { formatYear } from "@/lib/dates";
import { parseTechnologies } from "@/lib/skills";
import { IProject } from "@/types";
import ProjectImage from "./ProjectImage";
import ProjectPicture from "./ProjectPicture";

/** wide: full measure. large and small: the two halves of an uneven pair. */
export type EntryLayout = "wide" | "large" | "small";

const LAYOUTS: Record<
  EntryLayout,
  { link: string; crop: string; sizes: string; text: string; title: string }
> = {
  wide: {
    link: "",
    crop: "aspect-[16/10]",
    sizes: "(min-width: 1440px) 1344px, 100vw",
    text: "grid gap-x-8 gap-y-3 lg:grid-cols-2",
    title: "sm:text-title",
  },
  large: {
    link: "md:row-span-2 md:grid md:grid-rows-subgrid md:col-span-7",
    crop: "aspect-[16/10]",
    sizes: "(min-width: 1440px) 770px, (min-width: 768px) 56vw, 100vw",
    text: "grid content-start gap-y-3",
    title: "",
  },
  small: {
    link: "md:row-span-2 md:grid md:grid-rows-subgrid md:col-span-5",
    crop: "aspect-video",
    sizes: "(min-width: 1440px) 540px, (min-width: 768px) 40vw, 100vw",
    text: "grid content-start gap-y-3",
    title: "",
  },
};

export default function ProjectEntry({
  project,
  layout,
  preload,
}: {
  project: IProject;
  layout: EntryLayout;
  preload?: boolean;
}) {
  const { title, info, technology, createdAt } = project;
  const look = LAYOUTS[layout];
  const year = formatYear(createdAt);
  const technologies = parseTechnologies(technology).join(", ");

  return (
    <article className={`group relative gap-y-0 ${look.link}`}>
      <div className={`self-end ${preload ? "" : "reveal"}`}>
        <ProjectPicture id={project._id}>
          <ProjectImage
            project={project}
            crop={look.crop}
            sizes={look.sizes}
            preload={preload}
          />
        </ProjectPicture>
      </div>
      <div className={`min-w-0 pt-5 [overflow-wrap:anywhere] ${look.text}`}>
        <div>
          <h2
            className={`heading text-heading decoration-2 underline-offset-[0.16em] group-hover:underline ${look.title}`}
          >
            {/* The link covers the whole entry */}
            <Link
              href={`/project/${project._id}`}
              className="after:absolute after:inset-0"
            >
              {title}
            </Link>
          </h2>
          {info && <p className="mt-2 max-w-text">{info}</p>}
        </div>
        <p className="max-w-text text-small text-soft lg:pt-2">
          {year && `${year}. `}
          {technologies && `Built with ${technologies}.`}
        </p>
      </div>
    </article>
  );
}
