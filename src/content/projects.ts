import type { StaticImageData } from 'next/image';
import blogForge from './images/blog-forge.webp';
import ejsViewer from './images/ejs-viewer.webp';
import keyboardTester from './images/keyboard-tester.webp';
import relayflow from './images/relayflow.webp';
import vibeMessage from './images/vibe-message.webp';

interface Link {
  name: string;
  url: string;
}

export interface Project {
  /** Its address, /work/[id]. The forest grows a leaf for it, in the order of this list. */
  id: string;
  name: string;
  /** What it is, in a few words. */
  tagline: string;
  /** What it does, in a sentence or two. */
  brief: string;
  shot: StaticImageData;
  alt: string;
  madeWith: string[];
  links: Link[];
  /** Shown on the home page too. */
  selected?: boolean;
  /** The full story, in parts. Leave out any part there is nothing true to say about. */
  story: { title: string; says?: string[]; list?: { name: string; says: string }[] }[];
}

/** The main projects. The first ones marked `selected` are on the home page too. */
export const PROJECTS: Project[] = [
  {
    id: 'vibe-message',
    name: 'Vibe Message',
    tagline: 'Push notifications for web apps',
    brief: 'A push notification platform for developers. Add a small package to a website, then reach its visitors with one call from the server.',
    shot: vibeMessage,
    alt: 'The Vibe Message home page. A few lines of server code send a notification to a laptop and a phone.',
    madeWith: ['TypeScript', 'React', 'Tailwind CSS', 'Motion', 'Node.js', 'NestJS', 'PostgreSQL', 'Redis', 'Kubernetes'],
    links: [
      { name: 'Open Vibe Message', url: 'https://vibemessage.sailorlabs.in/' },
      { name: 'Docs', url: 'https://vibemessage.sailorlabs.in/docs' },
      { name: 'Source', url: 'https://github.com/sailorlabs-in/vibe-message' },
      { name: 'SDK source', url: 'https://github.com/sailorlabs-in/vibe-message-sdk' },
    ],
    selected: true,
    story: [
      {
        title: 'What it’s for',
        says: [
          'A website can send notifications even when nobody has it open. To do that, a developer has to register a service worker, look after keys and run something that delivers the messages.',
          'Vibe Message takes care of those parts, so adding notifications to a web app comes down to using a package.',
        ],
      },
      {
        title: 'What I built',
        says: ['The whole system, from the package a developer installs to the services behind it.'],
        list: [
          { name: 'The SDK', says: 'A small TypeScript package, vibe-message on npm. It sets up the service worker by itself.' },
          { name: 'The services', says: 'NestJS and PostgreSQL. They queue each message and deliver it to every device it’s meant for.' },
          { name: 'The dashboard', says: 'A responsive React app, where a developer creates an app, sends test notifications and reads what happened to each one.' },
          { name: 'Schedules', says: 'A message can go out later, or at the same local time in each device’s own time zone.' },
          { name: 'Quiet messages', says: 'Silent and background messages, as well as the ones people see.' },
          { name: 'Proof of sender', says: 'Messages are authenticated with VAPID keys, and stored encrypted.' },
        ],
      },
      {
        title: 'How it’s put together',
        says: ['All of the code lives in one monorepo, split into modules. It runs as a hosted service, or on your own servers, and it’s ready for Kubernetes.'],
      },
    ],
  },
  {
    id: 'relayflow',
    name: 'RelayFlow',
    tagline: 'Real-time chat for friends and groups',
    brief: 'Direct messages and groups, with typing indicators, read receipts and alerts for anyone who’s away.',
    shot: relayflow,
    alt: 'A RelayFlow group open on one of its channels, with groups and channels on the left and messages on the right.',
    madeWith: ['TypeScript', 'Next.js', 'Redux Toolkit', 'Tailwind CSS', 'NestJS', 'Socket.IO', 'PostgreSQL', 'Redis', 'BullMQ', 'Nx'],
    links: [
      { name: 'Open RelayFlow', url: 'https://relayflow.sailorlabs.in/' },
      { name: 'Source', url: 'https://github.com/sailorlabs-in/RelayFlow' },
    ],
    selected: true,
    story: [
      {
        title: 'What it’s for',
        says: ['Talking to friends, one to one or in groups. A message appears the moment it’s sent, and people who have looked away get a notification.'],
      },
      {
        title: 'What I built',
        list: [
          { name: 'The chat', says: 'A Next.js app for conversations, groups and friends. It shows who is online, who is typing and what has been read.' },
          { name: 'The gateway', says: 'A NestJS server that answers every request and holds the open connections.' },
          { name: 'The worker', says: 'A second NestJS service that sends emails and alerts and clears up old data, so nobody waits for those in a conversation.' },
          { name: 'Groups', says: 'Roles, sections and invitations.' },
          { name: 'Alerts', says: 'Push notifications, sent through my own Vibe Message.' },
        ],
      },
      {
        title: 'How it’s put together',
        says: [
          'One Nx monorepo holds three apps and the libraries they share. PostgreSQL keeps the messages, Redis keeps track of who is here, and slow work goes through a BullMQ queue.',
          'Sign-in lives in cookies that the page’s own scripts can’t read, and passwords are encrypted in the browser before they’re sent.',
        ],
      },
    ],
  },
  {
    id: 'ejs-viewer',
    name: 'EJS Viewer',
    tagline: 'Email templates, previewed as you type',
    brief: 'An editor for EJS email templates. The finished email is drawn beside the code, filled with your own sample data.',
    shot: ejsViewer,
    alt: 'EJS Viewer with a welcome email open: the template and its data on the left, the finished email on the right.',
    madeWith: ['TypeScript', 'React', 'Vite', 'Tailwind CSS', 'CodeMirror', 'EJS', 'Express', 'Nodemailer'],
    links: [
      { name: 'Open EJS Viewer', url: 'https://ejsviewer.sailorlabs.in/' },
      { name: 'Docs', url: 'https://ejsviewer.sailorlabs.in/docs' },
      { name: 'Source', url: 'https://github.com/sailorlabs-in/ejs-viewer' },
    ],
    selected: true,
    story: [
      {
        title: 'What it’s for',
        says: ['Without a preview, working on an email template means changing a line, sending a test and looking again. EJS Viewer shows the result while you type.'],
      },
      {
        title: 'What I built',
        list: [
          { name: 'The editor', says: 'Highlighting, search, formatting, and completion for your own variables and partials.' },
          { name: 'The preview', says: 'Desktop and phone width, in light and dark.' },
          { name: 'Clear errors', says: 'The file and the line that broke, and one click to add a missing variable.' },
          { name: 'Email checks', says: 'Gmail’s size limit, missing image descriptions and links that won’t work.' },
          { name: 'Data sets', says: 'One template tried with different data, such as a paid and an unpaid invoice.' },
        ],
      },
      {
        title: 'How it’s put together',
        says: [
          'Nearly everything happens in the browser. Templates are saved there, and each one runs in an isolated sandbox.',
          'A share link keeps the template in the part of the address that never reaches a server. A small Express server has one job, which is to send test emails.',
        ],
      },
    ],
  },
  {
    id: 'keyboard-tester',
    name: 'Keyboard Tester',
    tagline: 'Check every key, and several at once',
    brief: 'Press a key and see it light up. Press several, and find out whether your keyboard misses any of them.',
    shot: keyboardTester,
    alt: 'Keyboard Tester, with every key of a keyboard drawn on the page and buttons to stop and reset.',
    madeWith: ['TypeScript', 'Next.js', 'Tailwind CSS'],
    links: [
      { name: 'Open Keyboard Tester', url: 'https://keyboardtester.vercel.app/' },
      { name: 'Source', url: 'https://github.com/TuathaDeLugh/keyboard-tester' },
    ],
    selected: true,
    story: [
      {
        title: 'What it’s for',
        says: ['Some keyboards drop a key when several are held down together, which is called ghosting. This page shows whether yours does.'],
      },
      {
        title: 'What I built',
        list: [
          { name: 'A live keyboard', says: 'Each key is highlighted on screen as you press it.' },
          { name: 'A test without surprises', says: 'Function keys and shortcuts do nothing while the test runs.' },
          { name: 'One awkward key', says: 'Print Screen opens the system’s own window, so it is handled separately.' },
          { name: 'A clean start', says: 'Reset clears every key you have pressed.' },
        ],
      },
    ],
  },
  {
    id: 'blog-forge',
    name: 'Blog Forge',
    tagline: 'A blogging platform',
    brief: 'A place to write, publish and manage blogs. Writers get a page of their own, and readers can save, search and comment.',
    shot: blogForge,
    alt: 'Blog Forge on a desktop, a tablet and a phone, in its light and dark themes.',
    madeWith: ['TypeScript', 'Next.js', 'Tailwind CSS', 'MongoDB', 'Nodemailer', 'Motion', 'React Quill'],
    links: [
      { name: 'Open Blog Forge', url: 'https://blogforge.in/' },
      { name: 'Source', url: 'https://github.com/TuathaDeLugh/blogforge' },
    ],
    story: [
      {
        title: 'What it’s for',
        says: ['Creating and looking after a blog should be simple. Blog Forge keeps to that, and leaves room to customise it. The code is public.'],
      },
      {
        title: 'What I built',
        list: [
          { name: 'For writers', says: 'Posts with several images at once, a profile to make their own, and a page that shows their top blogs and totals.' },
          { name: 'For readers', says: 'Saved blogs, comments, search and filters, in a light or a dark theme.' },
          { name: 'Accounts', says: 'New addresses are verified by email, and a forgotten password is reset the same way.' },
          { name: 'Keeping order', says: 'Writers can delete comments on their own blogs. An admin looks after all the content and the users.' },
        ],
      },
      {
        title: 'While it loads',
        says: ['Skeletons hold the place of each blog until it arrives, and Motion handles the animation.'],
      },
    ],
  },
];

/** Earlier and smaller work, without pages of its own. */
export const SMALLER: { name: string; says: string; madeWith: string; links: Link[] }[] = [
  {
    name: 'Spirited Score',
    says: 'Anime reviews with ratings, trailers and comments. Anyone with an account can add one.',
    madeWith: 'JavaScript, Next.js 14, MongoDB and Firebase',
    links: [
      { name: 'Open', url: 'https://spiritedscore.vercel.app' },
      { name: 'Source', url: 'https://github.com/TuathaDeLugh/spritedscore' },
    ],
  },
  {
    name: 'Life Saver',
    says: 'Blood and organ donation: an Android app for donors, and a website for blood banks and admins.',
    madeWith: 'Android, Java, PHP, JavaScript and Firebase',
    links: [{ name: 'Source', url: 'https://github.com/tuathadelugh/life_saver' }],
  },
  {
    name: 'Sailor Travel',
    says: 'A booking site for places to stay, with search, favourites and reservations.',
    madeWith: 'TypeScript, Next.js, Prisma and MongoDB',
    links: [{ name: 'Source', url: 'https://github.com/TuathaDeLugh/sailortravel' }],
  },
  {
    name: 'Let’s Travel',
    says: 'A guide to places worth visiting, kept up to date from its own admin pages.',
    madeWith: 'PHP, MySQL and JavaScript',
    links: [{ name: 'Source', url: 'https://github.com/TuathaDeLugh/travel' }],
  },
  {
    name: 'Notes App',
    says: 'Write a note, edit it, delete it.',
    madeWith: 'React, TypeScript and MUI',
    links: [
      { name: 'Open', url: 'https://notesapp-rose.vercel.app/' },
      { name: 'Source', url: 'https://github.com/TuathaDeLugh/notesapp' },
    ],
  },
  {
    name: 'Tic Tac Toe',
    says: 'The game, in a browser.',
    madeWith: 'React and TypeScript',
    links: [
      { name: 'Open', url: 'https://umangsailor-ttt.vercel.app' },
      { name: 'Source', url: 'https://github.com/TuathaDeLugh/tic-tac-toe' },
    ],
  },
];

export const projectOf = (id: string) => PROJECTS.find((p) => p.id === id);
