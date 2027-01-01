import type { Job } from '../content/jobs';
import type { Project } from '../content/projects';

const LIST = new Intl.ListFormat('en-GB');
/** "One, two and three". */
export const listed = (names: readonly string[]) => LIST.format(names);

/** Left out of the one-line version, because they say less about how something works. The project's own page names everything. */
const MINOR = new Set(['Tailwind CSS', 'Motion', 'Node.js', 'Vite', 'Nodemailer', 'React Quill', 'Redux Toolkit', 'Redis', 'BullMQ', 'Nx', 'Kubernetes']);
export const mainly = ({ madeWith }: Project) => (madeWith.length > 4 ? madeWith.filter((name) => !MINOR.has(name)) : madeWith);

const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** "December 2024". */
export const month = (date: string) => MONTH.format(new Date(date));
export const startOf = (jobs: readonly Job[]) => Math.min(...jobs.map(({ from }) => Number(from.slice(0, 4))));
