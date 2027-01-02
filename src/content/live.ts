import { GARDEN } from './garden';
import { EDUCATION as education, type Job, JOBS as jobs } from './jobs';
import { ME as me } from './me';
import { ABOUT as about, CONTACT as contact, EXPERIENCE as experience, HOME as home, LOST as lost, WAY as way, WORK as work } from './pages';
import { type Project, PROJECTS as projects, type Smaller, SMALLER as smaller } from './projects';

/** The same shape, with room for other words. */
type Open<T> = T extends string ? string : T extends number ? number : T extends readonly (infer One)[] ? Open<One>[] : T extends object ? { -readonly [K in keyof T]: Open<T[K]> } : T;

/** Everything the site says, in one piece. */
export interface Site {
  me: Open<typeof me> & { more: { name: string; url: string }[] };
  home: Open<typeof home>;
  about: Open<typeof about>;
  work: Open<typeof work>;
  experience: Open<typeof experience>;
  contact: Open<typeof contact>;
  lost: Open<typeof lost>;
  way: Open<typeof way>;
  jobs: Job[];
  education: Open<typeof education>;
  projects: Project[];
  smaller: Smaller[];
}

/** What the files in this folder say. The site uses it until something is saved on the admin page. */
export const FILES = { me: { ...me, more: [] }, home, about, work, experience, contact, lost, way, jobs, education, projects, smaller } as unknown as Site;

/**
 * What the site says now. Import these instead of the files. They're reassigned when saved content arrives, which happens before
 * anything is drawn. So read them while drawing, and work anything else out inside `whenRead`.
 */
export let VERSION = '';
export let ME = FILES.me;
export let HOME = FILES.home;
export let ABOUT = FILES.about;
export let WORK = FILES.work;
export let EXPERIENCE = FILES.experience;
export let CONTACT = FILES.contact;
export let LOST = FILES.lost;
export let WAY = FILES.way;
export let JOBS = FILES.jobs;
export let EDUCATION = FILES.education;
export let PROJECTS = FILES.projects;
export let SMALLER = FILES.smaller;
/** The same pages with the garden in its place, right before the last one. It isn't in WAY, because what was saved on the admin page doesn't know it. */
export const walk = () => [...WAY.slice(0, -1), GARDEN, ...WAY.slice(-1)];
/** Where else to find me. */
export let LINKS: { name: string; url: string }[] = [];

const readers: (() => void)[] = [];
/** Runs now, and again whenever the content changes. */
export function whenRead(work: () => void) {
  work();
  readers.push(work);
}

/** Puts saved content in place of the files. `version` is '' for the files themselves. */
export function read(site: Site, version: string) {
  if (version === VERSION) return;
  VERSION = version;
  ({ me: ME, home: HOME, about: ABOUT, work: WORK, experience: EXPERIENCE, contact: CONTACT, lost: LOST, way: WAY } = site);
  ({ jobs: JOBS, education: EDUCATION, projects: PROJECTS, smaller: SMALLER } = site);
  for (const work of readers) work();
}

whenRead(() => {
  LINKS = [{ name: 'GitHub', url: ME.github }, { name: 'LinkedIn', url: ME.linkedin }, { name: 'CV', url: ME.cv }, ...ME.more].filter(({ url }) => url);
});
