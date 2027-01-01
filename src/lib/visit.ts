/**
 * What this tab remembers for as long as it stays open: what was opened, which places were seen, and how far down each page
 * was. Storage can be refused, and then it only lasts until the next full load.
 */

function read(key: string): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // It's still remembered until the next full load.
  }
}

const listeners = new Set<() => void>();

/** A set that's kept, and replaced rather than changed, so that React can tell by looking at it. */
function createMemory(key: string) {
  let kept: Set<string> | null = null;
  const all = () => {
    if (kept) return kept;
    const found = read(key);
    return (kept = new Set(Array.isArray(found) ? found.filter((id) => typeof id === 'string') : []));
  };
  return {
    all,
    add(id: string) {
      if (all().has(id)) return;
      kept = new Set(all()).add(id);
      write(key, [...kept]);
      listeners.forEach((tell) => tell());
    },
  };
}

const openings = createMemory('forest:opened');
const visits = createMemory('forest:visited');

/** What the server and the very first render should show. */
export const NOTHING: Set<string> = new Set();
/** Things the visitor has opened. The same set comes back until something is added. */
export const opened = openings.all;
export const open = openings.add;
/** Places the visitor has been to. */
export const visited = visits.all;
export const visit = visits.add;

/** Hear about anything newly opened or visited. Gives back a way to stop. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const SCROLL = 'forest:scroll';
/** Enough for a long walk back. */
const MOST = 60;
let scrolls: Map<string, number> | null = null;

function places() {
  if (scrolls) return scrolls;
  const found = read(SCROLL);
  const pairs = Array.isArray(found) ? found.filter((pair): pair is [string, number] => Array.isArray(pair) && typeof pair[0] === 'string' && Number.isFinite(pair[1])) : [];
  return (scrolls = new Map(pairs));
}

/** Remembers how far down a page was, under its `entryKey()`. */
export function keepScroll(key: string, y: number) {
  const all = places();
  // Taken out first, so that the one left alone the longest is the first to be forgotten.
  all.delete(key);
  all.set(key, Math.round(y));
  while (all.size > MOST) all.delete(all.keys().next().value!);
  write(SCROLL, [...all]);
}

/** How far down it was, or null if this page hasn't been seen before. */
export const keptScroll = (key: string) => places().get(key) ?? null;

/**
 * Names this step of the browser's history, so the same page visited twice keeps two places. Browsers that can't tell the
 * steps apart go by the address instead.
 */
export function entryKey() {
  if (typeof window === 'undefined') return '';
  const { navigation } = window as { navigation?: { currentEntry?: { key?: string } | null } };
  return navigation?.currentEntry?.key || location.pathname;
}
