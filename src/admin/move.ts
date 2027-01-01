import type { Site } from '../content/live';
import { listed } from '../lib/say';
import { blank, check, fieldOf, type List, type Wrong } from './fields';

type Project = Site['projects'][number];
type Smaller = Site['smaller'][number];

const PROJECT = (fieldOf('projects') as List).of;
export const slug = (name: string) => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** Whether nothing in a project still needs fixing. Only then can all of it be kept for later. */
export function isWhole(project: unknown) {
  const wrong: Wrong = {};
  check(PROJECT, project, '', wrong);
  return !Object.keys(wrong).length;
}

/** A project among the earlier ones. They only show a few words, so the whole of it is carried along for the way back. */
export const toSmaller = (project: Project): Smaller => ({
  name: project.name,
  says: project.brief,
  madeWith: listed(project.madeWith ?? []),
  links: project.links ?? [],
  ...(isWhole(project) && { was: project }),
});

/** An earlier project among the large ones. What was changed in the meantime wins over what was carried along. */
export function toProject({ name, says, madeWith, links, was }: Smaller, others: readonly Project[]): Project {
  const start = was ?? { ...(blank(PROJECT) as Project), id: slug(name) };
  const taken = new Set(others.map(({ id }) => id));
  let id = start.id;
  for (let n = 2; id && taken.has(id); n++) id = `${start.id}-${n}`;
  const same = was && madeWith === listed(was.madeWith);
  return { ...start, id, name, brief: says, links, madeWith: same ? was.madeWith : madeWith.split(/\s*,\s*|\s+and\s+/).filter(Boolean) };
}
