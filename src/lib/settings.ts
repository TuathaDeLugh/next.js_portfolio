import { useEffect, useSyncExternalStore } from 'react';

const KEY = (what: string) => `forest:${what}`;

/** What the visitor chose last, or null when they haven't. `what` is a short name such as 'still' or 'music'. Private windows can refuse storage. */
export function chosen(what: string) {
  try {
    const kept = localStorage.getItem(KEY(what));
    return kept === null ? null : kept === 'true';
  } catch {
    return null;
  }
}

export function choose(what: string, on: boolean) {
  try {
    localStorage.setItem(KEY(what), String(on));
  } catch {
    // It still works for this visit.
  }
}

const CALM = '(prefers-reduced-motion: reduce)';
const listeners = new Set<() => void>();
/** The choice made on this page, for when storage is refused. */
let picked: boolean | null = null;

const stillNow = () => picked ?? chosen('still') ?? matchMedia(CALM).matches;

function listen(listener: () => void) {
  const system = matchMedia(CALM);
  // Another tab of this site changed it.
  const elsewhere = (e: StorageEvent) => {
    if (e.key !== KEY('still')) return;
    picked = null;
    listener();
  };
  listeners.add(listener);
  system.addEventListener('change', listener);
  window.addEventListener('storage', elsewhere);
  return () => {
    listeners.delete(listener);
    system.removeEventListener('change', listener);
    window.removeEventListener('storage', elsewhere);
  };
}

function change(next: boolean) {
  picked = next;
  choose('still', next);
  listeners.forEach((tell) => tell());
}

/** Whether nothing should move by itself: what the visitor chose last, or else what their system asks for. The same everywhere it's used. */
export function useStill() {
  const still = useSyncExternalStore(listen, stillNow, () => false);
  useEffect(() => void (document.documentElement.dataset.still = String(still)), [still]);
  return [still, change] as const;
}
