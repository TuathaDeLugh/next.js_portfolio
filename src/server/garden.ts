import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { GITHUB, type Growth } from '../content/garden';
import type { Note } from '../lib/flower';
import { type Commits, flowers, growth, hasDatabase } from './db';
import { serving } from './site';

/** How long a count is good for. A little less than the hour a page lasts, so each new page has a new count. */
const FRESH = 50 * 60_000;
/** GitHub takes ten searches a minute, so after a failure it's left alone for a while. */
const REST = 2 * 60_000;
/** The most flowers of visitors that are shown. The newest ones. */
const SHOWN = 100;

const reason = (error: unknown) => (error instanceof Error ? error.message : error);

interface Found {
  total_count: number;
  incomplete_results: boolean;
  items: { commit: { committer: { date: string } }; repository: { full_name: string; html_url: string; private: boolean } }[];
}
/** What GitHub knows about some commits, newest first. Only public ones, also when there's a token that could see the others. */
async function search(which: string) {
  const url = `https://api.github.com/search/commits?q=${which}+is:public&sort=committer-date&order=desc&per_page=3`;
  const token = process.env.GITHUB_TOKEN;
  const reply = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio', ...(token && { Authorization: `Bearer ${token}` }) },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  if (!reply.ok) throw new Error(`GitHub answered ${reply.status}`);
  const found = (await reply.json()) as Found;
  // Half a count would pull plants out of the ground.
  if (found.incomplete_results || !Number.isInteger(found.total_count) || !Array.isArray(found.items)) throw new Error('GitHub only gave half an answer');
  return found;
}

/** Whether a repository is in one of the two accounts. No other account is ever named. */
const mine = (repo: string) => Object.values(GITHUB).some(({ account }) => repo.toLowerCase().startsWith(`${account.toLowerCase()}/`));

async function count(): Promise<Commits> {
  const [own, labs] = await Promise.all([
    search(`author:${GITHUB.own.account}+user:${GITHUB.own.account}`),
    // All of SailorLabs is mine. GitHub wants more to go on than just a name, so there's a date as well.
    search(`org:${GITHUB.labs.account}+committer-date:>2000-01-01`),
  ]);
  return {
    _id: 'github',
    at: new Date().toISOString(),
    own: own.total_count,
    labs: labs.total_count,
    latest: [...own.items, ...labs.items]
      .filter(({ repository }) => repository.html_url.startsWith('https://github.com/') && !repository.private && mine(repository.full_name))
      // The page only ever links to a repository, not to a single commit.
      .map(({ commit, repository }) => ({ url: repository.html_url, repo: repository.full_name, at: new Date(commit.committer.date).toISOString() }))
      .sort((a, b) => b.at.localeCompare(a.at)),
  };
}
/** Keeps a whole answer, and never a failed one. `turn` goes up every FRESH, and a new one is a new count. */
const counted = unstable_cache(async (_turn: number) => {
  try {
    return await count();
  } catch {
    // GitHub sometimes runs out of time and has the answer ready a moment later.
    await new Promise((done) => setTimeout(done, 2500));
    return count();
  }
}, ['commits', 'in my two accounts']);

let last: Commits | null = null;
let asking: Promise<Commits> | undefined;
let failed = 0;
const fresh = (one: Commits | null) => one !== null && Date.now() - Date.parse(one.at) < FRESH;
/** My commits. When GitHub doesn't answer, the last count stands, and without one it's null. Nothing is ever made up. */
export const commits = cache(async (): Promise<Commits | null> => {
  // Saving on the admin page has every page made again, and that's no reason to ask GitHub again.
  if (fresh(last)) return last;
  const book = hasDatabase() ? await growth().catch(() => null) : null;
  const noted = (await book?.findOne({ _id: 'github' }).catch(() => null)) ?? null;
  if (noted && (!last || noted.at > last.at)) last = { ...noted, latest: noted.latest.filter(({ repo }) => mine(repo)) };
  if (fresh(last) || Date.now() - failed < REST) return last;
  try {
    asking ??= counted(Math.floor(Date.now() / FRESH)).finally(() => (asking = undefined));
    last = await asking;
    if (last.at !== noted?.at) await book?.replaceOne({ _id: 'github' }, last, { upsert: true }).catch((error: unknown) => console.warn('The count of commits could not be kept:', reason(error)));
  } catch (error) {
    failed = Date.now();
    console.warn('The commits could not be counted:', reason(error));
  }
  return last;
});

export interface Planted extends Note {
  id: string;
  at: Date;
}
/** The flowers that I said yes to, newest first. */
export const planted = cache(async (): Promise<Planted[]> => {
  if (!hasDatabase()) return [];
  try {
    const all = await (await flowers()).find({ planted: { $ne: null } }, { sort: { planted: -1 }, limit: SHOWN }).toArray();
    return all.map(({ _id, at, kind, name, note }) => ({ id: _id, at, kind, name, note }));
  } catch (error) {
    if (serving()) throw error;
    console.warn('The flowers of visitors could not be read:', reason(error));
    return [];
  }
});

/** What the forest itself has to know. */
export async function grown(): Promise<Growth> {
  const [count, all] = await Promise.all([commits(), planted()]);
  return { own: count?.own ?? 0, labs: count?.labs ?? 0, flowers: all.map(({ id, kind }) => ({ id, kind })) };
}
