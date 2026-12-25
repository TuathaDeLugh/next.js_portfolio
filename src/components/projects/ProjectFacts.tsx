import { Fragment } from "react";
import { formatYear } from "@/lib/dates";
import { FLAGS, flagFor } from "@/lib/flags";
import { parseTechnologies } from "@/lib/skills";
import { IProject } from "@/types";

/** The address without its protocol, free to wrap after each slash. */
const readableUrl = (url: string) =>
  url
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/\/$/, "")
    .split("/")
    .map((part, i) => (
      <Fragment key={i}>
        {i > 0 && (
          <>
            /<wbr />
          </>
        )}
        {part}
      </Fragment>
    ));

/** Built with, year, addresses, and which flag the project flies. */
export default function ProjectFacts({
  project,
  links,
}: {
  project: IProject;
  links: string[];
}) {
  const technologies = parseTechnologies(project.technology);
  const year = formatYear(project.createdAt);
  const letter = flagFor(project.title);

  return (
    <dl className="space-y-6 [&_dt]:font-semibold [&_dd]:text-soft">
      {technologies.length > 0 && (
        <div>
          <dt>Built with</dt>
          <dd>{technologies.join(", ")}</dd>
        </div>
      )}
      {year && (
        <div>
          <dt>Year</dt>
          <dd>{year}</dd>
        </div>
      )}
      {links.length > 0 && (
        <div>
          <dt>Links</dt>
          {links.map((href) => (
            <dd key={href}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="link inline-block py-1.5 [overflow-wrap:anywhere]"
              >
                {readableUrl(href)}
              </a>
            </dd>
          ))}
        </div>
      )}
      <div>
        <dt>Flag</dt>
        <dd>
          {FLAGS[letter].name}, which spells {letter}
        </dd>
      </div>
    </dl>
  );
}
