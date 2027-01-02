import { PICTURES } from './images';

/** The words of each page, apart from projects and jobs, which have files of their own. */

export const HOME = {
  title: 'Umang Sailor, full-stack web developer',
  description: 'I am a full-stack web developer in Surat, India. I build web apps with React and Next.js, on Node.js with MongoDB or PostgreSQL.',
  does: 'I build web apps, from the page you see to the database behind it.',
  intro: 'I’m a full-stack web developer in Surat, India. I work with React and Next.js, on Node.js with MongoDB or PostgreSQL.',
  selected: { title: 'A few things I’ve built', says: 'Four to start with. Each one has its full story a click away.' },
  onward: { title: 'Where to go from here' },
} as const;

export const ABOUT = {
  description: 'Who I am, what I do and how I work. I am a full-stack web developer at WeeTech Solution in Surat, India.',
  who: {
    title: 'I work on both ends of a web app',
    says: [
      'I’m Umang Sailor, a full-stack web developer in Surat, India. I work at WeeTech Solution, where I build websites with React and MUI.',
      'Before that I freelanced. Most of it was back-end work with Express and Next.js, and some of it was turning Figma designs into code.',
    ],
    picture: PICTURES['umang-sailor'],
    /** The same, in words. */
    photo: 'Umang Sailor in glasses and a dark green shirt, hands in his pockets.',
  },
  does: {
    title: 'What I do',
    list: [
      { name: 'Whole web apps', says: 'React and Next.js on the front, Node.js and MongoDB on the back.' },
      { name: 'Interfaces', says: 'Responsive pages for every screen, built with Tailwind CSS. Figma designs turned into code.' },
      { name: 'APIs and architecture', says: 'APIs split into services, with the code kept together in a monorepo.' },
      { name: 'Documentation', says: 'Requirements with ER, use case, activity and data flow diagrams, when a project needs them.' },
      { name: 'A server at home', says: 'I run my own Ubuntu server with Docker. It hosts Jellyfin for my media, and I reach it through Tailscale and Cloudflare Tunnel. I’ve also set up GitLab, Gitea and a small Kubernetes cluster on it.' },
      { name: 'Side projects', says: 'Cyber City, a set of colour themes for VS Code. Sailboard, a shared whiteboard. And a tracker for my working hours.' },
    ],
  },
  skills: {
    title: 'What I work with',
    /** One seed pod hangs in the forest for each group. */
    groups: [
      {
        name: 'Interface',
        list: ['React', 'Next.js', 'TypeScript', 'JavaScript', 'HTML', 'CSS', 'Tailwind CSS', 'Sass', 'Bootstrap', 'MUI', 'shadcn/ui', 'Redux Toolkit', 'RTK Query', 'Framer Motion', 'GSAP'],
      },
      { name: 'Server', list: ['Node.js', 'NestJS', 'Express', 'REST APIs', 'Microservices'] },
      { name: 'Data', list: ['MongoDB', 'PostgreSQL', 'MySQL', 'Firebase'] },
      { name: 'Tools', list: ['Git', 'GitHub', 'GitLab', 'Nx monorepos', 'Docker', 'Kubernetes (basics)', 'Storybook', 'npm packages', 'Postman'] },
    ],
  },
  how: {
    title: 'How I work',
    list: [
      { name: 'Every screen counts', says: 'Each page adapts to desktops, tablets and phones.' },
      { name: 'Tested where people are', says: 'I check in Chrome, Firefox, Safari and Edge.' },
      { name: 'Safe from the start', says: 'Sign-in and data protection go into every layer.' },
      { name: 'Quick to load', says: 'Lazy loading, code splitting and caching.' },
      { name: 'Ready to grow', says: 'Larger code goes into an Nx monorepo, split into services.' },
    ],
  },
} as const;

export const WORK = {
  title: 'Work',
  description: 'Web apps I have built: push notifications, real-time chat, an email template editor, a keyboard tester, a blogging platform and some earlier projects.',
  intro: 'The projects I’d show you first.',
  smaller: { title: 'Earlier projects', says: 'Older and smaller. The code for each one is on GitHub.' },
} as const;

export const EXPERIENCE = {
  title: 'Experience',
  description: 'My work and education: Web App Developer at WeeTech Solution since December 2024, freelance full-stack developer before that.',
  /** {year} is the year of the first job. */
  intro: 'This tree has one ring for each year I’ve worked, starting in {year} at the centre. Scroll to follow them outwards.',
  education: 'Education',
  cv: 'Open my CV',
} as const;

export const CONTACT = {
  description: 'Write to me about a project or a job.',
  heading: 'Write to me',
  says: 'About a project, a job, or something you saw here.',
} as const;

export const LOST = {
  title: 'Page not found',
  says: 'There’s no page at this address. It may have moved, or the link may be wrong.',
} as const;

/** The pages in the order they're walked, and what the links between them say. */
export const WAY = [
  { path: '/', name: 'Home', says: 'Back to the start' },
  { path: '/about', name: 'About', says: 'Who I am, what I do and what I work with' },
  { path: '/work', name: 'Work', says: 'The projects, and how I built them' },
  { path: '/experience', name: 'Experience', says: 'Jobs, education and my CV' },
  { path: '/contact', name: 'Contact', says: 'Send me a message' },
] as const;
