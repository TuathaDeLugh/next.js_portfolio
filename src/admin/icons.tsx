/** Line drawings, 24 by 24. */
const LINES = {
  overview: 'M4 11.5 12 5l8 6.5M6.5 10v9h11v-9M10 19v-5h4v5',
  messages: 'M4 6.5h16v11H4zM4 7.5l8 6 8-6',
  garden: 'M12 21v-9M12 17c-3 0-5-1.500-5.500-4 3 0 5 1.500 5.500 4ZM12 12c-3-1-4.500-3.500-3.500-7.500l2 1.500L12 3l1.500 3 2-1.500c1 4-.5 6.500-3.500 7.500Z',
  projects: 'M5 19C5 10 10 5 19 5c0 9-5 14-14 14ZM5 19l8.5-8.5M9 15h4M11.5 12.5v-3.5',
  earlier: 'M12 20v-9M12 13c0-3.5-2.5-6-7-6 0 4 2.5 6 7 6ZM12 11c0-3 2-5 6.5-5 0 3.5-2 5-6.5 5',
  jobs: 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  me: 'M12 8m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M5 19.5c.6-4 3.2-6 7-6s6.4 2 7 6',
  home: 'M3.5 16.5h17M6.5 16.5a5.5 5.5 0 0 1 11 0M12 7.5v-3M5.6 10.100 3.5 8M18.4 10.100 20.5 8M7 20h10',
  about: 'M12 3v2M12 5c5 4 5 10 0 16C7 15 7 9 12 5ZM12 5v16',
  words: 'M5 6h14M5 10.5h14M5 15h9M5 19.5h6',
  history: 'M5 12a7 7 0 1 1 2 5M5 12l-2-2.5M5 12l2.5-2M12 8.5V12l2.5 2',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  bin: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v5.5M13.5 10.5v5.5',
  add: 'M12 5v14M5 12h14',
  out: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5',
  leave: 'M10 5H5v14h5M9 12h11M16 8l4 4-4 4',
  done: 'M5 12.5l4.5 4.5L19 7.5',
} as const;
export type IconName = keyof typeof LINES;

export const Icon = ({ name }: { name: IconName }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={LINES[name]} />
  </svg>
);
