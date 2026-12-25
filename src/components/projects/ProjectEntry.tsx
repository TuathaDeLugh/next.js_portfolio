import TransitionLink from "@/components/motion/TransitionLink";
import Unfurl from "@/components/motion/Unfurl";
import { formatYear } from "@/lib/dates";
import { flagFor } from "@/lib/flags";
import { parseTechnologies } from "@/lib/skills";
import { IProject } from "@/types";
import ProjectFlag from "./ProjectFlag";
import ProjectImage from "./ProjectImage";

/**
 * wide: full measure, caption beneath.
 * side: eight columns, with the flag flying off the picture's right edge.
 * large and small: the two halves of an uneven pair.
 */
export type EntryLayout = "wide" | "side" | "large" | "small";

const LAYOUTS: Record<
  EntryLayout,
  {
    link: string;
    picture: string;
    crop: string;
    sizes: string;
    caption: string;
    flag: string;
    text: string;
    title: string;
  }
> = {
  wide: {
    link: "",
    picture: "",
    crop: "aspect-[16/10] md:aspect-[2/1]",
    sizes: "(min-width: 1440px) 1344px, 100vw",
    caption: "flex gap-5 lg:gap-8",
    flag: "size-20 sm:size-28 lg:size-40",
    text: "grid flex-1 content-start gap-x-8 gap-y-3 lg:grid-cols-2 lg:pt-7",
    title: "sm:text-title",
  },
  side: {
    link: "lg:grid lg:grid-cols-12",
    picture: "lg:col-span-8",
    crop: "aspect-[3/2]",
    sizes: "(min-width: 1440px) 896px, (min-width: 1024px) 62vw, 100vw",
    caption: "flex gap-5 lg:col-span-4 lg:flex-col lg:justify-between lg:gap-8",
    flag: "size-20 sm:size-28 lg:size-40",
    text: "grid flex-1 content-start gap-y-3 lg:flex-none lg:pl-8",
    title: "sm:text-title",
  },
  large: {
    link: "md:row-span-2 md:grid md:grid-rows-subgrid md:col-span-7",
    picture: "self-end",
    crop: "aspect-[16/10]",
    sizes: "(min-width: 1440px) 770px, (min-width: 768px) 56vw, 100vw",
    caption: "flex gap-5",
    flag: "size-20 lg:size-28",
    text: "grid flex-1 content-start gap-y-2",
    title: "",
  },
  small: {
    link: "md:row-span-2 md:grid md:grid-rows-subgrid md:col-span-5",
    picture: "self-end",
    crop: "aspect-video",
    sizes: "(min-width: 1440px) 540px, (min-width: 768px) 40vw, 100vw",
    caption: "flex gap-5 md:gap-4 lg:gap-5",
    flag: "size-20 md:size-16 lg:size-28",
    text: "grid flex-1 content-start gap-y-2",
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
  const titleId = `project-${project._id}`;
  const year = formatYear(createdAt);
  const technologies = parseTechnologies(technology).join(", ");

  return (
    <TransitionLink
      href={`/project/${project._id}`}
      flag={flagFor(title)}
      aria-labelledby={titleId}
      className={`group block gap-y-0 ${look.link}`}
    >
      <Unfurl className={look.picture}>
        <ProjectImage
          project={project}
          crop={look.crop}
          sizes={look.sizes}
          preload={preload}
        />
      </Unfurl>
      <div className={look.caption}>
        <ProjectFlag title={title} className={look.flag} />
        <div className={`min-w-0 pt-4 [overflow-wrap:anywhere] ${look.text}`}>
          <div>
            <h2
              id={titleId}
              className={`hull text-heading decoration-action decoration-[0.09em] underline-offset-[0.14em] group-hover:underline group-focus-visible:underline ${look.title}`}
            >
              {title}
            </h2>
            {info && <p className="mt-2 max-w-text">{info}</p>}
          </div>
          <p className="max-w-text text-small text-soft lg:pt-2">
            {year && `${year}. `}
            {technologies && `Built with ${technologies}.`}
          </p>
        </div>
      </div>
    </TransitionLink>
  );
}
