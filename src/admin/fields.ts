import type { Site } from '../content/live';

/**
 * Everything the admin page can change, described once. The form draws itself from this, and the server checks what comes back with it.
 * A new field of the site needs a line here and nothing else.
 */
interface Said {
  label: string;
  hint?: string;
}
type Words = Said & { kind: 'text'; max?: number; long?: boolean; optional?: boolean };
type Slug = Said & { kind: 'slug'; not?: string[] };
type Day = Said & { kind: 'day'; optional?: boolean };
/** `file` allows a PDF to be uploaded instead of an address. */
type Address = Said & { kind: 'url'; optional?: boolean; file?: boolean };
type Mail = Said & { kind: 'email' };
type Tick = Said & { kind: 'tick' };
type Shot = Said & { kind: 'picture' };
/** A whole project that became an earlier one, kept for the way back. Never shown. */
type Carried = Said & { kind: 'carried' };
/** Set by the code, so it goes along and is never shown. */
type Fixed = Said & { kind: 'fixed'; among: readonly string[] };
export type Group = Said & { kind: 'group'; fields: Record<string, Field> };
/** A list of single texts, or of groups. `one` is what one of them is called, and `name` is the field that tells them apart. */
export type List = Said & { kind: 'list'; of: Field; one: string; name?: string; min?: number; max?: number; optional?: boolean; fixed?: boolean };
export type Field = Words | Slug | Day | Address | Mail | Tick | Shot | Fixed | Carried | Group | List;

const text = (label: string, more: Partial<Words> = {}): Words => ({ kind: 'text', label, ...more });
const long = (label: string, more: Partial<Words> = {}): Words => ({ kind: 'text', label, long: true, ...more });
const group = (label: string, fields: Record<string, Field>, hint?: string): Group => ({ kind: 'group', label, fields, hint });
const list = (label: string, one: string, of: Field | Record<string, Field>, more: Partial<List> = {}): List => ({
  kind: 'list',
  label,
  one,
  of: 'kind' in of && typeof of.kind === 'string' ? (of as Field) : group(one, of as Record<string, Field>),
  name: 'kind' in of && typeof of.kind === 'string' ? undefined : 'name',
  ...more,
});

const SEARCH = { hint: 'For search engines and shared links. One or two sentences.', max: 320 };
const link = { name: text('Words', { hint: 'For example: Open, or Source' }), url: { kind: 'url', label: 'Address' } } satisfies Record<string, Field>;
const points = (label: string, max = 8) => list(label, 'point', { name: text('Name'), says: long('What it says') }, { min: 1, max });

const PROJECT: Record<string, Field> = {
  name: text('Name', { max: 60 }),
  id: { kind: 'slug', label: 'Address', hint: 'The page is at /work/ and then this. Links to the old address stop working when you change it.', not: ['smaller', 'top', 'story', 'next'] },
  selected: { kind: 'tick', label: 'Show on the home page' },
  tagline: text('What it is, in a few words', { max: 140 }),
  brief: long('What it does, in a sentence or two', { max: 400 }),
  shot: { kind: 'picture', label: 'Picture' },
  alt: text('The picture in words', { hint: 'For people who can’t see it' }),
  madeWith: list('Made with', 'technology', text('Technology', { max: 60 }), { max: 20 }),
  links: list('Links', 'link', link, { max: 5, hint: 'The first one becomes the main link.' }),
  story: list(
    'The story, in parts',
    'part',
    { title: text('Heading'), says: list('Paragraphs', 'paragraph', long('Paragraph', { max: 2000 }), { optional: true, max: 8 }), list: list('Points', 'point', { name: text('Name'), says: long('What it says') }, { optional: true, max: 12 }) },
    { name: 'title', max: 10 },
  ),
};

const ALL: { [K in keyof Site]: Field } = {
  me: group('About me', {
    name: text('Name', { max: 60 }),
    job: text('Job', { hint: 'For search engines' }),
    city: text('City'),
    email: { kind: 'email', label: 'Email', hint: 'Shown on the contact page. Messages go here too, unless CONTACT_TO says otherwise.' },
    url: { kind: 'url', label: 'Address of this site', hint: 'Used in link previews and the sitemap. Only change it when the site moves.' },
    github: { kind: 'url', label: 'GitHub', optional: true },
    linkedin: { kind: 'url', label: 'LinkedIn', optional: true },
    cv: { kind: 'url', label: 'CV', optional: true, file: true, hint: 'An address, or upload a PDF' },
    more: list('Other links', 'link', link, { max: 6 }),
  }),
  home: group('Home', {
    title: text('Title in the browser tab', { max: 90 }),
    description: long('Description', SEARCH),
    does: long('First line, in large letters'),
    intro: long('Introduction'),
    selected: group('Selected projects', { title: text('Heading'), says: long('Words beside them', { hint: 'Tick “Show on the home page” on a project to add it here.' }) }),
    onward: group('Where to go next', { title: text('Heading') }),
  }),
  about: group('About', {
    description: long('Description', SEARCH),
    who: group('Who I am', {
      title: text('Heading'),
      says: list('Paragraphs', 'paragraph', long('Paragraph'), { min: 1, max: 5 }),
      picture: { kind: 'picture', label: 'Photo' },
      photo: text('The photo in words', { hint: 'For people who can’t see it' }),
    }),
    does: group('What I do', { title: text('Heading'), list: points('Points') }),
    skills: group('Skills', {
      title: text('Heading'),
      groups: list('Groups', 'group', { name: text('Name'), list: list('Skills', 'skill', text('Skill', { max: 60 }), { min: 1, max: 24 }) }, { min: 4, max: 4, fixed: true, hint: 'Each of the four seed pods in the forest has one group, so there are always four.' }),
    }),
    how: group('How I work', { title: text('Heading'), list: points('Points') }),
  }),
  work: group('Work page', {
    title: text('Heading'),
    description: long('Description', SEARCH),
    intro: long('Introduction'),
    smaller: group('Earlier projects', { title: text('Heading'), says: long('Introduction') }),
  }),
  projects: list(
    'Projects',
    'project',
    PROJECT,
    { min: 1, max: 8, hint: 'The forest grows a leaf for each one, in this order from top to bottom. Up to eight fit round the shaft.' },
  ),
  smaller: list('Earlier projects', 'project', { name: text('Name', { max: 60 }), says: long('What it does'), madeWith: text('Made with', { optional: true, max: 400 }), links: list('Links', 'link', link, { max: 5 }), was: { kind: 'carried', label: 'The whole project' } }, { max: 20, hint: 'Smaller ones, at the end of the Work page. They have no page or leaf of their own.' }),
  experience: group('Experience page', {
    title: text('Heading'),
    description: long('Description', SEARCH),
    intro: long('Introduction', { hint: '{year} becomes the year of your first job.' }),
    education: text('Heading over education'),
    cv: text('Words of the CV link'),
  }),
  jobs: list(
    'Jobs',
    'job',
    {
      role: text('What I am there'),
      id: { kind: 'slug', label: 'Short name', hint: 'Used in the address, after #', not: ['rings', 'education'] },
      at: text('Where'),
      city: text('City', { optional: true }),
      from: { kind: 'day', label: 'From' },
      to: { kind: 'day', label: 'To', optional: true, hint: 'Leave it empty while it’s still going on.' },
      says: long('What I do there'),
    },
    { name: 'at', min: 1, max: 8, hint: 'The rings of the fallen tree are drawn from these dates. They’re put in order when you save.' },
  ),
  education: list('Education', 'entry', { name: text('Name'), at: text('Where'), result: text('Result', { optional: true }) }, { max: 6 }),
  contact: group('Contact', { description: long('Description', SEARCH), heading: text('Heading'), says: long('Introduction') }),
  way: list('Names of the pages', 'page', { path: { kind: 'fixed', label: 'Address', among: ['/', '/about', '/work', '/experience', '/contact'] }, name: text('Name', { max: 24 }), says: text('What the link to it says') }, { min: 5, max: 5, fixed: true }),
  lost: group('When a page doesn’t exist', { title: text('Heading'), says: long('Words') }),
};

/** The parts of the admin page, and what each of them changes. */
export const PARTS: { id: string; name: string; page: string; keys: (keyof Site)[] }[] = [
  { id: 'projects', name: 'Projects', page: '/work', keys: ['projects', 'smaller'] },
  { id: 'jobs', name: 'Jobs and education', page: '/experience', keys: ['jobs', 'education', 'experience'] },
  { id: 'me', name: 'Me and my links', page: '/', keys: ['me'] },
  { id: 'home', name: 'Home page', page: '/', keys: ['home'] },
  { id: 'about', name: 'About page', page: '/about', keys: ['about'] },
  { id: 'words', name: 'Other words', page: '/work', keys: ['work', 'contact', 'way', 'lost'] },
];
export const fieldOf = (key: keyof Site) => ALL[key];

/** A new, empty one. */
export function blank(field: Field): unknown {
  switch (field.kind) {
    case 'group':
      return Object.fromEntries(Object.entries(field.fields).map(([key, one]) => [key, blank(one)]));
    case 'list':
      return Array.from({ length: field.min ?? 0 }, () => blank(field.of));
    case 'tick':
      return false;
    case 'picture':
      return null;
    case 'carried':
      return undefined;
    default:
      return '';
  }
}

/** Where a mistake is, like `projects.2.links.0.url`, and what's wrong. */
export type Wrong = Record<string, string>;

const LENGTH = { short: 200, long: 1000 };
const FILE = /^\/files\/[0-9a-f]{32}$/;
const isPicture = (v: unknown): v is { src: string; width: number; height: number } => {
  const { src, width, height } = (v ?? {}) as Record<string, unknown>;
  const size = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 8192;
  return typeof src === 'string' && (FILE.test(src) || src.startsWith('/_next/static/media/')) && size(width) && size(height);
};
const isDay = (day: string) => {
  const date = new Date(day);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day);
};

/** Tidies a value and keeps only what the field knows. What needs fixing is added to `wrong`. */
export function check(field: Field, value: unknown, at: string, wrong: Wrong): unknown {
  const typed = typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : '';
  const say = (words: string) => void (wrong[at] = words);
  const needed = () => typed || ('optional' in field && field.optional) || say('This can’t be empty.');
  switch (field.kind) {
    case 'text': {
      const max = field.max ?? (field.long ? LENGTH.long : LENGTH.short);
      if (typed.length > max) say(`This is ${typed.length - max} too long. Keep it under ${max} characters.`);
      else needed();
      return field.long ? typed : typed.replace(/\s+/g, ' ');
    }
    case 'slug':
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(typed) || typed.length > 60) say('Use small letters, numbers and single dashes, like my-project.');
      else if (field.not?.includes(typed)) say('The site uses this one itself. Pick another.');
      return typed;
    case 'day':
      if (needed() && typed && !isDay(typed)) say('This isn’t a date.');
      return typed;
    case 'url': {
      if (!typed) needed();
      else if (!(field.file && FILE.test(typed)) && !(/^https?:\/\/[^\s]+$/.test(typed) && URL.canParse(typed))) say('Start it with https://');
      // The site adds its own paths after this.
      return field === (ALL.me as Group).fields.url ? typed.replace(/\/+$/, '') : typed;
    }
    case 'email':
      if (!/^[^\s@<>,;:"()?&]+@[^\s@<>,;:"()?&]+\.[^\s@<>,;:"()?&.]{2,}$/.test(typed)) say('It should look like name@example.com.');
      return typed;
    case 'tick':
      return value === true;
    case 'picture':
      if (!isPicture(value)) return say('Choose a picture.');
      return { src: value.src, width: value.width, height: value.height };
    case 'carried': {
      if (!value) return undefined;
      const inside: Wrong = {};
      const whole = check(group('', PROJECT), value, '', inside);
      return Object.keys(inside).length ? undefined : whole;
    }
    case 'fixed':
      if (!field.among.includes(typed)) say('This can’t be changed.');
      return typed;
    case 'group': {
      const given = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(field.fields).flatMap(([key, one]) => {
        const checked = check(one, given[key], `${at}.${key}`, wrong);
        return checked === undefined ? [] : [[key, checked]];
      }));
    }
    case 'list': {
      const given = Array.isArray(value) ? value : [];
      if (given.length < (field.min ?? 0)) say(field.min === 1 ? `There has to be at least one ${field.one}.` : `There have to be ${field.min}.`);
      if (given.length > (field.max ?? 50)) say(`There’s room for ${field.max ?? 50}.`);
      if (!given.length && field.optional) return undefined;
      const all = given.slice(0, 60).map((one, i) => check(field.of, one, `${at}.${i}`, wrong));
      // Two of the same would be drawn as one.
      for (const key of field.of.kind === 'group' ? Object.keys(field.of.fields).filter((k) => k === field.name || k === 'id' || k === 'url' || k === 'path') : ['']) {
        const seen = new Set<unknown>();
        all.forEach((one, i) => {
          const name = key ? (one as Record<string, unknown>)[key] : one;
          if (name && seen.has(name)) wrong[`${at}.${i}${key && `.${key}`}`] ??= 'This is in the list twice.';
          seen.add(name);
        });
      }
      return all;
    }
  }
}

/** Checks one part of the admin page, and puts it in place of what the site had. */
export function checkPart(part: (typeof PARTS)[number], given: Record<string, unknown>) {
  const wrong: Wrong = {};
  const changed = Object.fromEntries(part.keys.map((key) => [key, check(ALL[key], given[key], key, wrong)])) as Partial<Site>;
  if (changed.jobs) {
    const today = new Date().toISOString().slice(0, 10);
    changed.jobs.forEach(({ from, to }, i) => {
      if (from > today) wrong[`jobs.${i}.from`] ??= 'This is still to come. The tree only has rings for years that have been.';
      if (to && to < from) wrong[`jobs.${i}.to`] ??= 'This is before the job began.';
      else if (to && to > today) wrong[`jobs.${i}.to`] ??= 'This is still to come. Leave it empty until then.';
    });
    // Oldest first, because a tree grows outwards. Only once it's all right, or the mistakes would point at the wrong job.
    if (!Object.keys(wrong).length) changed.jobs.sort((a, b) => a.from.localeCompare(b.from));
  }
  return { changed, wrong };
}
