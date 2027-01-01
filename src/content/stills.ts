import { FILES } from './live';

/** The projects whose pages have a picture in public/stills and one in public/previews. `npm run stills` makes them. */
const PAGES = new Set(FILES.projects.map(({ id }) => `work-${id}`));
/** Whether a page has pictures of its own. Projects added on the admin page borrow the ones of /work. */
export const hasStill = (name: string) => !name.startsWith('work-') || PAGES.has(name);
