import { IProject } from "@/types";
import ProjectEntry, { type EntryLayout } from "./ProjectEntry";

/** Uneven pairs that swap sides on every row. One left over gets the full width. */
function toRows(projects: IProject[]) {
  const rows: { project: IProject; layout: EntryLayout }[][] = [];
  for (let i = 0; i < projects.length; i += 2) {
    const [first, second] = projects.slice(i, i + 2);
    const flip = rows.length % 2 === 1;
    rows.push(
      second
        ? [
            { project: first, layout: flip ? "small" : "large" },
            { project: second, layout: flip ? "large" : "small" },
          ]
        : [{ project: first, layout: "wide" }],
    );
  }
  return rows;
}

export default function ProjectList({ projects }: { projects: IProject[] }) {
  return (
    <div className="grid gap-y-16 md:gap-y-24 lg:gap-y-32">
      {toRows(projects).map((row, i) => (
        <div
          key={row[0].project._id}
          className={
            row.length > 1
              ? "grid gap-x-6 gap-y-16 md:grid-cols-12 md:gap-y-0 lg:gap-x-8"
              : undefined
          }
        >
          {row.map((entry) => (
            <ProjectEntry
              key={entry.project._id}
              {...entry}
              preload={i === 0}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
