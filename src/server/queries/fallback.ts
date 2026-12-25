import {
  IEducation,
  IExperience,
  IProject,
  IService,
  ISkill,
  IStandard,
} from "@/types";

/**
 * Shown when a collection is empty, when no database is configured, or when it
 * is unreachable during a build, so the public pages never render
 * empty. Keep it in step with what the admin holds: it is a copy, not a source.
 */

export const FALLBACK_PROJECTS: IProject[] = [
  {
    _id: "69fb78c78be5cbc968d30fd5",
    title: "Vibe Message",
    info: "Modern Push Notification Infrastructure",
    technology:
      "TypeScript, React.js, Tailwind CSS, Motion, Node.js, Nest.js, PostgreSQL",
    github: "https://github.com/sailorlabs-in/vibe-message",
    summary:
      "A push notification platform for web applications. It has a TypeScript SDK, automatic service worker setup, silent and background messages, and a dashboard for testing and sending notifications.",
    image: { name: "vibemessage.png", link: "/vibemessage.png" },
    livedemo: "https://vibemessage.sailorlabs.in/",
    archived: false,
    createdAt: "2026-05-06T17:22:15.020Z",
  },
  {
    _id: "66937e2cabc7ed0d7791729f",
    title: "Blog Forge",
    info: "Blogging Website",
    technology:
      "TypeScript, Next.js, Tailwind CSS, MongoDB, NodeMailer, Motion, React-Quill",
    github: "https://github.com/TuathaDeLugh/blogforge",
    summary:
      "An open-source blogging platform with light and dark themes, email verification, multiple image uploads, comments, saved posts and a page for each writer.",
    image: { name: "Blogforge.png", link: "/Blogforge.png" },
    livedemo: "https://blogforge.umangsailor.com",
    archived: false,
    createdAt: "2024-07-14T07:28:44.755Z",
  },
  {
    _id: "668ceaf19185835b14ab4043",
    title: "Keyboard Tester",
    info: "Test your keyboard's functionality, including anti-ghosting capabilities.",
    technology: "Next.js, Tailwind CSS, TypeScript",
    github: "https://github.com/TuathaDeLugh/keyboard-tester",
    summary:
      "Press keys and see them light up on screen. It detects several keys at once, so you can check a keyboard for ghosting, and it blocks function keys and shortcuts while a test runs.",
    image: { name: "code.png", link: "/code.png" },
    livedemo: "https://keyboardtester.vercel.app/",
    archived: false,
    createdAt: "2024-07-09T07:46:57.346Z",
  },
  {
    _id: "6560d710fd896164e3867aae",
    title: "Spirited Score",
    info: "Anime Review Website Built With Next.js 14",
    technology: "JavaScript, Next.js 14, Tailwind CSS, MongoDB, Firebase",
    github: "https://github.com/TuathaDeLugh/spritedscore",
    summary:
      "An anime review site with ratings, trailers, categories and comments, user accounts, and light and dark themes.",
    image: { name: "SpiritedScore.png", link: "/SpiritedScore.png" },
    livedemo: "https://spiritedscore.umangsailor.com",
    archived: false,
    createdAt: "2023-11-24T17:02:08.619Z",
  },
];

export const FALLBACK_EXPERIENCE: IExperience[] = [
  {
    _id: "67d852ca3eb142e3bb925329",
    orgName: "WeeTech Solution",
    address: "Sahara Darwaja, Surat 395003",
    position: "Web App Developer",
    duration: { start: "2024-12-09", end: "Present" },
    summary: "Worked as React.js developer & develop website with MUI",
  },
  {
    _id: "69dfd3c9f4598ef7131b934b",
    orgName: "Freelance",
    address: "N/A",
    position: "Full Stack Developer",
    duration: { start: "2023-09-15", end: "2024-11-30" },
    summary:
      "Worked Primarily as the Backend developer in the express.js and Next.js.\nAlso Developed Figma to Code Web design",
  },
];

export const FALLBACK_EDUCATION: IEducation[] = [
  {
    _id: "6523f28ad1d11d93eeb402c7",
    degree: "Diploma in Information Technology",
    place: "Tapi Diploma Engineering College, Surat (GTU)",
    marks: "CGPA: 8.35 / 10.0",
  },
  {
    _id: "6523f273d1d11d93eeb402c4",
    degree: "Secondary School Certificate (10th GSEB)",
    place: "D.R. Rana School, Surat (GSEB)",
    marks: "Percentile Rank: 89.80",
  },
];

export const FALLBACK_SERVICES: IService[] = [
  {
    _id: "s1",
    icon: "PiChalkboardBold",
    title: "UI/UX Design",
    desc: "Pixel-perfect, responsive interfaces built with TailwindCSS and modern design principles for every viewport.",
    color: "bg-green-500",
  },
  {
    _id: "s2",
    icon: "PiDesktopTowerBold",
    title: "Full Stack Development",
    desc: "End-to-end web apps with React, Next.js on the front and Node.js, MongoDB on the back.",
    color: "bg-blue-500",
  },
  {
    _id: "s3",
    icon: "PiTreeStructure",
    title: "API & System Architecture",
    desc: "Scalable APIs and distributed systems using Microservices and Monorepo structures for enterprise applications.",
    color: "bg-purple-500",
  },
  {
    _id: "s4",
    icon: "PiFileTextBold",
    title: "Technical Docs",
    desc: "Complete SRS documentation with ER diagrams, Use Case, Activity, and DFD diagrams when needed.",
    color: "bg-amber-500",
  },
];

export const FALLBACK_STANDARDS: IStandard[] = [
  {
    _id: "std1",
    title: "Modern Tech Stack",
    desc: "Using the latest frameworks and best practices for performance and scalability.",
  },
  {
    _id: "std2",
    title: "Responsive by Default",
    desc: "Every interface adapts seamlessly across desktops, tablets and smartphones.",
  },
  {
    _id: "std3",
    title: "Cross-Browser Compatible",
    desc: "Thoroughly tested on Chrome, Firefox, Safari and Edge for consistent results.",
  },
  {
    _id: "std4",
    title: "Security First",
    desc: "Auth, data protection, and vulnerability prevention built into every layer.",
  },
  {
    _id: "std5",
    title: "Scalable Architecture",
    desc: "Leveraging Microservices and Monorepo (like NX Workspace) to build maintainable, large-scale systems.",
  },
  {
    _id: "std6",
    title: "Speed Optimized",
    desc: "Lazy loading, code splitting, and smart caching ensure blazing-fast load times.",
  },
];

export const FALLBACK_SKILLS: ISkill[] = [
  "HTML",
  "CSS",
  "JavaScript",
  "TypeScript",
  "React.js",
  "Next.js",
  "SASS/SCSS",
  "BootStrap",
  "Tailwind css",
  "MUI",
  "Shadcn/ui",
  "Redux & Redux-toolkit",
  "RTK Query",
  "Framer Motion",
  "GSAP",
  "Node.js",
  "Express.js",
  "Nest.js",
  "REST API",
  "MicroServices",
  "Mongo",
  "PostgreSQL",
  "MySQL",
  "Firebase",
  "NX MonoRepo",
  "Docker",
  "kubernetes(basic)",
  "React StoryBook",
  "Postman",
  "Git",
  "Github",
  "Gitlab",
].map((lang, i) => ({ _id: `sk${i + 1}`, lang }));
