import { PICTURES } from '../content/images';
import { FILES, type Site } from '../content/live';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Goes through everything in a value, from the outside in. */
function each(value: unknown, change: (one: Record<string, unknown>) => unknown): unknown {
  if (Array.isArray(value)) return value.map((one) => each(one, change));
  if (!isObject(value)) return value;
  const changed = change(value);
  if (changed !== value) return changed;
  return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, each(one, change)]));
}

/** Ready to keep: a picture that comes with the code is kept by its name, because its address changes when the picture does. */
export function pack(site: Site) {
  const names = new Map(Object.entries(PICTURES).map(([name, { src }]) => [src, name]));
  return each(site, (one) => (typeof one.src === 'string' && names.has(one.src) ? { picture: names.get(one.src) } : one)) as Record<string, unknown>;
}

/** What a newer version of the code knows and the saved content doesn't yet, from the files. Lists are taken as they are. */
const fill = (saved: unknown, file: unknown): unknown =>
  isObject(saved) && isObject(file) ? { ...saved, ...Object.fromEntries(Object.entries(file).map(([key, value]) => [key, key in saved ? fill(saved[key], value) : value])) } : (saved ?? file);

export function unpack(kept: Record<string, unknown>) {
  const site = each(kept, (one) => (typeof one.picture === 'string' && Object.keys(one).length === 1 ? (PICTURES[one.picture] ?? FILES.projects[0].shot) : one)) as Record<string, unknown>;
  // Optional things that were left out stay out, so only whole parts and their words are filled in.
  return fill(site, FILES) as Site;
}
