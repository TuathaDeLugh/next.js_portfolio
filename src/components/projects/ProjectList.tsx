import { IProject } from "@/types";
import ProjectEntry, { type EntryLayout } from "./ProjectEntry";

/** Rows repeat in this order, however many projects there are. */
const ROWS: EntryLayout[][] = [
  ["wide"],
  ["large", "small"],
  ["side"],
  ["small", "large"],
];

function toRows(projects: IProject[]) {
  const rows: { project: IProject; layout: EntryLayout }[][] = [];
  for (let next = 0; next < projects.length; ) {
    let layouts = ROWS[rows.length % ROWS.length];
    // A pair with one project left over borrows the row after it
    if (layouts.length > projects.length - next) {
      layouts = ROWS[(rows.length + 1) % ROWS.length];
    }
    rows.push(
      layouts.map((layout, i) => ({ project: projects[next + i], layout }))
    );
    next += layouts.length;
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
            <ProjectEntry key={entry.project._id} {...entry} preload={i === 0} />
          ))}
        </div>
      ))}
    </div>
  );
}
