import { IProject } from "@/types";
import Project from "@/server/models/project";
import { read } from "./read";
import { FALLBACK_PROJECTS } from "./fallback";

interface GetProjectsOptions {
  /** Include archived projects. Only the admin needs these. */
  all?: boolean;
}

export async function getProjects({
  all = false,
}: GetProjectsOptions = {}): Promise<IProject[]> {
  const docs = await read<IProject[]>("projects", () =>
    Project.find(all ? {} : { archived: { $ne: true } })
      .sort({ createdAt: -1 })
      .lean()
  );
  if (docs) return docs;
  // The admin must never offer placeholder projects for editing
  return all ? [] : FALLBACK_PROJECTS;
}

/** For the admin, so never a placeholder: saving one would overwrite the record. */
export function getProjectById(id: string): Promise<IProject | null> {
  return read<IProject>("project", () => Project.findById(id).lean());
}
