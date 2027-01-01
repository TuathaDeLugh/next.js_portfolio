import { describe, expect, it } from 'vitest';
import { FILES, type Site } from '../content/live';
import { pack, unpack } from '../server/pack';
import { toProject, toSmaller } from './move';
import { blank, checkPart, fieldOf, PARTS } from './fields';

const part = (id: string) => PARTS.find((one) => one.id === id)!;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
/** A test has no built pictures, so every one of them becomes an uploaded one. */
const site: Site = JSON.parse(JSON.stringify(FILES), (key, value) => (key === 'shot' || key === 'picture' ? { src: `/files/${'a'.repeat(32)}`, width: 1600, height: 900 } : value));

describe('the fields of the admin page', () => {
  it('cover everything the site says, once', () => {
    expect(PARTS.flatMap(({ keys }) => keys).sort()).toEqual(Object.keys(FILES).sort());
  });

  it.each(PARTS.map(({ id }) => id))('take what the files say about %s, and lose nothing of it', (id) => {
    const { changed, wrong } = checkPart(part(id), copy(site) as unknown as Record<string, unknown>);
    expect(wrong).toEqual({});
    // Optional things that are empty come back as '' or false, which is the same to the site.
    const said = (value: unknown) => JSON.parse(JSON.stringify(value), (_, one) => (one === '' || one === false ? undefined : one));
    for (const key of part(id).keys) expect(said(changed[key]), key).toEqual(said(site[key]));
  });

  const wrongWith = (id: string, change: (given: Site) => void) => {
    const given = copy(site);
    change(given);
    return Object.keys(checkPart(part(id), given as unknown as Record<string, unknown>).wrong);
  };
  it('say where a mistake is', () => {
    expect(wrongWith('projects', (s) => (s.projects[1].links[0].url = 'javascript:alert(1)'))).toEqual(['projects.1.links.0.url']);
    expect(wrongWith('projects', (s) => (s.projects[2].id = s.projects[0].id))).toEqual(['projects.2.id']);
    expect(wrongWith('projects', (s) => (s.projects[0].id = 'smaller'))).toEqual(['projects.0.id']);
    expect(wrongWith('projects', (s) => (s.projects[0].shot = { src: 'https://elsewhere.example/a.png', width: 1, height: 1 }))).toEqual(['projects.0.shot']);
    expect(wrongWith('projects', (s) => (s.projects = []))).toEqual(['projects']);
    expect(wrongWith('jobs', (s) => (s.jobs[0].to = '2020-01-01'))).toEqual(['jobs.0.to']);
    expect(wrongWith('jobs', (s) => (s.jobs[0].from = '2023-02-30'))).toEqual(['jobs.0.from']);
    expect(wrongWith('me', (s) => (s.me.email = 'a@b.example?bcc=c@d.example'))).toEqual(['me.email']);
    expect(wrongWith('about', (s) => s.about.skills.groups.pop())).toEqual(['about.skills.groups']);
  });
  it('need something in a new project before it can be saved', () => {
    const field = fieldOf('projects');
    if (field.kind !== 'list') throw new Error();
    expect(wrongWith('projects', (s) => s.projects.push(blank(field.of) as Site['projects'][number]))).toEqual(expect.arrayContaining(['projects.5.name', 'projects.5.id', 'projects.5.shot']));
  });
  it('put jobs in order, oldest first', () => {
    const { changed } = checkPart(part('jobs'), { ...copy(site), jobs: copy(site.jobs).reverse() });
    expect(changed.jobs!.map(({ id }) => id)).toEqual(site.jobs.map(({ id }) => id));
  });
});

describe('moving between the projects and the earlier ones', () => {
  const save = (given: Partial<Site>) => checkPart(part('projects'), { ...copy(site), ...copy(given) } as unknown as Record<string, unknown>);
  it('brings everything back, after a save in between', () => {
    const [first, ...rest] = site.projects;
    const { changed, wrong } = save({ projects: rest, smaller: [...site.smaller, toSmaller(first)] });
    expect(wrong).toEqual({});
    const moved = changed.smaller!.at(-1)!;
    expect(moved).toMatchObject({ name: first.name, says: first.brief });
    expect(toProject(moved, rest)).toMatchObject(copy(first));
    // What was changed while it was there stays changed.
    expect(toProject({ ...moved, name: 'Another name', madeWith: 'Rust and Go' }, rest)).toMatchObject({ id: first.id, name: 'Another name', madeWith: ['Rust', 'Go'], story: copy(first.story) });
  });
  it('starts a new project from one that never was one', () => {
    const made = toProject(site.smaller[0], site.projects);
    expect(made).toMatchObject({ id: 'spirited-score', name: 'Spirited Score', madeWith: ['JavaScript', 'Next.js 14', 'MongoDB', 'Firebase'], links: site.smaller[0].links });
    expect(Object.keys(save({ projects: [...site.projects, made] }).wrong).sort()).toEqual(['projects.5.alt', 'projects.5.shot', 'projects.5.tagline']);
  });
  it('never makes the same address twice', () => expect(toProject(toSmaller(site.projects[0]), site.projects).id).toBe(`${site.projects[0].id}-2`));
  it('doesn’t keep half a project', () => expect(toSmaller({ ...site.projects[0], tagline: '' }).was).toBeUndefined());
});

describe('what is kept in the database', () => {
  it('comes back the same', () => expect(unpack(copy(pack(site)))).toEqual(site));
  it('takes what it doesn’t know yet from the files', () => {
    const old = copy(pack(site)) as Record<string, unknown>;
    delete old.lost;
    delete (old.home as Record<string, unknown>).does;
    expect(unpack(old)).toMatchObject({ lost: FILES.lost, home: { does: FILES.home.does } });
  });
});
