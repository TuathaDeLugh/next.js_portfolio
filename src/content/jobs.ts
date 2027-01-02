export interface Job {
  id: string;
  role: string;
  at: string;
  city?: string;
  /** Real dates, as year-month-day. The rings of the tree are drawn from these. */
  from: string;
  /** Left out while it's still going on. */
  to?: string;
  says: string;
}

/** Oldest first, because a tree grows from the centre outwards. */
export const JOBS: Job[] = [
  {
    id: 'freelance',
    role: 'Full-stack developer',
    at: 'Freelance',
    from: '2023-09-15',
    to: '2024-11-30',
    says: 'Mostly back-end work, with Express and Next.js. I also turned Figma designs into code.',
  },
  {
    id: 'weetech',
    role: 'Web app developer',
    at: 'WeeTech Solution',
    city: 'Surat',
    from: '2024-12-09',
    says: 'I work in a team on web apps that companies use. I started on the front end, and now I work on both sides. On the front end I use React, MUI and Redux Toolkit. I’ve worked on messaging, scheduling, job checklists, reports and admin panels. On the back end I use NestJS, TypeORM, PostgreSQL and Redis. There I’ve worked on sign-in, invites, access rules, audit logs, and managing accounts and employees.',
  },
];

export const EDUCATION = [
  { name: 'Diploma in Information Technology', at: 'Tapi Diploma Engineering College, Surat (GTU)', result: 'CGPA 8.35 out of 10' },
  { name: 'Secondary School Certificate', at: 'D.R. Rana School, Surat (GSEB)', result: 'Percentile rank 89.80' },
] as const;
